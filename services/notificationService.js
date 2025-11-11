/**
 * Notification Service
 * Business logic for creating and managing notifications
 */

const Notification = require('../models/Notification');
const { sendPushToUser } = require('./pushService');

/**
 * Create notification and optionally send push
 * @param {Object} notificationData - Notification data
 * @param {Boolean} sendPush - Whether to send push notification
 */
async function createNotification(notificationData, sendPush = true) {
  try {
    // Create notification in database
    const notification = await Notification.create(notificationData);

    console.log(`📝 Notification created: ${notification.type} for user ${notification.userId}`);

    // Send push notification if enabled
    if (sendPush) {
      const pushResult = await sendPushToUser(notification.userId, {
        title: notification.title,
        body: notification.body,
        data: {
          notificationId: notification._id.toString(),
          ...notification.data,
        },
      });

      if (pushResult.success) {
        await notification.markAsSent();
      }
    }

    return notification;
  } catch (error) {
    console.error('❌ Create notification error:', error);
    throw error;
  }
}

/**
 * Create notifications for multiple users
 */
async function createNotificationsForUsers(userIds, notificationTemplate, sendPush = true) {
  try {
    const notifications = userIds.map(userId => ({
      ...notificationTemplate,
      userId,
    }));

    const created = await Notification.insertMany(notifications);
    
    console.log(`📝 Created ${created.length} notifications`);

    // Send push notifications
    if (sendPush) {
      const pushPromises = userIds.map(userId =>
        sendPushToUser(userId, {
          title: notificationTemplate.title,
          body: notificationTemplate.body,
          data: notificationTemplate.data,
        })
      );

      await Promise.allSettled(pushPromises);
    }

    return created;
  } catch (error) {
    console.error('❌ Create notifications error:', error);
    throw error;
  }
}

// ============================================
// BILL NOTIFICATIONS
// ============================================

/**
 * Notify when new bill is created
 */
async function notifyBillCreated(bill, event, creator, participantUserIds) {
  const title = 'New Bill Created';
  const body = `${creator.displayName} added "${bill.title}" (${bill.totalAmount} đ) to ${event.name}`;

  // Notify all participants except creator
  const recipientIds = participantUserIds.filter(
    id => id.toString() !== creator._id.toString()
  );

  return createNotificationsForUsers(recipientIds, {
    type: 'bill_created',
    title,
    body,
    data: {
      billId: bill._id,
      eventId: event._id,
      actionUserId: creator._id,
      actionUserName: creator.displayName,
      amount: bill.totalAmount,
      currency: bill.currency,
    },
  });
}

/**
 * Notify when bill is updated
 */
async function notifyBillUpdated(bill, event, updater, participantUserIds) {
  const title = 'Bill Updated';
  const body = `${updater.displayName} updated the bill "${bill.title}" in ${event.name}`;

  const recipientIds = participantUserIds.filter(
    id => id.toString() !== updater._id.toString()
  );

  return createNotificationsForUsers(recipientIds, {
    type: 'bill_updated',
    title,
    body,
    data: {
      billId: bill._id,
      eventId: event._id,
      actionUserId: updater._id,
      actionUserName: updater.displayName,
    },
  });
}

/**
 * Notify when bill is deleted
 */
async function notifyBillDeleted(billTitle, event, deleter, participantUserIds) {
  const title = 'Bill Deleted';
  const body = `${deleter.displayName} deleted the bill "${billTitle}" from ${event.name}`;

  const recipientIds = participantUserIds.filter(
    id => id.toString() !== deleter._id.toString()
  );

  return createNotificationsForUsers(recipientIds, {
    type: 'bill_deleted',
    title,
    body,
    data: {
      eventId: event._id,
      actionUserId: deleter._id,
      actionUserName: deleter.displayName,
    },
  });
}

// ============================================
// PAYMENT NOTIFICATIONS
// ============================================

/**
 * Notify when payment is marked as paid
 */
async function notifyPaymentPaid(bill, event, payer, payerName, amount, recipientId) {
  const title = 'Payment Received';
  const body = `${payerName} marked payment as paid for "${bill.title}" (${amount} đ)`;

  return createNotification({
    userId: recipientId,
    type: 'payment_marked_paid',
    title,
    body,
    data: {
      billId: bill._id,
      eventId: event._id,
      actionUserId: payer,
      actionUserName: payerName,
      amount,
      currency: bill.currency,
    },
  });
}

/**
 * Notify payment request
 */
async function notifyPaymentRequest(bill, event, requesterId, requesterName, amount, recipientId) {
  const title = 'Payment Request';
  const body = `You owe ${amount} đ to ${requesterName} for "${bill.title}"`;

  return createNotification({
    userId: recipientId,
    type: 'payment_request',
    title,
    body,
    data: {
      billId: bill._id,
      eventId: event._id,
      actionUserId: requesterId,
      actionUserName: requesterName,
      amount,
      currency: bill.currency,
    },
  });
}

// ============================================
// EVENT NOTIFICATIONS
// ============================================

/**
 * Notify when user is invited to event
 */
async function notifyEventInvitation(event, inviter, invitedUserId) {
  const title = 'Event Invitation';
  const body = `${inviter.displayName} invited you to "${event.name}"`;

  return createNotification({
    userId: invitedUserId,
    type: 'event_invitation',
    title,
    body,
    data: {
      eventId: event._id,
      actionUserId: inviter._id,
      actionUserName: inviter.displayName,
    },
  });
}

/**
 * Notify when member is added to event
 */
async function notifyMemberAdded(event, adder, newMember, existingMemberIds) {
  const title = 'Member Added';
  const body = `${adder.displayName} added ${newMember.displayName} to "${event.name}"`;

  const recipientIds = existingMemberIds.filter(
    id => id.toString() !== adder._id.toString() && id.toString() !== newMember._id.toString()
  );

  return createNotificationsForUsers(recipientIds, {
    type: 'member_added',
    title,
    body,
    data: {
      eventId: event._id,
      actionUserId: adder._id,
      actionUserName: adder.displayName,
    },
  });
}

/**
 * Notify when event is settled
 */
async function notifyEventSettled(event, memberUserIds) {
  const title = 'Event Settled';
  const body = `All bills in "${event.name}" are settled! 🎉`;

  return createNotificationsForUsers(memberUserIds, {
    type: 'event_settled',
    title,
    body,
    data: {
      eventId: event._id,
    },
  });
}

// ============================================
// REMINDER NOTIFICATIONS
// ============================================

/**
 * Send payment reminder
 */
async function sendPaymentReminder(userId, unpaidBills, totalAmount) {
  const title = 'Payment Reminder';
  const body = unpaidBills.length === 1
    ? `You have 1 unpaid bill: ${totalAmount} đ`
    : `You have ${unpaidBills.length} unpaid bills totaling ${totalAmount} đ`;

  return createNotification({
    userId,
    type: 'payment_reminder',
    title,
    body,
    data: {
      unpaidCount: unpaidBills.length,
      amount: totalAmount,
    },
  });
}

/**
 * Send weekly summary
 */
async function sendWeeklySummary(userId, summary) {
  const title = 'Weekly Summary';
  const body = `This week: ${summary.billsCreated} bills, ${summary.paymentsMade} payments`;

  return createNotification({
    userId,
    type: 'weekly_summary',
    title,
    body,
    data: {
      summary,
    },
  });
}

// ============================================
// HELPER FUNCTIONS
// ============================================

/**
 * Get notifications for user
 */
async function getNotificationsForUser(userId, options = {}) {
  const { 
    page = 1, 
    limit = 20, 
    unreadOnly = false,
    type = null,
  } = options;

  const query = { userId };
  
  if (unreadOnly) {
    query.read = false;
  }
  
  if (type) {
    query.type = type;
  }

  const skip = (page - 1) * limit;

  const [notifications, totalCount] = await Promise.all([
    Notification.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Notification.countDocuments(query),
  ]);

  return {
    notifications,
    pagination: {
      page,
      limit,
      totalCount,
      totalPages: Math.ceil(totalCount / limit),
      hasNextPage: page < Math.ceil(totalCount / limit),
      hasPrevPage: page > 1,
    },
  };
}

/**
 * Get unread count for user
 */
async function getUnreadCount(userId) {
  return Notification.getUnreadCount(userId);
}

/**
 * Mark notification as read
 */
async function markAsRead(notificationId, userId) {
  const notification = await Notification.findOne({
    _id: notificationId,
    userId,
  });

  if (!notification) {
    const { ApiError } = require('../utils/errorHandler');
    const { HTTP_STATUS } = require('../utils/constants');
    throw new ApiError('Notification not found', HTTP_STATUS.NOT_FOUND);
  }

  return notification.markAsRead();
}

/**
 * Mark all as read for user
 */
async function markAllAsRead(userId) {
  return Notification.markAllAsReadForUser(userId);
}

/**
 * Delete notification
 */
async function deleteNotification(notificationId, userId) {
  return Notification.findOneAndDelete({
    _id: notificationId,
    userId,
  });
}

module.exports = {
  // Core functions
  createNotification,
  createNotificationsForUsers,
  
  // Bill notifications
  notifyBillCreated,
  notifyBillUpdated,
  notifyBillDeleted,
  
  // Payment notifications
  notifyPaymentPaid,
  notifyPaymentRequest,
  
  // Event notifications
  notifyEventInvitation,
  notifyMemberAdded,
  notifyEventSettled,
  
  // Reminder notifications
  sendPaymentReminder,
  sendWeeklySummary,
  
  // Helper functions
  getNotificationsForUser,
  getUnreadCount,
  markAsRead,
  markAllAsRead,
  deleteNotification,
};
