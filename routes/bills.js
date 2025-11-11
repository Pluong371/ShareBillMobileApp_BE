const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const mongoose = require("mongoose");
const Bill = require("../models/Bill");
const Event = require("../models/Event");
const EventMember = require("../models/EventMember");
const { authenticateToken } = require("../middleware/auth");
const { withTransaction } = require("../utils/transaction");
const {
  HTTP_STATUS,
  ERROR_MESSAGES,
  BILL_STATUS,
} = require("../utils/constants");
const {
  validateRequiredFields,
  validateBillParticipants,
  isPositiveNumber,
  isValidObjectId,
  sanitizeString,
} = require("../utils/validators");
const { formatBill, successResponse } = require("../utils/responseFormatter");
const { ApiError, asyncHandler } = require("../utils/errorHandler");
const {
  notifyBillCreated,
  notifyBillUpdated,
  notifyBillDeleted,
} = require("../services/notificationService");

const router = express.Router();

// Ensure uploads directory exists
const uploadsDir = "uploads/bills";
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    const uploadDir = "uploads/bills";
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    cb(null, "bill-" + uniqueSuffix + path.extname(file.originalname));
  },
});

const fileFilter = (req, file, cb) => {
  const allowedTypes = ["image/jpeg", "image/jpg", "image/png"];
  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(
      new Error("Invalid file type. Only JPEG, JPG and PNG are allowed"),
      false
    );
  }
};

const upload = multer({
  storage: storage,
  fileFilter: fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB limit
  },
});

/**
 * POST /api/bills/upload-image
 * Upload bill image
 */
router.post(
  "/upload-image",
  authenticateToken,
  upload.single("image"),
  asyncHandler(async (req, res) => {
    if (!req.file) {
      throw new ApiError("No image file provided", HTTP_STATUS.BAD_REQUEST);
    }

    const imageUrl = `/uploads/bills/${req.file.filename}`;

    res.status(HTTP_STATUS.CREATED).json(
      successResponse(
        {
          imageUrl,
          filename: req.file.filename,
          size: req.file.size,
        },
        "Image uploaded successfully"
      )
    );
  })
);

/**
 * POST /api/bills
 * Create a new bill
 */
router.post(
  "/",
  authenticateToken,
  asyncHandler(async (req, res) => {
    const {
      eventId,
      paidBy,
      title,
      description,
      totalAmount,
      participants,
      category,
      billImageUrl,
    } = req.body;
    const { _id: creatorId } = req.user;

    // Validate required fields
    const validation = validateRequiredFields(req.body, [
      "eventId",
      "paidBy",
      "title",
      "totalAmount",
      "participants",
    ]);
    if (!validation.isValid) {
      throw new ApiError(
        ERROR_MESSAGES.MISSING_REQUIRED_FIELDS,
        HTTP_STATUS.BAD_REQUEST,
        `Missing: ${validation.missingFields.join(", ")}`
      );
    }

    // Validate eventId and paidBy
    if (!isValidObjectId(eventId)) {
      throw new ApiError("Invalid event ID format", HTTP_STATUS.BAD_REQUEST);
    }
    if (!isValidObjectId(paidBy)) {
      throw new ApiError(
        "Invalid paidBy user ID format",
        HTTP_STATUS.BAD_REQUEST
      );
    }

    // Validate total amount
    if (!isPositiveNumber(totalAmount)) {
      throw new ApiError(
        "Total amount must be a positive number",
        HTTP_STATUS.BAD_REQUEST
      );
    }

    // Validate participants
    const participantsValidation = validateBillParticipants(participants);
    if (!participantsValidation.isValid) {
      throw new ApiError(participantsValidation.error, HTTP_STATUS.BAD_REQUEST);
    }

    // Validate billImageUrl if provided
    if (billImageUrl) {
      if (!billImageUrl.startsWith("/uploads/bills/")) {
        throw new ApiError("Invalid image URL format", HTTP_STATUS.BAD_REQUEST);
      }
    }

    // Get split configuration
    const splitType = req.body.splitType || "equal";
    const customSplits = req.body.customSplits || [];
    const items = req.body.items || [];

    // CRITICAL FIX: Convert customSplits userIds to ObjectId
    const convertedCustomSplits = customSplits.map((split) => ({
      ...split,
      userId: new mongoose.Types.ObjectId(split.userId),
    }));

    // CRITICAL FIX: Convert items assignedTo userIds to ObjectId
    const convertedItems = items.map((item) => ({
      ...item,
      assignedTo: item.assignedTo
        ? item.assignedTo.map((id) => new mongoose.Types.ObjectId(id))
        : [],
    }));

    // Create bill with split configuration
    const bill = new Bill({
      eventId,
      paidBy,
      title: sanitizeString(title),
      description: description ? sanitizeString(description) : "",
      totalAmount: parseFloat(totalAmount),
      splitAmount: 0, // Will be calculated
      category: category || "other",
      creatorId,
      participants: [],
      status: BILL_STATUS.ACTIVE,
      billImageUrl: billImageUrl || null,
      splitType,
      customSplits: convertedCustomSplits,
      items: convertedItems,
    });

    // CRITICAL FIX: Temporarily set participants with basic info for calculation
    // This is needed because calculateSplitAmounts() for equal split uses this.participants.length
    bill.participants = participants.map((p) => ({
      userId: new mongoose.Types.ObjectId(p.userId),
      email: p.email,
      displayName: p.displayName || "",
      amount: 0, // Will be calculated next
      paid: false,
      paidAt: null,
    }));

    // Validate split configuration
    try {
      bill.validateSplit();
    } catch (error) {
      throw new ApiError(error.message, HTTP_STATUS.BAD_REQUEST);
    }

    // Calculate amounts for each participant (now participants.length is correct!)
    const amounts = bill.calculateSplitAmounts();

    console.log("💰 Amount calculation:");
    console.log("  Total amount:", bill.totalAmount);
    console.log("  Split type:", bill.splitType);
    console.log("  Participants count:", bill.participants.length);
    console.log("  Calculated amounts:", amounts);

    // Calculate average split amount
    const totalSplitAmount = Object.values(amounts).reduce(
      (sum, amt) => sum + amt,
      0
    );
    bill.splitAmount = parseFloat(
      (totalSplitAmount / participants.length).toFixed(2)
    );

    console.log("  Total split amount:", totalSplitAmount);
    console.log("  Average split amount:", bill.splitAmount);

    // Update participant objects with calculated amounts and paid status
    bill.participants = bill.participants.map((p) => {
      const userIdStr = p.userId.toString();
      const amount = amounts[userIdStr] || 0;

      return {
        userId: p.userId, // Already converted to ObjectId above
        email: p.email,
        displayName: p.displayName || "",
        amount: parseFloat(amount.toFixed(2)),
        paid: userIdStr === paidBy.toString(),
        paidAt: userIdStr === paidBy.toString() ? new Date() : null,
      };
    });

    console.log("========================================");
    console.log("💾 Creating bill with transaction...");
    console.log("Bill title:", bill.title);
    console.log("Total amount:", bill.totalAmount);
    console.log("Event ID:", eventId);
    console.log("========================================\n");

    // CRITICAL FIX: Use MongoDB transaction to ensure data consistency
    // If bill creation fails, event update will rollback
    // If event update fails, bill creation will rollback
    // Note: Transactions require replica set. On standalone MongoDB, operations run sequentially.
    const savedBill = await withTransaction(async (session) => {
      // Save bill within transaction (or without if session is null)
      const saveOptions = session ? { session } : {};
      const savedBillDoc = await bill.save(saveOptions);

      // Update event totalAmount within same transaction (or without if session is null)
      const updateOptions = session ? { session, new: true } : { new: true };
      await Event.findByIdAndUpdate(
        eventId,
        {
          $inc: {
            totalAmount: bill.totalAmount,
          },
        },
        updateOptions
      );

      console.log("✅ Bill saved and event updated successfully");
      return savedBillDoc;
    });

    console.log(
      "Participants after save:",
      savedBill.participants.map((p) => ({
        userId: p.userId.toString(),
        userIdType: typeof p.userId,
        amount: p.amount,
      }))
    );
    console.log("========================================\n");

    // Send notifications to all participants (async, don't wait)
    setImmediate(async () => {
      try {
        const event = await Event.findById(eventId);
        const participantUserIds = savedBill.participants.map((p) => p.userId);

        await notifyBillCreated(savedBill, event, req.user, participantUserIds);
        console.log("✉️ Bill creation notifications sent");
      } catch (error) {
        console.error("❌ Failed to send bill creation notifications:", error);
      }
    });

    res.status(HTTP_STATUS.CREATED).json(
      successResponse(
        {
          billId: bill._id.toString(),
          bill: formatBill(bill),
        },
        "Bill created successfully"
      )
    );
  })
);

/**
 * GET /api/bills
 * Get all bills for the authenticated user (with pagination)
 * Query params:
 *   - status: active, settled, cancelled
 *   - page: page number (default: 1)
 *   - limit: items per page (default: 20, max: 100)
 */
router.get(
  "/",
  authenticateToken,
  asyncHandler(async (req, res) => {
    const { _id } = req.user;
    const { status, page = 1, limit = 20 } = req.query;

    // Parse and validate pagination params
    const pageNum = Math.max(1, parseInt(page));
    const limitNum = Math.min(100, Math.max(1, parseInt(limit))); // Max 100 items per page
    const skip = (pageNum - 1) * limitNum;

    console.log("========================================");
    console.log("📋 GET /api/bills - Fetching bills for user");
    console.log("User ID:", _id);
    console.log("User ID type:", typeof _id);
    console.log("User ID toString:", _id.toString());
    console.log("Status filter:", status);

    // Build query
    const query = {
      $or: [{ creatorId: _id }, { "participants.userId": _id }],
    };

    // Filter by status if provided
    if (status && Object.values(BILL_STATUS).includes(status)) {
      query.status = status;
    }

    console.log("Query:", JSON.stringify(query, null, 2));
    console.log("Pagination:", { page: pageNum, limit: limitNum, skip });

    // Get total count for pagination
    const totalCount = await Bill.countDocuments(query);
    const totalPages = Math.ceil(totalCount / limitNum);

    // Get bills with pagination
    const bills = await Bill.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .lean();

    console.log(`Found ${bills.length} bills out of ${totalCount} total`);

    // Log detailed info about each bill
    bills.forEach((bill, index) => {
      console.log(`\nBill ${index + 1}:`, bill.title);
      console.log("  - Bill ID:", bill._id.toString());
      console.log("  - Creator ID:", bill.creatorId.toString());
      console.log(
        "  - Participants:",
        bill.participants.map((p) => ({
          userId: p.userId.toString(),
          userIdType: typeof p.userId,
          displayName: p.displayName,
          email: p.email,
        }))
      );

      // Check if current user is creator
      const isCreator = bill.creatorId.toString() === _id.toString();
      console.log("  - Is Creator:", isCreator);

      // Check if current user is participant
      const isParticipant = bill.participants.some(
        (p) => p.userId.toString() === _id.toString()
      );
      console.log("  - Is Participant:", isParticipant);
    });

    console.log("========================================\n");

    const formattedBills = bills.map(formatBill);

    res.json(
      successResponse({
        bills: formattedBills,
        pagination: {
          page: pageNum,
          limit: limitNum,
          totalCount,
          totalPages,
          hasNextPage: pageNum < totalPages,
          hasPrevPage: pageNum > 1,
          count: formattedBills.length,
        },
      })
    );
  })
);

/**
 * GET /api/bills/:billId
 * Get bill details by ID
 */
router.get(
  "/:billId",
  authenticateToken,
  asyncHandler(async (req, res) => {
    const { billId } = req.params;
    const { _id } = req.user;

    if (!isValidObjectId(billId)) {
      throw new ApiError("Invalid bill ID format", HTTP_STATUS.BAD_REQUEST);
    }

    // Get bill
    const bill = await Bill.findById(billId).lean();

    if (!bill) {
      throw new ApiError(ERROR_MESSAGES.BILL_NOT_FOUND, HTTP_STATUS.NOT_FOUND);
    }

    // Check if user has access (creator or participant)
    const isParticipant = bill.participants.some(
      (p) => p.userId.toString() === _id.toString()
    );
    const isCreator = bill.creatorId.toString() === _id.toString();

    if (!isParticipant && !isCreator) {
      throw new ApiError(
        "You do not have access to this bill",
        HTTP_STATUS.FORBIDDEN
      );
    }

    res.json(
      successResponse({
        bill: formatBill(bill),
      })
    );
  })
);

/**
 * POST /api/bills/:billId/pay
 * Mark a bill as paid by the current user
 */
router.post(
  "/:billId/pay",
  authenticateToken,
  asyncHandler(async (req, res) => {
    const { billId } = req.params;
    const { _id } = req.user;

    if (!isValidObjectId(billId)) {
      throw new ApiError("Invalid bill ID format", HTTP_STATUS.BAD_REQUEST);
    }

    // Get bill
    const bill = await Bill.findById(billId);

    if (!bill) {
      throw new ApiError(ERROR_MESSAGES.BILL_NOT_FOUND, HTTP_STATUS.NOT_FOUND);
    }

    // Find participant
    const participantIndex = bill.participants.findIndex(
      (p) => p.userId.toString() === _id.toString()
    );

    if (participantIndex === -1) {
      throw new ApiError(
        ERROR_MESSAGES.NOT_BILL_PARTICIPANT,
        HTTP_STATUS.FORBIDDEN
      );
    }

    // Check if already paid
    if (bill.participants[participantIndex].paid) {
      return res.json(
        successResponse(
          {
            bill: formatBill(bill),
          },
          "Bill already marked as paid"
        )
      );
    }

    // Mark as paid
    bill.participants[participantIndex].paid = true;
    bill.participants[participantIndex].paidAt = new Date();

    // Check if all participants have paid
    const allPaid = bill.participants.every((p) => p.paid);
    if (allPaid) {
      bill.status = BILL_STATUS.SETTLED;
    }

    await bill.save();

    res.json(
      successResponse(
        {
          bill: formatBill(bill),
        },
        "Payment marked as completed"
      )
    );
  })
);

/**
 * PUT /api/bills/:billId
 * Update a bill (only creator can update)
 */
router.put(
  "/:billId",
  authenticateToken,
  asyncHandler(async (req, res) => {
    const { billId } = req.params;
    const { _id } = req.user;
    const { title, description, totalAmount, category } = req.body;

    if (!isValidObjectId(billId)) {
      throw new ApiError("Invalid bill ID format", HTTP_STATUS.BAD_REQUEST);
    }

    // Get bill
    const bill = await Bill.findById(billId);

    if (!bill) {
      throw new ApiError(ERROR_MESSAGES.BILL_NOT_FOUND, HTTP_STATUS.NOT_FOUND);
    }

    // Check if user is creator
    if (bill.creatorId.toString() !== _id.toString()) {
      throw new ApiError(
        "Only the bill creator can update this bill",
        HTTP_STATUS.FORBIDDEN
      );
    }

    // Check if bill is already settled
    if (bill.status === BILL_STATUS.SETTLED) {
      throw new ApiError(
        "Cannot update a settled bill",
        HTTP_STATUS.BAD_REQUEST
      );
    }

    // Update fields if provided
    if (title !== undefined) {
      bill.title = sanitizeString(title);
    }
    if (description !== undefined) {
      bill.description = sanitizeString(description);
    }
    if (totalAmount !== undefined) {
      if (!isPositiveNumber(totalAmount)) {
        throw new ApiError(
          "Total amount must be a positive number",
          HTTP_STATUS.BAD_REQUEST
        );
      }
      const newTotalAmount = parseFloat(totalAmount);
      const newSplitAmount = parseFloat(
        (newTotalAmount / bill.participants.length).toFixed(2)
      );

      bill.totalAmount = newTotalAmount;
      bill.splitAmount = newSplitAmount;

      // Update participant amounts
      bill.participants = bill.participants.map((p) => ({
        ...p,
        amount: newSplitAmount,
      }));
    }
    if (category !== undefined) {
      bill.category = category;
    }

    await bill.save();

    // Send notifications to all participants (async, don't wait)
    setImmediate(async () => {
      try {
        const event = await Event.findById(bill.eventId);
        const participantUserIds = bill.participants.map((p) => p.userId);

        await notifyBillUpdated(bill, event, req.user, participantUserIds);
        console.log("✉️ Bill update notifications sent");
      } catch (error) {
        console.error("❌ Failed to send bill update notifications:", error);
      }
    });

    res.json(
      successResponse(
        {
          bill: formatBill(bill),
        },
        "Bill updated successfully"
      )
    );
  })
);

/**
 * DELETE /api/bills/:billId
 * Delete a bill (only creator can delete, and only if no one has paid yet)
 */
router.delete(
  "/:billId",
  authenticateToken,
  asyncHandler(async (req, res) => {
    const { billId } = req.params;
    const { _id } = req.user;

    if (!isValidObjectId(billId)) {
      throw new ApiError("Invalid bill ID format", HTTP_STATUS.BAD_REQUEST);
    }

    // Get bill
    const bill = await Bill.findById(billId);

    if (!bill) {
      throw new ApiError(ERROR_MESSAGES.BILL_NOT_FOUND, HTTP_STATUS.NOT_FOUND);
    }

    // Check if user is creator
    if (bill.creatorId.toString() !== _id.toString()) {
      throw new ApiError(
        "Only the bill creator can delete this bill",
        HTTP_STATUS.FORBIDDEN
      );
    }

    // Check if anyone has paid (except the payer)
    const hasOtherPayments = bill.participants.some(
      (p) => p.paid && p.userId.toString() !== bill.paidBy.toString()
    );

    if (hasOtherPayments) {
      throw new ApiError(
        "Cannot delete bill with existing payments. Cancel it instead.",
        HTTP_STATUS.BAD_REQUEST
      );
    }

    // Store bill data before deletion for notifications
    const billTitle = bill.title;
    const eventId = bill.eventId;
    const participantUserIds = bill.participants.map((p) => p.userId);

    // CRITICAL FIX: Use transaction to delete bill and update event atomically
    await withTransaction(async (session) => {
      // Delete bill
      const deleteOptions = session ? { session } : {};
      await Bill.findByIdAndDelete(billId, deleteOptions);

      // Decrease event totalAmount
      const updateOptions = session ? { session } : {};
      await Event.findByIdAndUpdate(
        eventId,
        { $inc: { totalAmount: -bill.totalAmount } },
        updateOptions
      );
    });

    // Send notifications to all participants (async, don't wait)
    setImmediate(async () => {
      try {
        const event = await Event.findById(eventId);

        await notifyBillDeleted(billTitle, event, req.user, participantUserIds);
        console.log("✉️ Bill deletion notifications sent");
      } catch (error) {
        console.error("❌ Failed to send bill deletion notifications:", error);
      }
    });

    res.json(
      successResponse(
        {
          billId,
        },
        "Bill deleted successfully"
      )
    );
  })
);

/**
 * PATCH /api/bills/:billId/cancel
 * Cancel a bill (only creator can cancel)
 */
router.patch(
  "/:billId/cancel",
  authenticateToken,
  asyncHandler(async (req, res) => {
    const { billId } = req.params;
    const { _id } = req.user;

    if (!isValidObjectId(billId)) {
      throw new ApiError("Invalid bill ID format", HTTP_STATUS.BAD_REQUEST);
    }

    // Get bill
    const bill = await Bill.findById(billId);

    if (!bill) {
      throw new ApiError(ERROR_MESSAGES.BILL_NOT_FOUND, HTTP_STATUS.NOT_FOUND);
    }

    // Check if user is creator
    if (bill.creatorId.toString() !== _id.toString()) {
      throw new ApiError(
        "Only the bill creator can cancel this bill",
        HTTP_STATUS.FORBIDDEN
      );
    }

    // Check if already cancelled or settled
    if (bill.status === BILL_STATUS.CANCELLED) {
      return res.json(
        successResponse(
          {
            bill: formatBill(bill),
          },
          "Bill already cancelled"
        )
      );
    }

    if (bill.status === BILL_STATUS.SETTLED) {
      throw new ApiError(
        "Cannot cancel a settled bill",
        HTTP_STATUS.BAD_REQUEST
      );
    }

    // CRITICAL FIX: Use transaction to cancel bill and update event atomically
    const cancelledBill = await withTransaction(async (session) => {
      // Cancel bill
      bill.status = BILL_STATUS.CANCELLED;
      const saveOptions = session ? { session } : {};
      const savedBill = await bill.save(saveOptions);

      // Decrease event totalAmount (cancelled bills don't count)
      const updateOptions = session ? { session } : {};
      await Event.findByIdAndUpdate(
        bill.eventId,
        { $inc: { totalAmount: -bill.totalAmount } },
        updateOptions
      );

      return savedBill;
    });

    res.json(
      successResponse(
        {
          bill: formatBill(bill),
        },
        "Bill cancelled successfully"
      )
    );
  })
);

module.exports = router;
