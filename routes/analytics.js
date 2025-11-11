/**
 * Analytics Routes
 * API endpoints for spending analytics
 */

const express = require("express");
const { authenticateToken } = require("../middleware/auth");
const { analyticsLimiter } = require("../middleware/rateLimiter");
const { HTTP_STATUS } = require("../utils/constants");
const { successResponse } = require("../utils/responseFormatter");
const { asyncHandler } = require("../utils/errorHandler");
const {
  getComprehensiveAnalytics,
  getSpendingOverview,
  getCategoryBreakdown,
  getSpendingTrends,
  getTopSpenders,
} = require("../services/analyticsService");

const router = express.Router();

// Apply lenient rate limiter for all analytics routes
router.use(analyticsLimiter);

/**
 * GET /api/analytics
 * Get comprehensive analytics for current user
 */
router.get(
  "/",
  authenticateToken,
  asyncHandler(async (req, res) => {
    const { _id } = req.user;
    const { startDate, endDate } = req.query;

    const analytics = await getComprehensiveAnalytics(_id, {
      startDate,
      endDate,
    });

    res.json(
      successResponse(
        {
          analytics,
        },
        "Analytics retrieved successfully"
      )
    );
  })
);

/**
 * GET /api/analytics/overview
 * Get spending overview
 */
router.get(
  "/overview",
  authenticateToken,
  asyncHandler(async (req, res) => {
    const { _id } = req.user;
    const { startDate, endDate } = req.query;

    const overview = await getSpendingOverview(_id, {
      startDate,
      endDate,
    });

    res.json(
      successResponse(
        {
          overview,
        },
        "Overview retrieved successfully"
      )
    );
  })
);

/**
 * GET /api/analytics/categories
 * Get category breakdown
 */
router.get(
  "/categories",
  authenticateToken,
  asyncHandler(async (req, res) => {
    const { _id } = req.user;
    const { startDate, endDate } = req.query;

    const categories = await getCategoryBreakdown(_id, {
      startDate,
      endDate,
    });

    res.json(
      successResponse(
        {
          categories,
        },
        "Categories retrieved successfully"
      )
    );
  })
);

/**
 * GET /api/analytics/trends
 * Get spending trends
 */
router.get(
  "/trends",
  authenticateToken,
  asyncHandler(async (req, res) => {
    const { _id } = req.user;
    const { months = 6 } = req.query;

    const trends = await getSpendingTrends(_id, parseInt(months));

    res.json(
      successResponse(
        {
          trends,
        },
        "Trends retrieved successfully"
      )
    );
  })
);

/**
 * GET /api/analytics/top-spenders
 * Get top spenders
 */
router.get(
  "/top-spenders",
  authenticateToken,
  asyncHandler(async (req, res) => {
    const { _id } = req.user;
    const { limit = 5 } = req.query;

    const topSpenders = await getTopSpenders(_id, parseInt(limit));

    res.json(
      successResponse(
        {
          topSpenders,
        },
        "Top spenders retrieved successfully"
      )
    );
  })
);

module.exports = router;
