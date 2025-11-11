/**
 * DeviceToken Model
 * Stores Expo push notification tokens for devices
 */

const mongoose = require('mongoose');

const deviceTokenSchema = new mongoose.Schema(
  {
    // User who owns this device
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },

    // Expo push token
    token: {
      type: String,
      required: true,
      unique: true,
      // Note: unique:true already creates an index, no need for index:true
    },

    // Platform
    platform: {
      type: String,
      required: true,
      enum: ['ios', 'android', 'web'],
    },

    // Device info
    deviceName: {
      type: String,
      maxlength: 100,
    },

    deviceModel: {
      type: String,
      maxlength: 100,
    },

    // Status
    active: {
      type: Boolean,
      default: true,
      index: true,
    },

    // Usage tracking
    lastUsed: {
      type: Date,
      default: Date.now,
    },

    // Error tracking
    errorCount: {
      type: Number,
      default: 0,
    },

    lastError: {
      type: String,
    },

    lastErrorAt: {
      type: Date,
    },
  },
  {
    timestamps: true, // Adds createdAt and updatedAt
  }
);

// Indexes
deviceTokenSchema.index({ userId: 1, active: 1 });
deviceTokenSchema.index({ token: 1 }, { unique: true });

// Methods

/**
 * Update last used timestamp
 */
deviceTokenSchema.methods.updateLastUsed = async function() {
  this.lastUsed = new Date();
  await this.save();
  return this;
};

/**
 * Mark device as inactive
 */
deviceTokenSchema.methods.deactivate = async function(error = null) {
  this.active = false;
  if (error) {
    this.errorCount += 1;
    this.lastError = error;
    this.lastErrorAt = new Date();
  }
  await this.save();
  return this;
};

/**
 * Mark device as active
 */
deviceTokenSchema.methods.activate = async function() {
  this.active = true;
  this.errorCount = 0;
  this.lastError = null;
  this.lastErrorAt = null;
  await this.save();
  return this;
};

// Static methods

/**
 * Get active tokens for user
 */
deviceTokenSchema.statics.getActiveTokensForUser = async function(userId) {
  return this.find({ userId, active: true })
    .select('token platform')
    .lean();
};

/**
 * Register or update device token
 */
deviceTokenSchema.statics.registerToken = async function(userId, token, deviceInfo = {}) {
  const existing = await this.findOne({ token });

  if (existing) {
    // Update existing token
    existing.userId = userId;
    existing.active = true;
    existing.lastUsed = new Date();
    existing.errorCount = 0;
    existing.lastError = null;
    
    if (deviceInfo.platform) existing.platform = deviceInfo.platform;
    if (deviceInfo.deviceName) existing.deviceName = deviceInfo.deviceName;
    if (deviceInfo.deviceModel) existing.deviceModel = deviceInfo.deviceModel;
    
    await existing.save();
    return existing;
  }

  // Create new token
  return this.create({
    userId,
    token,
    platform: deviceInfo.platform || 'unknown',
    deviceName: deviceInfo.deviceName,
    deviceModel: deviceInfo.deviceModel,
  });
};

/**
 * Unregister device token
 */
deviceTokenSchema.statics.unregisterToken = async function(token) {
  return this.findOneAndUpdate(
    { token },
    { active: false },
    { new: true }
  );
};

/**
 * Clean up inactive tokens (older than 90 days)
 */
deviceTokenSchema.statics.cleanupInactiveTokens = async function(days = 90) {
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - days);
  
  return this.deleteMany({
    active: false,
    lastUsed: { $lt: cutoffDate },
  });
};

/**
 * Clean up tokens with too many errors
 */
deviceTokenSchema.statics.cleanupErrorTokens = async function(maxErrors = 10) {
  return this.updateMany(
    { errorCount: { $gte: maxErrors } },
    { active: false }
  );
};

const DeviceToken = mongoose.model('DeviceToken', deviceTokenSchema);

module.exports = DeviceToken;
