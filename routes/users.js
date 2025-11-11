const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const { authenticateToken } = require("../middleware/auth");
const { HTTP_STATUS } = require("../utils/constants");
const { successResponse } = require("../utils/responseFormatter");
const { ApiError, asyncHandler } = require("../utils/errorHandler");
const userService = require("../services/userService");

const router = express.Router();

// Configure multer for avatar uploads
const avatarStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(__dirname, "..", "uploads", "avatars");
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    cb(null, "avatar-" + uniqueSuffix + path.extname(file.originalname));
  },
});

const avatarUpload = multer({
  storage: avatarStorage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB limit
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png|gif|webp/;
    const extname = allowedTypes.test(
      path.extname(file.originalname).toLowerCase()
    );
    const mimetype = allowedTypes.test(file.mimetype);

    if (extname && mimetype) {
      return cb(null, true);
    } else {
      cb(new Error("Only image files are allowed (jpeg, jpg, png, gif, webp)"));
    }
  },
});

/**
 * GET /api/users
 * Get all users (excluding passwords)
 */
router.get(
  "/",
  authenticateToken,
  asyncHandler(async (req, res) => {
    const users = await userService.getAllUsers();

    res.json(
      successResponse({
        users,
        count: users.length,
      })
    );
  })
);

/**
 * GET /api/users/:userId
 * Get user by ID
 */
router.get(
  "/:userId",
  authenticateToken,
  asyncHandler(async (req, res) => {
    const { userId } = req.params;
    const user = await userService.getUserById(userId);

    res.json(
      successResponse({
        user,
      })
    );
  })
);

/**
 * GET /api/users/search/:query
 * Search users by email or display name
 */
router.get(
  "/search/:query",
  authenticateToken,
  asyncHandler(async (req, res) => {
    const { query } = req.params;
    const users = await userService.searchUsers(query, 20);

    res.json(
      successResponse({
        users,
        count: users.length,
      })
    );
  })
);

/**
 * POST /api/users/upload-avatar
 * Upload user avatar
 */
router.post(
  "/upload-avatar",
  authenticateToken,
  avatarUpload.single("avatar"),
  asyncHandler(async (req, res) => {
    if (!req.file) {
      throw new ApiError("No file uploaded", HTTP_STATUS.BAD_REQUEST);
    }

    const avatarUrl = `/uploads/avatars/${req.file.filename}`;

    res.json(
      successResponse({
        avatarUrl: avatarUrl,
        message: "Avatar uploaded successfully",
      })
    );
  })
);

/**
 * PUT /api/users/:userId/profile
 * Update user profile
 */
router.put(
  "/:userId/profile",
  authenticateToken,
  asyncHandler(async (req, res) => {
    const { userId } = req.params;
    const { displayName, phoneNumber, avatarUrl, preferredCurrency } = req.body;

    // Verify user can only update their own profile
    userService.verifyOwnership(req.user._id.toString(), userId);

    const user = await userService.updateProfile(userId, {
      displayName,
      phoneNumber,
      avatarUrl,
      preferredCurrency,
    });

    res.json(
      successResponse({
        user,
        message: "Profile updated successfully",
      })
    );
  })
);

/**
 * PUT /api/users/:userId/settings
 * Update user settings (notifications, privacy)
 */
router.put(
  "/:userId/settings",
  authenticateToken,
  asyncHandler(async (req, res) => {
    const { userId } = req.params;
    const { notificationSettings, privacySettings } = req.body;

    // Verify user can only update their own settings
    userService.verifyOwnership(req.user._id.toString(), userId);

    const user = await userService.updateSettings(userId, {
      notificationSettings,
      privacySettings,
    });

    res.json(
      successResponse({
        user,
        message: "Settings updated successfully",
      })
    );
  })
);

/**
 * PUT /api/users/:userId/password
 * Change user password
 */
router.put(
  "/:userId/password",
  authenticateToken,
  asyncHandler(async (req, res) => {
    const { userId } = req.params;
    const { currentPassword, newPassword } = req.body;

    // Verify user can only change their own password
    // Note: req.user.userId might be different from req.user._id, check both
    const requestUserId = req.user.userId || req.user._id?.toString();
    userService.verifyOwnership(requestUserId, userId);

    await userService.changePassword(userId, currentPassword, newPassword);

    res.json(
      successResponse({
        message: "Password changed successfully",
      })
    );
  })
);

/**
 * GET /api/users/:userId/stats
 * Get user statistics
 */
router.get(
  "/:userId/stats",
  authenticateToken,
  asyncHandler(async (req, res) => {
    const { userId } = req.params;
    const stats = await userService.getUserStats(userId);

    res.json(
      successResponse({
        stats,
      })
    );
  })
);

/**
 * DELETE /api/users/:userId
 * Delete user account
 */
router.delete(
  "/:userId",
  authenticateToken,
  asyncHandler(async (req, res) => {
    const { userId } = req.params;
    const { password } = req.body;

    // Verify user can only delete their own account
    const requestUserId = req.user.userId || req.user._id?.toString();
    userService.verifyOwnership(requestUserId, userId);

    await userService.deleteAccount(userId, password);

    res.json(
      successResponse({
        message: "Account deleted successfully",
      })
    );
  })
);

module.exports = router;
