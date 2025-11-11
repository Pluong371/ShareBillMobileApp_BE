const User = require("../models/User");
const Event = require("../models/Event");
const EventMember = require("../models/EventMember");
const Bill = require("../models/Bill");
const path = require("path");
const fs = require("fs");
const { formatUser } = require("../utils/responseFormatter");
const { ApiError } = require("../utils/errorHandler");
const { HTTP_STATUS, ERROR_MESSAGES } = require("../utils/constants");
const { isValidObjectId } = require("../utils/validators");

class UserService {
  /**
   * Get all users
   * @returns {Promise<Array>} Array of formatted users
   */
  async getAllUsers() {
    const users = await User.find()
      .select("-password")
      .sort({ createdAt: -1 })
      .lean();

    return users.map(formatUser);
  }

  /**
   * Get user by ID
   * @param {string} userId - User ID
   * @returns {Promise<Object>} Formatted user object
   * @throws {ApiError} If user not found or invalid ID
   */
  async getUserById(userId) {
    if (!isValidObjectId(userId)) {
      throw new ApiError("Invalid user ID format", HTTP_STATUS.BAD_REQUEST);
    }

    const user = await User.findById(userId).select("-password").lean();

    if (!user) {
      throw new ApiError(ERROR_MESSAGES.USER_NOT_FOUND, HTTP_STATUS.NOT_FOUND);
    }

    return formatUser(user);
  }

  /**
   * Search users by email or display name
   * @param {string} query - Search query
   * @param {number} limit - Maximum results (default: 20)
   * @returns {Promise<Array>} Array of formatted users
   */
  async searchUsers(query, limit = 20) {
    if (!query || query.trim().length === 0) {
      return [];
    }

    const searchQuery = query.trim();

    const users = await User.find({
      $or: [
        { email: { $regex: searchQuery, $options: "i" } },
        { displayName: { $regex: searchQuery, $options: "i" } },
      ],
    })
      .select("-password")
      .limit(limit)
      .lean();

    return users.map(formatUser);
  }

  /**
   * Update user profile
   * @param {string} userId - User ID
   * @param {Object} updateData - Data to update
   * @returns {Promise<Object>} Updated user object
   * @throws {ApiError} If user not found or unauthorized
   */
  async updateProfile(userId, updateData) {
    if (!isValidObjectId(userId)) {
      throw new ApiError("Invalid user ID format", HTTP_STATUS.BAD_REQUEST);
    }

    const user = await User.findById(userId);

    if (!user) {
      throw new ApiError(ERROR_MESSAGES.USER_NOT_FOUND, HTTP_STATUS.NOT_FOUND);
    }

    // Update fields if provided
    if (updateData.displayName !== undefined) {
      user.displayName = updateData.displayName;
    }
    if (updateData.phoneNumber !== undefined) {
      user.phoneNumber = updateData.phoneNumber;
    }
    if (updateData.avatarUrl !== undefined) {
      user.avatarUrl = updateData.avatarUrl;
    }
    if (updateData.preferredCurrency !== undefined) {
      user.preferredCurrency = updateData.preferredCurrency;
    }

    await user.save();

    return formatUser(user.toObject());
  }

  /**
   * Update user settings (notifications, privacy)
   * @param {string} userId - User ID
   * @param {Object} settings - Settings to update
   * @returns {Promise<Object>} Updated user object
   * @throws {ApiError} If user not found
   */
  async updateSettings(userId, settings) {
    if (!isValidObjectId(userId)) {
      throw new ApiError("Invalid user ID format", HTTP_STATUS.BAD_REQUEST);
    }

    const user = await User.findById(userId);

    if (!user) {
      throw new ApiError(ERROR_MESSAGES.USER_NOT_FOUND, HTTP_STATUS.NOT_FOUND);
    }

    // Update notification settings
    if (settings.notificationSettings) {
      if (settings.notificationSettings.pushEnabled !== undefined) {
        user.notificationSettings.pushEnabled =
          settings.notificationSettings.pushEnabled;
      }
      if (settings.notificationSettings.emailEnabled !== undefined) {
        user.notificationSettings.emailEnabled =
          settings.notificationSettings.emailEnabled;
      }
    }

    // Update privacy settings
    if (settings.privacySettings) {
      if (settings.privacySettings.profileVisible !== undefined) {
        user.privacySettings.profileVisible =
          settings.privacySettings.profileVisible;
      }
    }

    await user.save();

    return formatUser(user.toObject());
  }

  /**
   * Change user password
   * @param {string} userId - User ID
   * @param {string} currentPassword - Current password
   * @param {string} newPassword - New password
   * @returns {Promise<void>}
   * @throws {ApiError} If password is incorrect or invalid
   */
  async changePassword(userId, currentPassword, newPassword) {
    if (!currentPassword || !newPassword) {
      throw new ApiError(
        "Current password and new password are required",
        HTTP_STATUS.BAD_REQUEST
      );
    }

    if (newPassword.length < 6) {
      throw new ApiError(
        "New password must be at least 6 characters long",
        HTTP_STATUS.BAD_REQUEST
      );
    }

    if (!isValidObjectId(userId)) {
      throw new ApiError("Invalid user ID format", HTTP_STATUS.BAD_REQUEST);
    }

    const user = await User.findById(userId);

    if (!user) {
      throw new ApiError(ERROR_MESSAGES.USER_NOT_FOUND, HTTP_STATUS.NOT_FOUND);
    }

    // Verify current password
    const isPasswordValid = await user.comparePassword(currentPassword);
    if (!isPasswordValid) {
      throw new ApiError(
        "Current password is incorrect",
        HTTP_STATUS.UNAUTHORIZED
      );
    }

    // Update password (will be hashed by pre-save hook)
    user.password = newPassword;
    await user.save();
  }

  /**
   * Get user statistics
   * @param {string} userId - User ID
   * @returns {Promise<Object>} User statistics
   * @throws {ApiError} If invalid user ID
   */
  async getUserStats(userId) {
    if (!isValidObjectId(userId)) {
      throw new ApiError("Invalid user ID format", HTTP_STATUS.BAD_REQUEST);
    }

    // Get events created by user
    const eventsCreated = await Event.countDocuments({ creatorId: userId });

    // Get active events (events where user is a member)
    const activeEventMembers = await EventMember.find({ userId }).lean();
    const activeEvents = activeEventMembers.length;

    // Get bills where user is a participant
    const bills = await Bill.find({
      "participants.userId": userId,
    }).lean();

    // Calculate total spent and bills paid
    let totalSpent = 0;
    let billsPaid = 0;
    let totalOwed = 0;

    bills.forEach((bill) => {
      const userParticipant = bill.participants.find(
        (p) => p.userId.toString() === userId
      );
      if (userParticipant) {
        totalSpent += userParticipant.amount || 0;
        if (userParticipant.paid) {
          billsPaid++;
        } else {
          totalOwed += userParticipant.amount || 0;
        }
      }
    });

    return {
      eventsCreated,
      activeEvents,
      billsPaid,
      totalBills: bills.length,
      totalSpent,
      totalOwed,
    };
  }

  /**
   * Delete user account
   * @param {string} userId - User ID
   * @param {string} password - User password for verification
   * @returns {Promise<void>}
   * @throws {ApiError} If password is incorrect or user not found
   */
  async deleteAccount(userId, password) {
    if (!password) {
      throw new ApiError(
        "Password is required to delete account",
        HTTP_STATUS.BAD_REQUEST
      );
    }

    if (!isValidObjectId(userId)) {
      throw new ApiError("Invalid user ID format", HTTP_STATUS.BAD_REQUEST);
    }

    const user = await User.findById(userId);

    if (!user) {
      throw new ApiError(ERROR_MESSAGES.USER_NOT_FOUND, HTTP_STATUS.NOT_FOUND);
    }

    // Verify password
    const isPasswordValid = await user.comparePassword(password);
    if (!isPasswordValid) {
      throw new ApiError("Incorrect password", HTTP_STATUS.UNAUTHORIZED);
    }

    // Delete user's avatar if exists
    if (user.avatarUrl) {
      const avatarPath = path.join(__dirname, "..", user.avatarUrl);
      if (fs.existsSync(avatarPath)) {
        try {
          fs.unlinkSync(avatarPath);
        } catch (error) {
          console.error("Error deleting avatar file:", error);
        }
      }
    }

    // Remove user from all event memberships
    await EventMember.deleteMany({ userId });

    // Delete user
    await User.findByIdAndDelete(userId);
  }

  /**
   * Verify user can perform action on their own account
   * @param {string} requestUserId - User ID from request
   * @param {string} targetUserId - Target user ID
   * @throws {ApiError} If unauthorized
   */
  verifyOwnership(requestUserId, targetUserId) {
    if (requestUserId.toString() !== targetUserId) {
      throw new ApiError(
        "Unauthorized to perform this action",
        HTTP_STATUS.FORBIDDEN
      );
    }
  }
}

module.exports = new UserService();
