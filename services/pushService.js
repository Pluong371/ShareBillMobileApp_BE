/**
 * Push Notification Service
 * Handles sending push notifications via Expo
 */

const { Expo } = require('expo-server-sdk');
const DeviceToken = require('../models/DeviceToken');

// Create a new Expo SDK client
const expo = new Expo();

/**
 * Check if token is valid Expo push token
 * Handles both static and instance methods
 * @param {string} token - Token to validate
 * @returns {boolean} True if valid
 */
function isValidExpoPushToken(token) {
  // Try static method first (for newer Expo SDK versions)
  if (typeof Expo.isExpoPushToken === 'function') {
    return Expo.isExpoPushToken(token);
  }
  // Fallback to instance method (for older versions or mocks)
  if (typeof expo.isExpoPushToken === 'function') {
    return expo.isExpoPushToken(token);
  }
  // Last resort: check token format manually
  return typeof token === 'string' && token.startsWith('ExponentPushToken[');
}

/**
 * Send push notification to a single device
 * @param {String} token - Expo push token
 * @param {Object} notification - Notification data
 * @param {String} notification.title - Notification title
 * @param {String} notification.body - Notification body
 * @param {Object} notification.data - Custom data
 */
async function sendPushToDevice(token, notification) {
  // Check if token is valid Expo push token
  if (!isValidExpoPushToken(token)) {
    console.error(`❌ Invalid Expo push token: ${token}`);
    return { success: false, error: 'Invalid token' };
  }

  try {
    const message = {
      to: token,
      sound: 'default',
      title: notification.title,
      body: notification.body,
      data: notification.data || {},
      priority: 'high',
      channelId: 'default',
    };

    // Send the message
    const ticketChunk = await expo.sendPushNotificationsAsync([message]);
    const ticket = ticketChunk[0];

    // Check ticket status
    if (ticket.status === 'error') {
      console.error(`❌ Push notification error:`, ticket);
      return {
        success: false,
        error: ticket.message,
        details: ticket.details,
      };
    }

    console.log(`✅ Push notification sent to ${token}:`, ticket);
    return {
      success: true,
      ticket,
    };
  } catch (error) {
    console.error('❌ Push notification send error:', error);
    return {
      success: false,
      error: error.message,
    };
  }
}

/**
 * Send push notification to user (all their devices)
 * @param {String} userId - User ID
 * @param {Object} notification - Notification data
 */
async function sendPushToUser(userId, notification) {
  try {
    // Get all active device tokens for user
    const deviceTokens = await DeviceToken.getActiveTokensForUser(userId);

    if (deviceTokens.length === 0) {
      console.log(`⚠️ No active device tokens for user ${userId}`);
      return { success: true, sent: 0 };
    }

    // Send to all devices
    const results = await Promise.allSettled(
      deviceTokens.map(device => 
        sendPushToDevice(device.token, notification)
      )
    );

    // Count successful sends
    const successCount = results.filter(
      r => r.status === 'fulfilled' && r.value.success
    ).length;

    // Handle errors (deactivate tokens with errors)
    results.forEach((result, index) => {
      if (result.status === 'rejected' || !result.value.success) {
        const token = deviceTokens[index].token;
        const error = result.status === 'rejected' 
          ? result.reason.message 
          : result.value.error;
        
        console.error(`❌ Failed to send to token ${token}:`, error);
        
        // Deactivate token if it's invalid
        if (error.includes('DeviceNotRegistered') || error.includes('InvalidCredentials')) {
          DeviceToken.findOne({ token })
            .then(dt => dt && dt.deactivate(error))
            .catch(err => console.error('Error deactivating token:', err));
        }
      }
    });

    console.log(`✉️ Sent push notification to ${successCount}/${deviceTokens.length} devices for user ${userId}`);
    
    return {
      success: true,
      sent: successCount,
      total: deviceTokens.length,
    };
  } catch (error) {
    console.error('❌ Send push to user error:', error);
    return {
      success: false,
      error: error.message,
    };
  }
}

/**
 * Send push notifications to multiple users
 * @param {Array<String>} userIds - Array of user IDs
 * @param {Object} notification - Notification data
 */
async function sendPushToMultipleUsers(userIds, notification) {
  try {
    const results = await Promise.allSettled(
      userIds.map(userId => sendPushToUser(userId, notification))
    );

    const successCount = results.filter(
      r => r.status === 'fulfilled' && r.value.success
    ).length;

    console.log(`✉️ Sent push notification to ${successCount}/${userIds.length} users`);

    return {
      success: true,
      sent: successCount,
      total: userIds.length,
    };
  } catch (error) {
    console.error('❌ Send push to multiple users error:', error);
    return {
      success: false,
      error: error.message,
    };
  }
}

/**
 * Send batch push notifications (optimized for large batches)
 * @param {Array<Object>} messages - Array of { token, title, body, data }
 */
async function sendBatchPush(messages) {
  try {
    // Filter valid tokens
    const validMessages = messages
      .filter(msg => Expo.isExpoPushToken(msg.token))
      .map(msg => ({
        to: msg.token,
        sound: 'default',
        title: msg.title,
        body: msg.body,
        data: msg.data || {},
        priority: 'high',
        channelId: 'default',
      }));

    if (validMessages.length === 0) {
      console.log('⚠️ No valid tokens to send to');
      return { success: true, sent: 0 };
    }

    // Split into chunks of 100 (Expo limit)
    const chunks = expo.chunkPushNotifications(validMessages);
    
    // Send all chunks
    const tickets = [];
    for (const chunk of chunks) {
      try {
        const ticketChunk = await expo.sendPushNotificationsAsync(chunk);
        tickets.push(...ticketChunk);
      } catch (error) {
        console.error('❌ Error sending chunk:', error);
      }
    }

    // Count successful sends
    const successCount = tickets.filter(t => t.status === 'ok').length;

    console.log(`✉️ Batch sent ${successCount}/${validMessages.length} push notifications`);

    return {
      success: true,
      sent: successCount,
      total: validMessages.length,
      tickets,
    };
  } catch (error) {
    console.error('❌ Batch push error:', error);
    return {
      success: false,
      error: error.message,
    };
  }
}

/**
 * Check push notification receipts
 * @param {Array<String>} receiptIds - Array of receipt IDs from tickets
 */
async function checkPushReceipts(receiptIds) {
  try {
    const receiptIdChunks = expo.chunkPushNotificationReceiptIds(receiptIds);
    
    const results = [];
    for (const chunk of receiptIdChunks) {
      try {
        const receipts = await expo.getPushNotificationReceiptsAsync(chunk);
        results.push(receipts);
      } catch (error) {
        console.error('❌ Error checking receipts:', error);
      }
    }

    return {
      success: true,
      receipts: results,
    };
  } catch (error) {
    console.error('❌ Check receipts error:', error);
    return {
      success: false,
      error: error.message,
    };
  }
}

module.exports = {
  sendPushToDevice,
  sendPushToUser,
  sendPushToMultipleUsers,
  sendBatchPush,
  checkPushReceipts,
};
