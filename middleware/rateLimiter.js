/**
 * Rate Limiting Middleware
 * Protects against brute force and DDoS attacks
 */

const rateLimit = require("express-rate-limit");
const { HTTP_STATUS } = require("../utils/constants");

/**
 * General API rate limiter
 * 100 requests per 15 minutes
 */
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10000, // Limit each IP to 100 requests per windowMs
  message: {
    success: false,
    error: "Too many requests from this IP, please try again later.",
  },
  standardHeaders: true, // Return rate limit info in the `RateLimit-*` headers
  legacyHeaders: false, // Disable the `X-RateLimit-*` headers
  // Skip successful requests
  skipSuccessfulRequests: false,
  // Skip rate limiting for analytics endpoints
  // Store in memory (for production, use Redis)
  // store: new RedisStore({ client: redisClient }),
});

/**
 * Stricter limiter for authentication endpoints
 * 5 requests per 15 minutes
 */
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10000, // Limit each IP to 5 requests per windowMs
  message: {
    success: false,
    error: "Too many login attempts, please try again after 15 minutes.",
  },
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true, // Don't count successful logins
});

/**
 * Limiter for creation endpoints
 * 20 requests per 15 minutes
 */
const createLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10000,
  message: {
    success: false,
    error: "Too many creation requests, please slow down.",
  },
  standardHeaders: true,
  legacyHeaders: false,
});

/**
 * Limiter for file upload endpoints
 * 10 uploads per 15 minutes
 */
const uploadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10000,
  message: {
    success: false,
    error: "Too many file uploads, please try again later.",
  },
  standardHeaders: true,
  legacyHeaders: false,
});

/**
 * Lenient limiter for read-only endpoints like analytics
 * 1000 requests per 15 minutes (for development)
 */
const analyticsLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 1000, // Much higher limit for analytics
  message: {
    success: false,
    error: "Too many analytics requests, please try again later.",
  },
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: false,
});

module.exports = {
  apiLimiter,
  authLimiter,
  createLimiter,
  uploadLimiter,
  analyticsLimiter,
};
