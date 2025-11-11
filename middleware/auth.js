const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { HTTP_STATUS, JWT_CONFIG, ERROR_MESSAGES } = require("../utils/constants");
const { ApiError } = require("../utils/errorHandler");

/**
 * Middleware to authenticate JWT token
 */
const authenticateToken = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader) {
      throw new ApiError(
        'No authorization header provided',
        HTTP_STATUS.UNAUTHORIZED
      );
    }

    const token = authHeader.split(" ")[1];

    if (!token) {
      throw new ApiError(
        'No token provided',
        HTTP_STATUS.UNAUTHORIZED
      );
    }

    // Verify token
    const decoded = jwt.verify(token, JWT_CONFIG.SECRET);

    // Get user from database
    const user = await User.findById(decoded.userId).select("-password");

    if (!user) {
      throw new ApiError(
        ERROR_MESSAGES.USER_NOT_FOUND,
        HTTP_STATUS.UNAUTHORIZED
      );
    }

    // Attach user to request
    req.user = {
      _id: user._id,
      email: user.email,
      displayName: user.displayName,
      phoneNumber: user.phoneNumber,
    };

    next();
  } catch (error) {
    // JWT errors are handled by global error handler
    next(error);
  }
};

/**
 * Optional authentication middleware
 * Attaches user if token is valid, but doesn't throw error if not
 */
const optionalAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (authHeader) {
      const token = authHeader.split(" ")[1];

      if (token) {
        const decoded = jwt.verify(token, JWT_CONFIG.SECRET);
        const user = await User.findById(decoded.userId).select("-password");

        if (user) {
          req.user = {
            _id: user._id,
            email: user.email,
            displayName: user.displayName,
            phoneNumber: user.phoneNumber,
          };
        }
      }
    }

    next();
  } catch (error) {
    // Silently fail for optional auth
    next();
  }
};

module.exports = {
  authenticateToken,
  optionalAuth,
};
