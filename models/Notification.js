/**
 * Notification Model
 * Stores in-app notifications for users
 */

const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema(
  {
    // Recipient user
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },

    // Notification type
    type: {
      type: String,
      required: true,
      enum: [
        // Bill notifications
        'bill_created',
        'bill_updated',
        'bill_deleted',
        'bill_split_changed',
        
        // Payment notifications
        'payment_marked_paid',
        'payment_request',
        'payment_received',
        
        // Event notifications
        'event_created',
        'event_invitation',
        'member_added',
        'member_removed',
        'event_settled',
        
        // Reminder notifications
        'payment_reminder',
        'weekly_summary',
      ],
      index: true,
    },

    // Notification content
    title: {
      type: String,
      required: true,
      maxlength: 100,
    },

    body: {
      type: String,
      required: true,
      maxlength: 500,
    },

    // Custom data for navigation/actions
    data: {
      billId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Bill',
      },
      eventId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Event',
      },
      actionUserId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
      actionUserName: String,
      amount: Number,
      currency: String,
    },

    // Status flags
    read: {
      type: Boolean,
      default: false,
      index: true,
    },

    sent: {
      type: Boolean,
      default: false,
    },

    // Timestamps
    readAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true, // Adds createdAt and updatedAt
  }
);

// Indexes for common queries
notificationSchema.index({ userId: 1, read: 1 });
notificationSchema.index({ userId: 1, createdAt: -1 });
notificationSchema.index({ userId: 1, type: 1 });

// Methods

/**
 * Mark notification as read
 */
notificationSchema.methods.markAsRead = async function() {
  if (!this.read) {
    this.read = true;
    this.readAt = new Date();
    await this.save();
  }
  return this;
};

/**
 * Mark notification as sent
 */
notificationSchema.methods.markAsSent = async function() {
  if (!this.sent) {
    this.sent = true;
    await this.save();
  }
  return this;
};

// Static methods

/**
 * Get unread count for user
 */
notificationSchema.statics.getUnreadCount = async function(userId) {
  return this.countDocuments({ userId, read: false });
};

/**
 * Mark all as read for user
 */
notificationSchema.statics.markAllAsReadForUser = async function(userId) {
  return this.updateMany(
    { userId, read: false },
    { read: true, readAt: new Date() }
  );
};

/**
 * Get recent notifications for user
 */
notificationSchema.statics.getRecentForUser = async function(userId, limit = 20, skip = 0) {
  return this.find({ userId })
    .sort({ createdAt: -1 })
    .limit(limit)
    .skip(skip)
    .lean();
};

/**
 * Delete old notifications (older than 30 days)
 */
notificationSchema.statics.deleteOldNotifications = async function(days = 30) {
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - days);
  
  return this.deleteMany({
    createdAt: { $lt: cutoffDate },
    read: true,
  });
};

const Notification = mongoose.model('Notification', notificationSchema);

module.exports = Notification;
