/**
 * Notification Routes
 * API endpoints for push notifications
 */

const express = require('express');
const { authenticateToken } = require('../middleware/auth');
const {
  HTTP_STATUS,
  ERROR_MESSAGES,
} = require('../utils/constants');
const { successResponse } = require('../utils/responseFormatter');
const { ApiError, asyncHandler } = require('../utils/errorHandler');
const DeviceToken = require('../models/DeviceToken');
const {
  getNotificationsForUser,
  getUnreadCount,
  markAsRead,
  markAllAsRead,
  deleteNotification,
} = require('../services/notificationService');

const router = express.Router();

// ============================================
// DEVICE TOKEN MANAGEMENT
// ============================================

/**
 * POST /api/notifications/register-token
 * Register device token for push notifications
 */
router.post(
  '/register-token',
  authenticateToken,
  asyncHandler(async (req, res) => {
    const { _id } = req.user;
    const { token, platform, deviceName, deviceModel } = req.body;

    // Validate required fields
    if (!token) {
      throw new ApiError(
        'Device token is required',
        HTTP_STATUS.BAD_REQUEST
      );
    }

    // Register token
    const deviceToken = await DeviceToken.registerToken(_id, token, {
      platform: platform || 'unknown',
      deviceName,
      deviceModel,
    });

    console.log(`📱 Device token registered for user ${_id}:`, platform);

    res.json(
      successResponse(
        {
          deviceToken: {
            id: deviceToken._id,
            platform: deviceToken.platform,
            active: deviceToken.active,
          },
        },
        'Device token registered successfully'
      )
    );
  })
);

/**
 * DELETE /api/notifications/unregister-token
 * Unregister device token
 */
router.delete(
  '/unregister-token',
  authenticateToken,
  asyncHandler(async (req, res) => {
    const { token } = req.body;

    if (!token) {
      throw new ApiError(
        'Device token is required',
        HTTP_STATUS.BAD_REQUEST
      );
    }

    await DeviceToken.unregisterToken(token);

    console.log(`📱 Device token unregistered:`, token);

    res.json(
      successResponse(
        {},
        'Device token unregistered successfully'
      )
    );
  })
);

// ============================================
// NOTIFICATION MANAGEMENT
// ============================================

/**
 * GET /api/notifications
 * Get all notifications for authenticated user
 * Query params:
 *   - page: page number (default: 1)
 *   - limit: items per page (default: 20)
 *   - unreadOnly: filter unread only (default: false)
 *   - type: filter by notification type
 */
router.get(
  '/',
  authenticateToken,
  asyncHandler(async (req, res) => {
    const { _id } = req.user;
    const { 
      page = 1, 
      limit = 20, 
      unreadOnly = false,
      type,
    } = req.query;

    const result = await getNotificationsForUser(_id, {
      page: parseInt(page),
      limit: Math.min(100, parseInt(limit)),
      unreadOnly: unreadOnly === 'true',
      type,
    });

    res.json(
      successResponse({
        notifications: result.notifications,
        pagination: result.pagination,
      })
    );
  })
);

/**
 * GET /api/notifications/unread
 * Get unread notification count
 */
router.get(
  '/unread',
  authenticateToken,
  asyncHandler(async (req, res) => {
    const { _id } = req.user;

    const count = await getUnreadCount(_id);

    res.json(
      successResponse({
        unreadCount: count,
      })
    );
  })
);

/**
 * PATCH /api/notifications/:id/read
 * Mark notification as read
 */
router.patch(
  '/:id/read',
  authenticateToken,
  asyncHandler(async (req, res) => {
    const { _id } = req.user;
    const { id } = req.params;

    const notification = await markAsRead(id, _id);

    if (!notification) {
      throw new ApiError(
        ERROR_MESSAGES.NOT_FOUND,
        HTTP_STATUS.NOT_FOUND
      );
    }

    res.json(
      successResponse(
        {
          notification: {
            id: notification._id,
            read: notification.read,
            readAt: notification.readAt,
          },
        },
        'Notification marked as read'
      )
    );
  })
);

/**
 * PATCH /api/notifications/read-all
 * Mark all notifications as read
 */
router.patch(
  '/read-all',
  authenticateToken,
  asyncHandler(async (req, res) => {
    const { _id } = req.user;

    const result = await markAllAsRead(_id);

    res.json(
      successResponse(
        {
          modifiedCount: result.modifiedCount,
        },
        'All notifications marked as read'
      )
    );
  })
);

/**
 * DELETE /api/notifications/:id
 * Delete a notification
 */
router.delete(
  '/:id',
  authenticateToken,
  asyncHandler(async (req, res) => {
    const { _id } = req.user;
    const { id } = req.params;

    const deleted = await deleteNotification(id, _id);

    if (!deleted) {
      throw new ApiError(
        ERROR_MESSAGES.NOT_FOUND,
        HTTP_STATUS.NOT_FOUND
      );
    }

    res.json(
      successResponse(
        {},
        'Notification deleted successfully'
      )
    );
  })
);

module.exports = router;
