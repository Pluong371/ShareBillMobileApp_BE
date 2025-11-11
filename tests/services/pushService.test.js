/**
 * Push Service Unit Tests
 */

const {
  sendPushToDevice,
  sendPushToUser,
  sendBatchPush,
} = require('../../services/pushService');

// Mock Expo SDK
jest.mock('expo-server-sdk', () => {
  const mockExpoInstance = {
    isExpoPushToken: jest.fn((token) => {
      // Valid token format check
      return typeof token === 'string' && token.startsWith('ExponentPushToken[');
    }),
    chunkPushNotifications: jest.fn((notifications) => [notifications]),
    sendPushNotificationsAsync: jest.fn().mockResolvedValue([
      { status: 'ok', id: 'notif-id-1' },
    ]),
    getPushNotificationReceiptsAsync: jest.fn().mockResolvedValue({}),
  };

  return {
    Expo: jest.fn().mockImplementation(() => mockExpoInstance),
  };
});

// Mock DeviceToken model
jest.mock('../../models/DeviceToken');

const DeviceToken = require('../../models/DeviceToken');

describe('PushService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('sendPushToDevice', () => {
    test('should send push notification to valid token', async () => {
      const result = await sendPushToDevice('ExponentPushToken[valid-token]', {
        title: 'Test',
        body: 'Test message',
      });

      expect(result.success).toBe(true);
      expect(result.sent).toBe(1);
    });

    test('should handle invalid push token', async () => {
      const Expo = require('expo-server-sdk').Expo;
      const mockExpo = new Expo();
      mockExpo.isExpoPushToken = jest.fn().mockReturnValue(false);

      const result = await sendPushToDevice('invalid-token', {
        title: 'Test',
        body: 'Test',
      });

      expect(result.success).toBe(false);
    });

    test('should include notification data', async () => {
      const notification = {
        title: 'Bill Created',
        body: 'New bill added',
        data: { billId: 'bill123', eventId: 'event456' },
      };

      const result = await sendPushToDevice(
        'ExponentPushToken[valid]',
        notification
      );

      expect(result.success).toBe(true);
    });
  });

  describe('sendPushToUser', () => {
    test('should send push to all user devices', async () => {
      // Mock DeviceToken.find to return array of tokens
      DeviceToken.find = jest.fn().mockReturnValue({
        select: jest.fn().mockReturnValue({
          lean: jest.fn().mockResolvedValue([
            { token: 'ExponentPushToken[token1]' },
            { token: 'ExponentPushToken[token2]' },
          ]),
        }),
      });

      const result = await sendPushToUser('user123', {
        title: 'Reminder',
        body: 'Pay your bill',
      });

      expect(result.success).toBe(true);
      expect(result.sent).toBeGreaterThan(0);
    });

    test('should handle user with no devices', async () => {
      // Mock DeviceToken.find to return empty array
      DeviceToken.find = jest.fn().mockReturnValue({
        select: jest.fn().mockReturnValue({
          lean: jest.fn().mockResolvedValue([]),
        }),
      });

      const result = await sendPushToUser('user-no-devices', {
        title: 'Test',
        body: 'Test',
      });

      expect(result.success).toBe(false);
      expect(result.sent).toBe(0);
    });

    test('should skip inactive devices', async () => {
      // Mock DeviceToken.find with proper chain
      DeviceToken.find = jest.fn().mockReturnValue({
        select: jest.fn().mockReturnValue({
          lean: jest.fn().mockResolvedValue([
            { token: 'ExponentPushToken[active]' },
          ]),
        }),
      });

      await sendPushToUser('user123', { title: 'Test', body: 'Test' });

      // Verify find was called with correct filter
      expect(DeviceToken.find).toHaveBeenCalledWith({
        userId: 'user123',
        active: true,
      });
    });
  });

  describe('sendBatchPush', () => {
    test('should send batch notifications', async () => {
      const notifications = [
        {
          token: 'ExponentPushToken[token1]',
          notification: { title: 'Test 1', body: 'Body 1' },
        },
        {
          token: 'ExponentPushToken[token2]',
          notification: { title: 'Test 2', body: 'Body 2' },
        },
      ];

      const result = await sendBatchPush(notifications);

      expect(result.success).toBe(true);
      expect(result.sent).toBeGreaterThan(0);
    });

    test('should handle empty batch', async () => {
      const result = await sendBatchPush([]);

      expect(result.success).toBe(false);
      expect(result.sent).toBe(0);
    });

    test('should chunk large batches', async () => {
      const notifications = Array.from({ length: 150 }, (_, i) => ({
        token: `ExponentPushToken[token${i}]`,
        notification: { title: `Test ${i}`, body: `Body ${i}` },
      }));

      const result = await sendBatchPush(notifications);

      expect(result.success).toBe(true);
    });
  });
});
