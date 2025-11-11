/**
 * Settlement Routes
 * API endpoints for smart settlement optimization
 */

const express = require('express');
const { authenticateToken } = require('../middleware/auth');
const {
  HTTP_STATUS,
  ERROR_MESSAGES,
} = require('../utils/constants');
const { isValidObjectId } = require('../utils/validators');
const { successResponse } = require('../utils/responseFormatter');
const { ApiError, asyncHandler } = require('../utils/errorHandler');
const EventMember = require('../models/EventMember');
const {
  calculateOptimizedSettlement,
  getSettlementStatus,
  getUserSettlement,
} = require('../services/settlementService');

const router = express.Router();

/**
 * GET /api/events/:eventId/settlement
 * Get optimized settlement plan for an event
 */
router.get(
  '/:eventId',
  authenticateToken,
  asyncHandler(async (req, res) => {
    const { eventId } = req.params;
    const { _id } = req.user;

    if (!isValidObjectId(eventId)) {
      throw new ApiError('Invalid event ID format', HTTP_STATUS.BAD_REQUEST);
    }

    // Check if user is a member of the event
    const membership = await EventMember.findOne({ eventId, userId: _id }).lean();

    if (!membership) {
      throw new ApiError(
        ERROR_MESSAGES.NOT_EVENT_MEMBER,
        HTTP_STATUS.FORBIDDEN
      );
    }

    // Calculate optimized settlement
    const settlement = await calculateOptimizedSettlement(eventId);

    console.log(`💡 Settlement optimization for event ${eventId}:`);
    console.log(`   Original: ${settlement.originalTransactionCount} transactions`);
    console.log(`   Optimized: ${settlement.optimizedTransactionCount} transactions`);
    console.log(`   Savings: ${settlement.savingsPercentage}%`);

    res.json(
      successResponse(
        {
          settlement,
        },
        'Settlement calculated successfully'
      )
    );
  })
);

/**
 * GET /api/events/:eventId/settlement/status
 * Get settlement status for an event
 */
router.get(
  '/:eventId/status',
  authenticateToken,
  asyncHandler(async (req, res) => {
    const { eventId } = req.params;
    const { _id } = req.user;

    if (!isValidObjectId(eventId)) {
      throw new ApiError('Invalid event ID format', HTTP_STATUS.BAD_REQUEST);
    }

    // Check if user is a member of the event
    const membership = await EventMember.findOne({ eventId, userId: _id }).lean();

    if (!membership) {
      throw new ApiError(
        ERROR_MESSAGES.NOT_EVENT_MEMBER,
        HTTP_STATUS.FORBIDDEN
      );
    }

    // Get settlement status
    const status = await getSettlementStatus(eventId);

    res.json(
      successResponse(
        {
          status,
        },
        'Settlement status retrieved successfully'
      )
    );
  })
);

/**
 * GET /api/events/:eventId/settlement/user
 * Get settlement info for current user
 */
router.get(
  '/:eventId/user',
  authenticateToken,
  asyncHandler(async (req, res) => {
    const { eventId } = req.params;
    const { _id } = req.user;

    if (!isValidObjectId(eventId)) {
      throw new ApiError('Invalid event ID format', HTTP_STATUS.BAD_REQUEST);
    }

    // Check if user is a member of the event
    const membership = await EventMember.findOne({ eventId, userId: _id }).lean();

    if (!membership) {
      throw new ApiError(
        ERROR_MESSAGES.NOT_EVENT_MEMBER,
        HTTP_STATUS.FORBIDDEN
      );
    }

    // Get user's settlement info
    const userSettlement = await getUserSettlement(eventId, _id);

    res.json(
      successResponse(
        {
          settlement: userSettlement,
        },
        'User settlement retrieved successfully'
      )
    );
  })
);

module.exports = router;
