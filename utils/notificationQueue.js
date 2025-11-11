/**
 * Notification Queue Utility
 * Handles failed notification retry logic
 */

const logger = require('./logger');

// In-memory queue for failed notifications (in production, use Redis or database)
const failedNotifications = [];
const MAX_RETRIES = 3;
const RETRY_DELAY = 60000; // 1 minute

/**
 * Add failed notification to retry queue
 * @param {Object} notificationData - Notification data
 * @param {Error} error - Original error
 */
function addToRetryQueue(notificationData, error) {
  const queueItem = {
    id: Date.now() + Math.random(),
    data: notificationData,
    error: error.message,
    attempts: 0,
    maxRetries: MAX_RETRIES,
    nextRetry: Date.now() + RETRY_DELAY,
    createdAt: new Date(),
  };

  failedNotifications.push(queueItem);
  logger.warn('Notification added to retry queue', {
    id: queueItem.id,
    type: notificationData.type,
    nextRetry: new Date(queueItem.nextRetry),
  });

  return queueItem.id;
}

/**
 * Get items ready for retry
 * @returns {Array} Items ready to retry
 */
function getReadyForRetry() {
  const now = Date.now();
  return failedNotifications.filter(
    (item) => item.nextRetry <= now && item.attempts < item.maxRetries
  );
}

/**
 * Mark notification retry as successful
 * @param {number|string} id - Queue item ID
 */
function markAsSuccessful(id) {
  const index = failedNotifications.findIndex((item) => item.id === id);
  if (index !== -1) {
    const item = failedNotifications[index];
    logger.info('Notification retry successful', {
      id: item.id,
      type: item.data.type,
      attempts: item.attempts + 1,
    });
    failedNotifications.splice(index, 1);
  }
}

/**
 * Mark notification retry as failed
 * @param {number|string} id - Queue item ID
 * @param {Error} error - Retry error
 */
function markAsFailed(id, error) {
  const item = failedNotifications.find((item) => item.id === id);
  if (item) {
    item.attempts++;
    item.error = error.message;

    if (item.attempts >= item.maxRetries) {
      logger.error('Notification retry failed permanently', {
        id: item.id,
        type: item.data.type,
        attempts: item.attempts,
        error: error.message,
      });
      // Remove from queue after max retries
      const index = failedNotifications.indexOf(item);
      failedNotifications.splice(index, 1);
    } else {
      // Schedule next retry with exponential backoff
      item.nextRetry = Date.now() + RETRY_DELAY * Math.pow(2, item.attempts);
      logger.warn('Notification retry failed, will retry', {
        id: item.id,
        attempts: item.attempts,
        nextRetry: new Date(item.nextRetry),
      });
    }
  }
}

/**
 * Process retry queue
 * Should be called periodically (e.g., every minute)
 * @param {Function} retryFunction - Function to call for retry
 * @returns {Promise<Object>} Retry results
 */
async function processRetryQueue(retryFunction) {
  const readyItems = getReadyForRetry();

  if (readyItems.length === 0) {
    return { processed: 0, successful: 0, failed: 0 };
  }

  logger.info(`Processing ${readyItems.length} failed notifications`);

  let successful = 0;
  let failed = 0;

  for (const item of readyItems) {
    try {
      await retryFunction(item.data);
      markAsSuccessful(item.id);
      successful++;
    } catch (error) {
      markAsFailed(item.id, error);
      failed++;
    }
  }

  logger.info('Retry queue processed', {
    processed: readyItems.length,
    successful,
    failed,
  });

  return {
    processed: readyItems.length,
    successful,
    failed,
  };
}

/**
 * Get queue stats
 * @returns {Object} Queue statistics
 */
function getQueueStats() {
  return {
    totalInQueue: failedNotifications.length,
    readyForRetry: getReadyForRetry().length,
    maxRetries: MAX_RETRIES,
    retryDelay: RETRY_DELAY,
  };
}

/**
 * Clear all items from queue (for testing)
 */
function clearQueue() {
  failedNotifications.length = 0;
  logger.info('Notification retry queue cleared');
}

module.exports = {
  addToRetryQueue,
  getReadyForRetry,
  markAsSuccessful,
  markAsFailed,
  processRetryQueue,
  getQueueStats,
  clearQueue,
};
