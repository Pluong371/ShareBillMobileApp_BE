const express = require("express");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const User = require("../models/User");
const { authenticateToken } = require("../middleware/auth");
const { authLimiter } = require("../middleware/rateLimiter");
const {
  HTTP_STATUS,
  JWT_CONFIG,
  ERROR_MESSAGES,
} = require("../utils/constants");
const {
  isValidEmail,
  isValidPassword,
  validateRequiredFields,
  sanitizeString,
} = require("../utils/validators");
const {
  formatUser,
  successResponse,
  errorResponse,
} = require("../utils/responseFormatter");
const { ApiError, asyncHandler } = require("../utils/errorHandler");
const { sendPasswordResetEmail, sendWelcomeEmail } = require("../services/emailService");

const router = express.Router();

/**
 * Generate JWT token for user
 */
const generateToken = (userId) => {
  return jwt.sign({ userId }, JWT_CONFIG.SECRET, {
    expiresIn: JWT_CONFIG.EXPIRES_IN,
  });
};

/**
 * POST /api/auth/register
 * Register a new user
 * Rate limited: 5 attempts per 15 minutes
 */
router.post(
  "/register",
  authLimiter,
  asyncHandler(async (req, res) => {
    const { email, password, displayName, phoneNumber } = req.body;

    // Validate required fields
    const validation = validateRequiredFields(req.body, ["email", "password"]);
    if (!validation.isValid) {
      throw new ApiError(
        ERROR_MESSAGES.MISSING_REQUIRED_FIELDS,
        HTTP_STATUS.BAD_REQUEST,
        `Missing: ${validation.missingFields.join(", ")}`
      );
    }

    // Validate email format
    if (!isValidEmail(email)) {
      throw new ApiError(ERROR_MESSAGES.INVALID_EMAIL, HTTP_STATUS.BAD_REQUEST);
    }

    // Validate password strength
    if (!isValidPassword(password)) {
      throw new ApiError(
        ERROR_MESSAGES.PASSWORD_TOO_SHORT,
        HTTP_STATUS.BAD_REQUEST
      );
    }

    // Check if user already exists
    const existingUser = await User.findOne({ email: email.toLowerCase() });
    if (existingUser) {
      throw new ApiError(
        ERROR_MESSAGES.EMAIL_ALREADY_EXISTS,
        HTTP_STATUS.CONFLICT
      );
    }

    // Create new user
    const user = new User({
      email: email.toLowerCase(),
      password,
      displayName: displayName ? sanitizeString(displayName) : null,
      phoneNumber: phoneNumber ? sanitizeString(phoneNumber) : null,
    });

    await user.save();

    const token = generateToken(user._id);

    // Send welcome email (async, don't wait)
    sendWelcomeEmail(user.email, user.displayName || 'there')
      .then(() => console.log('✉️ Welcome email sent to:', user.email))
      .catch(err => console.error('❌ Welcome email failed:', err.message));

    res.status(HTTP_STATUS.CREATED).json(
      successResponse(
        {
          token,
          user: formatUser(user),
        },
        "User registered successfully"
      )
    );
  })
);

/**
 * POST /api/auth/login
 * Login user
 * Rate limited: 5 attempts per 15 minutes
 */
router.post(
  "/login",
  authLimiter,
  asyncHandler(async (req, res) => {
    const { email, password } = req.body;

    // Validate required fields
    const validation = validateRequiredFields(req.body, ["email", "password"]);
    if (!validation.isValid) {
      throw new ApiError(
        ERROR_MESSAGES.MISSING_REQUIRED_FIELDS,
        HTTP_STATUS.BAD_REQUEST,
        `Missing: ${validation.missingFields.join(", ")}`
      );
    }

    // Find user by email
    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      throw new ApiError(
        ERROR_MESSAGES.INVALID_CREDENTIALS,
        HTTP_STATUS.UNAUTHORIZED
      );
    }

    // Verify password
    const isPasswordValid = await user.comparePassword(password);
    if (!isPasswordValid) {
      throw new ApiError(
        ERROR_MESSAGES.INVALID_CREDENTIALS,
        HTTP_STATUS.UNAUTHORIZED
      );
    }

    const token = generateToken(user._id);

    res.json(
      successResponse(
        {
          token,
          user: formatUser(user),
        },
        "Login successful"
      )
    );
  })
);

/**
 * GET /api/auth/profile
 * Get current user profile
 */
router.get(
  "/profile",
  authenticateToken,
  asyncHandler(async (req, res) => {
    const { _id } = req.user;

    const user = await User.findById(_id).select("-password");

    if (!user) {
      throw new ApiError(ERROR_MESSAGES.USER_NOT_FOUND, HTTP_STATUS.NOT_FOUND);
    }

    res.json(
      successResponse(
        { user: formatUser(user) },
        "Profile retrieved successfully"
      )
    );
  })
);

/**
 * PUT /api/auth/profile
 * Update current user profile
 */
router.put(
  "/profile",
  authenticateToken,
  asyncHandler(async (req, res) => {
    const { _id } = req.user;
    const { displayName, phoneNumber } = req.body;

    const updateData = {};

    if (displayName !== undefined) {
      updateData.displayName = displayName ? sanitizeString(displayName) : null;
    }
    if (phoneNumber !== undefined) {
      updateData.phoneNumber = phoneNumber ? sanitizeString(phoneNumber) : null;
    }

    const user = await User.findByIdAndUpdate(_id, updateData, {
      new: true,
      runValidators: true,
    }).select("-password");

    res.json(
      successResponse(
        { user: formatUser(user) },
        "Profile updated successfully"
      )
    );
  })
);

/**
 * POST /api/auth/forgot-password
 * Request password reset token
 * Rate limited: 5 attempts per 15 minutes
 */
router.post(
  "/forgot-password",
  authLimiter,
  asyncHandler(async (req, res) => {
    const { email } = req.body;

    // Validate required fields
    const validation = validateRequiredFields(req.body, ["email"]);
    if (!validation.isValid) {
      throw new ApiError(
        ERROR_MESSAGES.MISSING_REQUIRED_FIELDS,
        HTTP_STATUS.BAD_REQUEST,
        "Email is required"
      );
    }

    // Validate email format
    if (!isValidEmail(email)) {
      throw new ApiError(ERROR_MESSAGES.INVALID_EMAIL, HTTP_STATUS.BAD_REQUEST);
    }

    // Find user by email
    const user = await User.findOne({ email: email.toLowerCase() });

    // Always return success even if user not found (security best practice)
    if (!user) {
      return res.json(
        successResponse(
          {},
          "If an account with that email exists, a password reset link has been sent"
        )
      );
    }

    // Generate reset token
    const resetToken = user.generateResetToken();
    await user.save();

    // Send password reset email
    try {
      await sendPasswordResetEmail(user.email, resetToken, user.displayName);
      console.log('✉️ Password reset email sent to:', user.email);
      
      res.json(
        successResponse(
          {},
          "If an account with that email exists, a password reset link has been sent"
        )
      );
    } catch (error) {
      console.error('❌ Password reset email failed:', error.message);
      
      // Even if email fails, return success for security
      res.json(
        successResponse(
          {},
          "If an account with that email exists, a password reset link has been sent"
        )
      );
    }
  })
);

/**
 * POST /api/auth/reset-password
 * Reset password using token
 * Rate limited: 5 attempts per 15 minutes
 */
router.post(
  "/reset-password",
  authLimiter,
  asyncHandler(async (req, res) => {
    const { token, newPassword } = req.body;

    // Validate required fields
    const validation = validateRequiredFields(req.body, ["token", "newPassword"]);
    if (!validation.isValid) {
      throw new ApiError(
        ERROR_MESSAGES.MISSING_REQUIRED_FIELDS,
        HTTP_STATUS.BAD_REQUEST,
        `Missing: ${validation.missingFields.join(", ")}`
      );
    }

    // Validate password strength
    if (!isValidPassword(newPassword)) {
      throw new ApiError(
        ERROR_MESSAGES.PASSWORD_TOO_SHORT,
        HTTP_STATUS.BAD_REQUEST
      );
    }

    // Hash the token to compare with stored hash
    const hashedToken = crypto
      .createHash('sha256')
      .update(token)
      .digest('hex');

    // Find user with valid reset token
    const user = await User.findOne({
      resetPasswordToken: hashedToken,
      resetPasswordExpires: { $gt: Date.now() }
    });

    if (!user) {
      throw new ApiError(
        'Password reset token is invalid or has expired',
        HTTP_STATUS.BAD_REQUEST
      );
    }

    // Update password
    user.password = newPassword;
    user.resetPasswordToken = null;
    user.resetPasswordExpires = null;
    await user.save();

    // Generate new JWT token
    const authToken = generateToken(user._id);

    res.json(
      successResponse(
        {
          token: authToken,
          user: formatUser(user)
        },
        "Password has been reset successfully"
      )
    );
  })
);

module.exports = router;

