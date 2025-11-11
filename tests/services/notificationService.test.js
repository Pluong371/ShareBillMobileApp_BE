/**
 * Notification Service Unit Tests
 */

const {
  notifyBillCreated,
  notifyBillUpdated,
  notifyBillDeleted,
  notifyPaymentPaid,
  notifyEventInvitation,
  createNotification,
} = require('../../services/notificationService');

// Mock models and services
jest.mock('../../models/Notification');
jest.mock('../../services/pushService');

const Notification = require('../../models/Notification');
const { sendPushToUser } = require('../../services/pushService');

describe('NotificationService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('createNotification', () => {
    test('should create notification successfully', async () => {
      const mockNotification = {
        _id: 'notif1',
        userId: 'user1',
        type: 'bill_created',
        title: 'Test',
        body: 'Test body',
        markAsSent: jest.fn().mockResolvedValue(true),
      };

      Notification.create = jest.fn().mockResolvedValue(mockNotification);
      sendPushToUser.mockResolvedValue({ success: true, sent: 1 });

      const result = await createNotification({
        userId: 'user1',
        type: 'bill_created',
        title: 'Test',
        body: 'Test body',
      });

      expect(Notification.create).toHaveBeenCalled();
      expect(result).toBeDefined();
    });

    test('should send push notification when sendPush is true', async () => {
      const mockNotification = {
        _id: 'notif1',
        markAsSent: jest.fn(),
      };

      Notification.create = jest.fn().mockResolvedValue(mockNotification);
      sendPushToUser.mockResolvedValue({ success: true });

      await createNotification(
        {
          userId: 'user1',
          type: 'test',
          title: 'Test',
          body: 'Body',
        },
        true
      );

      expect(sendPushToUser).toHaveBeenCalledWith('user1', expect.any(Object));
    });

    test('should not send push notification when sendPush is false', async () => {
      const mockNotification = { _id: 'notif1' };
      Notification.create = jest.fn().mockResolvedValue(mockNotification);

      await createNotification(
        {
          userId: 'user1',
          type: 'test',
          title: 'Test',
          body: 'Body',
        },
        false
      );

      expect(sendPushToUser).not.toHaveBeenCalled();
    });
  });

  describe('notifyBillCreated', () => {
    test('should create notifications for all participants except creator', async () => {
      const mockBill = {
        _id: 'bill1',
        title: 'Dinner',
        totalAmount: 500,
        participants: [
          { userId: 'user1' },
          { userId: 'user2' },
          { userId: 'user3' },
        ],
      };

      const mockEvent = { _id: 'event1', name: 'Trip' };
      const mockCreator = { _id: 'user1', displayName: 'Alice' };

      Notification.insertMany = jest.fn().mockResolvedValue([]);
      sendPushToUser.mockResolvedValue({ success: true });

      await notifyBillCreated(mockBill, mockEvent, mockCreator, ['user1', 'user2', 'user3']);

      expect(Notification.insertMany).toHaveBeenCalled();
    });
  });

  describe('notifyBillUpdated', () => {
    test('should notify participants when bill is updated', async () => {
      const mockBill = { _id: 'bill1', title: 'Updated Bill', eventId: 'event1' };
      const mockEvent = { _id: 'event1', name: 'Event' };
      const mockUpdater = { _id: 'user1', displayName: 'Bob' };

      Notification.insertMany = jest.fn().mockResolvedValue([]);

      await notifyBillUpdated(mockBill, mockEvent, mockUpdater, ['user2', 'user3']);

      expect(Notification.insertMany).toHaveBeenCalled();
    });
  });

  describe('notifyBillDeleted', () => {
    test('should notify when bill is deleted', async () => {
      const mockEvent = { _id: 'event1', name: 'Event' };
      const mockDeleter = { _id: 'user1', displayName: 'Carol' };

      Notification.insertMany = jest.fn().mockResolvedValue([]);

      await notifyBillDeleted('Deleted Bill', mockEvent, mockDeleter, ['user2', 'user3']);

      expect(Notification.insertMany).toHaveBeenCalled();
    });
  });

  describe('notifyPaymentPaid', () => {
    test('should notify recipient when payment is marked paid', async () => {
      const mockBill = { _id: 'bill1', title: 'Hotel', currency: 'VND' };
      const mockEvent = { _id: 'event1', name: 'Trip' };

      Notification.create = jest.fn().mockResolvedValue({
        _id: 'notif1',
        markAsSent: jest.fn(),
      });
      sendPushToUser.mockResolvedValue({ success: true });

      await notifyPaymentPaid(
        mockBill,
        mockEvent,
        'user1',
        'Dave',
        100000,
        'user2'
      );

      expect(Notification.create).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 'user2',
          type: 'payment_marked_paid',
        })
      );
    });
  });

  describe('notifyEventInvitation', () => {
    test('should notify user when invited to event', async () => {
      const mockEvent = { _id: 'event1', name: 'Beach Trip' };
      const mockInviter = { _id: 'user1', displayName: 'Eve' };

      Notification.create = jest.fn().mockResolvedValue({
        _id: 'notif1',
        markAsSent: jest.fn(),
      });
      sendPushToUser.mockResolvedValue({ success: true });

      await notifyEventInvitation(mockEvent, mockInviter, 'user2');

      expect(Notification.create).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 'user2',
          type: 'event_invitation',
        })
      );
    });
  });
});
