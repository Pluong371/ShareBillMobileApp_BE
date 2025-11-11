const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const Event = require("../models/Event");
const EventMember = require("../models/EventMember");
const Bill = require("../models/Bill");
const User = require("../models/User");
const { authenticateToken } = require("../middleware/auth");
const { 
  HTTP_STATUS, 
  ERROR_MESSAGES,
  USER_ROLES,
} = require("../utils/constants");
const {
  validateRequiredFields,
  isValidObjectId,
  sanitizeString,
} = require("../utils/validators");
const {
  formatEvent,
  formatEventMember,
  successResponse,
} = require("../utils/responseFormatter");
const { ApiError, asyncHandler } = require("../utils/errorHandler");
const { notifyEventInvitation, notifyMemberAdded } = require("../services/notificationService");

const router = express.Router();

// Ensure uploads directory exists
const uploadsDir = "uploads/events";
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// Configure multer for event image uploads
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    const uploadDir = "uploads/events";
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    cb(null, "event-" + uniqueSuffix + path.extname(file.originalname));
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
 * POST /api/events/upload-image
 * Upload event image
 */
router.post(
  "/upload-image",
  authenticateToken,
  upload.single("image"),
  asyncHandler(async (req, res) => {
    if (!req.file) {
      throw new ApiError("No image file provided", HTTP_STATUS.BAD_REQUEST);
    }

    const imageUrl = `/uploads/events/${req.file.filename}`;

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
 * POST /api/events
 * Create a new event (supports recurring events)
 */
router.post("/", authenticateToken, asyncHandler(async (req, res) => {
  const { name, description, date, image, isRecurring, recurrenceRule } = req.body;
  const { _id: creatorId } = req.user;

  // Validate required fields
  const validation = validateRequiredFields(req.body, ['name', 'date']);
  if (!validation.isValid) {
    throw new ApiError(
      ERROR_MESSAGES.MISSING_REQUIRED_FIELDS,
      HTTP_STATUS.BAD_REQUEST,
      `Missing: ${validation.missingFields.join(', ')}`
    );
  }

  // Validate recurrence rule if recurring
  if (isRecurring) {
    if (!recurrenceRule || !recurrenceRule.frequency) {
      throw new ApiError(
        'Recurrence rule with frequency is required for recurring events',
        HTTP_STATUS.BAD_REQUEST
      );
    }

    const validFrequencies = ['daily', 'weekly', 'monthly', 'yearly'];
    if (!validFrequencies.includes(recurrenceRule.frequency)) {
      throw new ApiError(
        `Invalid frequency. Must be one of: ${validFrequencies.join(', ')}`,
        HTTP_STATUS.BAD_REQUEST
      );
    }

    // Validate interval
    if (recurrenceRule.interval && recurrenceRule.interval < 1) {
      throw new ApiError(
        'Interval must be at least 1',
        HTTP_STATUS.BAD_REQUEST
      );
    }

    // Validate end conditions
    if (!recurrenceRule.endDate && !recurrenceRule.count) {
      throw new ApiError(
        'Either endDate or count must be specified for recurring events',
        HTTP_STATUS.BAD_REQUEST
      );
    }
  }

  // Create event
  const eventData = {
    name: sanitizeString(name),
    description: description ? sanitizeString(description) : "",
    date: date,
    image: image || "",
    creatorId,
    totalAmount: 0,
    memberCount: 1,
    isRecurring: isRecurring || false,
    recurrenceRule: isRecurring ? recurrenceRule : null,
  };

  const event = new Event(eventData);
  await event.save();

  // Add creator as admin member
  await EventMember.create({
    eventId: event._id,
    userId: creatorId,
    role: USER_ROLES.ADMIN,
  });

  res.status(HTTP_STATUS.CREATED).json(
    successResponse(
      {
        eventId: event._id.toString(),
        event: formatEvent(event),
        isRecurring: event.isRecurring,
        recurrenceRule: event.recurrenceRule,
      },
      'Event created successfully'
    )
  );
}));

/**
 * GET /api/events
 * Get all events for the authenticated user (with pagination)
 * Query params:
 *   - page: page number (default: 1)
 *   - limit: items per page (default: 20, max: 100)
 */
router.get("/", authenticateToken, asyncHandler(async (req, res) => {
  const { _id } = req.user;
  const { page = 1, limit = 20 } = req.query;

  // Parse and validate pagination params
  const pageNum = Math.max(1, parseInt(page));
  const limitNum = Math.min(100, Math.max(1, parseInt(limit)));
  const skip = (pageNum - 1) * limitNum;

  // Find user's event memberships
  const memberships = await EventMember.find({ userId: _id }).lean();

  if (memberships.length === 0) {
    return res.json(
      successResponse({
        events: [],
        pagination: {
          page: pageNum,
          limit: limitNum,
          totalCount: 0,
          totalPages: 0,
          hasNextPage: false,
          hasPrevPage: false,
          count: 0,
        },
      })
    );
  }

  // Get all event IDs
  const eventIds = memberships.map((m) => m.eventId);
  
  // Get total count
  const totalCount = eventIds.length;
  const totalPages = Math.ceil(totalCount / limitNum);
  
  // Get events with pagination
  const events = await Event.find({ _id: { $in: eventIds } })
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limitNum)
    .lean();

  // Calculate totalAmount for each event from bills
  const eventsWithTotals = await Promise.all(
    events.map(async (event) => {
      const bills = await Bill.find({ 
        eventId: event._id,
        status: { $in: ['active', 'settled'] }
      }).lean();
      
      const totalAmount = bills.reduce((sum, bill) => sum + (bill.totalAmount || 0), 0);
      
      return {
        ...event,
        totalAmount
      };
    })
  );

  const formattedEvents = eventsWithTotals.map(formatEvent);

  res.json(
    successResponse({
      events: formattedEvents,
      pagination: {
        page: pageNum,
        limit: limitNum,
        totalCount,
        totalPages,
        hasNextPage: pageNum < totalPages,
        hasPrevPage: pageNum > 1,
        count: formattedEvents.length,
      },
    })
  );
}));

/**
 * GET /api/events/:eventId
 * Get event details by ID
 */
router.get("/:eventId", authenticateToken, asyncHandler(async (req, res) => {
  const { eventId } = req.params;
  const { _id } = req.user;

  if (!isValidObjectId(eventId)) {
    throw new ApiError('Invalid event ID format', HTTP_STATUS.BAD_REQUEST);
  }

  // Check if user is a member
  const membership = await EventMember.findOne({ eventId, userId: _id }).lean();

  if (!membership) {
    throw new ApiError(
      ERROR_MESSAGES.NOT_EVENT_MEMBER,
      HTTP_STATUS.FORBIDDEN
    );
  }

  // Get event details
  const event = await Event.findById(eventId).lean();

  if (!event) {
    throw new ApiError(
      ERROR_MESSAGES.EVENT_NOT_FOUND,
      HTTP_STATUS.NOT_FOUND
    );
  }

  // Calculate totalAmount from bills
  const bills = await Bill.find({ 
    eventId: event._id,
    status: { $in: ['active', 'settled'] }
  }).lean();
  
  const totalAmount = bills.reduce((sum, bill) => sum + (bill.totalAmount || 0), 0);
  
  const eventWithTotal = {
    ...event,
    totalAmount
  };

  res.json(
    successResponse({
      event: formatEvent(eventWithTotal),
    })
  );
}));

/**
 * GET /api/events/:eventId/members
 * Get all members of an event
 */
router.get("/:eventId/members", authenticateToken, asyncHandler(async (req, res) => {
  const { eventId } = req.params;
  const { _id } = req.user;

  if (!isValidObjectId(eventId)) {
    throw new ApiError('Invalid event ID format', HTTP_STATUS.BAD_REQUEST);
  }

  // Check if user is a member
  const userMembership = await EventMember.findOne({ eventId, userId: _id }).lean();

  if (!userMembership) {
    throw new ApiError(
      ERROR_MESSAGES.NOT_EVENT_MEMBER,
      HTTP_STATUS.FORBIDDEN
    );
  }

  // Get all members
  const memberships = await EventMember.find({ eventId })
    .populate("userId", "-password")
    .lean();

  const formattedMembers = memberships.map(formatEventMember);

  res.json(
    successResponse({
      members: formattedMembers,
      count: formattedMembers.length,
    })
  );
}));

/**
 * POST /api/events/:eventId/members
 * Add a new member to an event (admin only)
 */
router.post("/:eventId/members", authenticateToken, asyncHandler(async (req, res) => {
  const { eventId } = req.params;
  const { userId, role = USER_ROLES.MEMBER } = req.body;
  const { _id: requesterId } = req.user;

  if (!isValidObjectId(eventId) || !isValidObjectId(userId)) {
    throw new ApiError('Invalid ID format', HTTP_STATUS.BAD_REQUEST);
  }

  // Validate required fields
  const validation = validateRequiredFields(req.body, ['userId']);
  if (!validation.isValid) {
    throw new ApiError(
      ERROR_MESSAGES.MISSING_REQUIRED_FIELDS,
      HTTP_STATUS.BAD_REQUEST,
      'userId is required'
    );
  }

  // Check if requester is a member and admin
  const requesterMembership = await EventMember.findOne({
    eventId,
    userId: requesterId,
  }).lean();

  if (!requesterMembership) {
    throw new ApiError(
      ERROR_MESSAGES.NOT_EVENT_MEMBER,
      HTTP_STATUS.FORBIDDEN
    );
  }

  if (requesterMembership.role !== USER_ROLES.ADMIN) {
    throw new ApiError(
      ERROR_MESSAGES.ONLY_ADMIN_CAN_UPDATE,
      HTTP_STATUS.FORBIDDEN
    );
  }

  // Check if user already exists in event
  const existingMember = await EventMember.findOne({ eventId, userId }).lean();

  if (existingMember) {
    throw new ApiError(
      ERROR_MESSAGES.ALREADY_EVENT_MEMBER,
      HTTP_STATUS.CONFLICT
    );
  }

  // Verify user exists
  const user = await User.findById(userId).select("-password").lean();
  if (!user) {
    throw new ApiError(
      ERROR_MESSAGES.USER_NOT_FOUND,
      HTTP_STATUS.NOT_FOUND
    );
  }

  // Add member
  const member = await EventMember.create({
    eventId,
    userId,
    role,
  });

  // Update event member count
  await Event.findByIdAndUpdate(eventId, { $inc: { memberCount: 1 } });

  // Populate member data for response
  const populatedMember = await EventMember.findById(member._id)
    .populate("userId", "-password")
    .lean();

  // Send notifications (async, don't wait)
  setImmediate(async () => {
    try {
      const event = await Event.findById(eventId);
      const newUser = await User.findById(userId);
      
      // Get all existing members
      const allMembers = await EventMember.find({ eventId }).lean();
      const existingMemberIds = allMembers.map(m => m.userId);
      
      // Notify the new member (invitation)
      await notifyEventInvitation(event, req.user, userId);
      
      // Notify all existing members (except adder)
      await notifyMemberAdded(event, req.user, newUser, existingMemberIds);
      
      console.log('✉️ Member added notifications sent');
    } catch (error) {
      console.error('❌ Failed to send member added notifications:', error);
    }
  });

  res.status(HTTP_STATUS.CREATED).json(
    successResponse(
      {
        member: formatEventMember(populatedMember),
      },
      'Member added successfully'
    )
  );
}));

/**
 * PUT /api/events/:eventId
 * Update event details (admin only)
 */
router.put("/:eventId", authenticateToken, asyncHandler(async (req, res) => {
  const { eventId } = req.params;
  const { name, description, date, image } = req.body;
  const { _id } = req.user;

  if (!isValidObjectId(eventId)) {
    throw new ApiError('Invalid event ID format', HTTP_STATUS.BAD_REQUEST);
  }

  // Check if user is a member and admin
  const membership = await EventMember.findOne({ eventId, userId: _id }).lean();

  if (!membership) {
    throw new ApiError(
      ERROR_MESSAGES.NOT_EVENT_MEMBER,
      HTTP_STATUS.FORBIDDEN
    );
  }

  if (membership.role !== USER_ROLES.ADMIN) {
    throw new ApiError(
      ERROR_MESSAGES.ONLY_ADMIN_CAN_UPDATE,
      HTTP_STATUS.FORBIDDEN
    );
  }

  // Build update data
  const updateData = {};
  if (name !== undefined) updateData.name = sanitizeString(name);
  if (description !== undefined) {
    updateData.description = description ? sanitizeString(description) : "";
  }
  if (date !== undefined) updateData.date = date;
  if (image !== undefined) updateData.image = image;

  // Update event
  const event = await Event.findByIdAndUpdate(eventId, updateData, {
    new: true,
    runValidators: true,
  }).lean();

  res.json(
    successResponse(
      {
        event: formatEvent(event),
      },
      'Event updated successfully'
    )
  );
}));

/**
 * DELETE /api/events/:eventId
 * Delete an event (creator/admin only)
 * This will also delete all associated bills and event memberships
 */
router.delete("/:eventId", authenticateToken, asyncHandler(async (req, res) => {
  const { eventId } = req.params;
  const { _id } = req.user;

  if (!isValidObjectId(eventId)) {
    throw new ApiError('Invalid event ID format', HTTP_STATUS.BAD_REQUEST);
  }

  // Get the event
  const event = await Event.findById(eventId).lean();

  if (!event) {
    throw new ApiError(
      ERROR_MESSAGES.EVENT_NOT_FOUND,
      HTTP_STATUS.NOT_FOUND
    );
  }

  // Check if user is the creator
  if (event.creatorId.toString() !== _id.toString()) {
    throw new ApiError(
      'Only the event creator can delete this event',
      HTTP_STATUS.FORBIDDEN
    );
  }

  // Delete all bills associated with this event
  await Bill.deleteMany({ eventId });

  // Delete all event memberships
  await EventMember.deleteMany({ eventId });

  // If this is a recurring event, also delete all instances
  if (event.isRecurring) {
    const instances = await Event.find({ parentEventId: eventId });
    for (const instance of instances) {
      await Bill.deleteMany({ eventId: instance._id });
      await EventMember.deleteMany({ eventId: instance._id });
    }
    await Event.deleteMany({ parentEventId: eventId });
  }

  // Delete the event
  await Event.findByIdAndDelete(eventId);

  res.json(
    successResponse(
      {
        eventId,
        message: 'Event and all associated data deleted successfully'
      },
      'Event deleted successfully'
    )
  );
}));

/**
 * GET /api/events/:eventId/recurrence-instances
 * Get upcoming recurring event instances
 */
router.get("/:eventId/recurrence-instances", authenticateToken, asyncHandler(async (req, res) => {
  const { eventId } = req.params;
  const { _id } = req.user;
  const { maxInstances = 12 } = req.query;

  if (!isValidObjectId(eventId)) {
    throw new ApiError('Invalid event ID format', HTTP_STATUS.BAD_REQUEST);
  }

  // Check if user is a member
  const membership = await EventMember.findOne({ eventId, userId: _id }).lean();

  if (!membership) {
    throw new ApiError(
      ERROR_MESSAGES.NOT_EVENT_MEMBER,
      HTTP_STATUS.FORBIDDEN
    );
  }

  // Get the event
  const event = await Event.findById(eventId);

  if (!event) {
    throw new ApiError(
      ERROR_MESSAGES.EVENT_NOT_FOUND,
      HTTP_STATUS.NOT_FOUND
    );
  }

  if (!event.isRecurring) {
    throw new ApiError(
      'This is not a recurring event',
      HTTP_STATUS.BAD_REQUEST
    );
  }

  // Generate instances
  const instances = event.generateRecurrenceInstances(parseInt(maxInstances));

  res.json(
    successResponse({
      eventId,
      parentEvent: formatEvent(event),
      instances: instances.map(date => ({
        date: date.toISOString(),
        dateFormatted: date.toLocaleDateString('en-US', {
          weekday: 'short',
          year: 'numeric',
          month: 'short',
          day: 'numeric'
        })
      })),
      count: instances.length
    })
  );
}));

/**
 * POST /api/events/:eventId/generate-instances
 * Generate and save recurring event instances as actual events
 */
router.post("/:eventId/generate-instances", authenticateToken, asyncHandler(async (req, res) => {
  const { eventId } = req.params;
  const { _id } = req.user;
  const { maxInstances = 12 } = req.body;

  if (!isValidObjectId(eventId)) {
    throw new ApiError('Invalid event ID format', HTTP_STATUS.BAD_REQUEST);
  }

  // Check if user is a member and admin
  const membership = await EventMember.findOne({ eventId, userId: _id }).lean();

  if (!membership) {
    throw new ApiError(
      ERROR_MESSAGES.NOT_EVENT_MEMBER,
      HTTP_STATUS.FORBIDDEN
    );
  }

  if (membership.role !== USER_ROLES.ADMIN) {
    throw new ApiError(
      ERROR_MESSAGES.ONLY_ADMIN_CAN_UPDATE,
      HTTP_STATUS.FORBIDDEN
    );
  }

  // Get the parent event
  const parentEvent = await Event.findById(eventId);

  if (!parentEvent) {
    throw new ApiError(
      ERROR_MESSAGES.EVENT_NOT_FOUND,
      HTTP_STATUS.NOT_FOUND
    );
  }

  if (!parentEvent.isRecurring) {
    throw new ApiError(
      'This is not a recurring event',
      HTTP_STATUS.BAD_REQUEST
    );
  }

  // Generate instances
  const instanceDates = parentEvent.generateRecurrenceInstances(maxInstances);

  // Get all members of the parent event
  const members = await EventMember.find({ eventId }).lean();

  // Create event instances
  const createdInstances = [];
  for (const instanceDate of instanceDates) {
    // Check if instance already exists
    const existingInstance = await Event.findOne({
      parentEventId: eventId,
      recurrenceDate: instanceDate
    }).lean();

    if (existingInstance) {
      continue; // Skip if already exists
    }

    // Create instance event
    const instanceEvent = new Event({
      name: parentEvent.name,
      description: parentEvent.description,
      date: instanceDate.toISOString(),
      image: parentEvent.image,
      creatorId: parentEvent.creatorId,
      totalAmount: 0,
      memberCount: members.length,
      isRecurring: false,
      parentEventId: eventId,
      recurrenceDate: instanceDate,
    });

    await instanceEvent.save();

    // Copy members to instance
    for (const member of members) {
      await EventMember.create({
        eventId: instanceEvent._id,
        userId: member.userId,
        role: member.role,
      });
    }

    createdInstances.push(instanceEvent);
  }

  res.status(HTTP_STATUS.CREATED).json(
    successResponse({
      parentEventId: eventId,
      instances: createdInstances.map(formatEvent),
      count: createdInstances.length,
      skipped: instanceDates.length - createdInstances.length
    },
    `Generated ${createdInstances.length} recurring event instances`
    )
  );
}));

/**
 * POST /api/events/:eventId/skip-instance
 * Skip a specific recurring event instance
 */
router.post("/:eventId/skip-instance", authenticateToken, asyncHandler(async (req, res) => {
  const { eventId } = req.params;
  const { instanceDate } = req.body;
  const { _id } = req.user;

  if (!isValidObjectId(eventId)) {
    throw new ApiError('Invalid event ID format', HTTP_STATUS.BAD_REQUEST);
  }

  if (!instanceDate) {
    throw new ApiError(
      'Instance date is required',
      HTTP_STATUS.BAD_REQUEST
    );
  }

  // Check if user is a member and admin
  const membership = await EventMember.findOne({ eventId, userId: _id }).lean();

  if (!membership) {
    throw new ApiError(
      ERROR_MESSAGES.NOT_EVENT_MEMBER,
      HTTP_STATUS.FORBIDDEN
    );
  }

  if (membership.role !== USER_ROLES.ADMIN) {
    throw new ApiError(
      ERROR_MESSAGES.ONLY_ADMIN_CAN_UPDATE,
      HTTP_STATUS.FORBIDDEN
    );
  }

  // Get the event
  const event = await Event.findById(eventId);

  if (!event) {
    throw new ApiError(
      ERROR_MESSAGES.EVENT_NOT_FOUND,
      HTTP_STATUS.NOT_FOUND
    );
  }

  if (!event.isRecurring) {
    throw new ApiError(
      'This is not a recurring event',
      HTTP_STATUS.BAD_REQUEST
    );
  }

  // Skip the instance
  event.skipInstance(instanceDate);
  await event.save();

  res.json(
    successResponse({
      eventId,
      skippedDate: new Date(instanceDate).toISOString(),
      skippedInstances: event.skippedInstances
    },
    'Instance skipped successfully'
    )
  );
}));

/**
 * PUT /api/events/:eventId/recurrence
 * Update recurrence rule for a recurring event
 */
router.put("/:eventId/recurrence", authenticateToken, asyncHandler(async (req, res) => {
  const { eventId } = req.params;
  const { recurrenceRule } = req.body;
  const { _id } = req.user;

  if (!isValidObjectId(eventId)) {
    throw new ApiError('Invalid event ID format', HTTP_STATUS.BAD_REQUEST);
  }

  // Check if user is a member and admin
  const membership = await EventMember.findOne({ eventId, userId: _id }).lean();

  if (!membership) {
    throw new ApiError(
      ERROR_MESSAGES.NOT_EVENT_MEMBER,
      HTTP_STATUS.FORBIDDEN
    );
  }

  if (membership.role !== USER_ROLES.ADMIN) {
    throw new ApiError(
      ERROR_MESSAGES.ONLY_ADMIN_CAN_UPDATE,
      HTTP_STATUS.FORBIDDEN
    );
  }

  // Get the event
  const event = await Event.findById(eventId);

  if (!event) {
    throw new ApiError(
      ERROR_MESSAGES.EVENT_NOT_FOUND,
      HTTP_STATUS.NOT_FOUND
    );
  }

  if (!event.isRecurring) {
    throw new ApiError(
      'This is not a recurring event',
      HTTP_STATUS.BAD_REQUEST
    );
  }

  // Validate recurrence rule
  if (!recurrenceRule || !recurrenceRule.frequency) {
    throw new ApiError(
      'Recurrence rule with frequency is required',
      HTTP_STATUS.BAD_REQUEST
    );
  }

  const validFrequencies = ['daily', 'weekly', 'monthly', 'yearly'];
  if (!validFrequencies.includes(recurrenceRule.frequency)) {
    throw new ApiError(
      `Invalid frequency. Must be one of: ${validFrequencies.join(', ')}`,
      HTTP_STATUS.BAD_REQUEST
    );
  }

  // Update recurrence rule
  event.recurrenceRule = recurrenceRule;
  await event.save();

  res.json(
    successResponse({
      eventId,
      event: formatEvent(event),
      recurrenceRule: event.recurrenceRule
    },
    'Recurrence rule updated successfully'
    )
  );
}));

module.exports = router;
