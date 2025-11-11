/**
 * Email Service Unit Tests
 * Comprehensive test coverage for email functionality
 */

// Set test environment before requiring services
process.env.NODE_ENV = 'test';

// Mock nodemailer first before any imports
const mockSendMail = jest.fn().mockResolvedValue({ messageId: 'test-message-id' });

jest.mock('nodemailer', () => {
  const mSendMail = jest.fn().mockResolvedValue({ messageId: 'test-message-id' });
  return {
    createTransport: jest.fn().mockReturnValue({
      sendMail: mSendMail,
    }),
    getTestMessageUrl: jest.fn().mockReturnValue('https://ethereal.email/message/test'),
    createTestAccount: jest.fn().mockResolvedValue({
      user: 'test@ethereal.email',
      pass: 'testpass',
    }),
  };
});

const nodemailer = require('nodemailer');
const {
  sendEmail,
  sendPasswordResetEmail,
  sendWelcomeEmail,
  sendPaymentReminderEmail,
  sendWeeklySummaryEmail,
} = require('../../services/emailService');

describe('EmailService', () => {
  let mockTransporter;

  beforeEach(() => {
    mockTransporter = nodemailer.createTransport();
    mockTransporter.sendMail.mockClear();
  });

  describe('sendEmail', () => {
    test('should send email successfully', async () => {
      const emailOptions = {
        to: 'test@example.com',
        subject: 'Test Email',
        text: 'Test content',
        html: '<p>Test content</p>',
      };

      const result = await sendEmail(emailOptions);

      expect(result.success).toBe(true);
      expect(result.messageId).toBe('test-message-id');
    });

    test('should handle email send errors gracefully', async () => {
      mockTransporter.sendMail.mockRejectedValueOnce(new Error('SMTP error'));

      const emailOptions = {
        to: 'test@example.com',
        subject: 'Test Email',
        text: 'Test content',
      };

      await expect(sendEmail(emailOptions)).rejects.toThrow();
    });

    test('should include to and subject in email', async () => {
      await sendEmail({
        to: 'test@example.com',
        subject: 'Test Subject',
        text: 'Test content',
      });

      expect(mockTransporter.sendMail).toHaveBeenCalled();
      const callArgs = mockTransporter.sendMail.mock.calls[0][0];
      expect(callArgs.to).toBe('test@example.com');
      expect(callArgs.subject).toBe('Test Subject');
    });
  });

  describe('sendPasswordResetEmail', () => {
    test('should send password reset email with token', async () => {
      const result = await sendPasswordResetEmail(
        'user@example.com',
        'reset-token-123',
        'John Doe'
      );

      expect(result.success).toBe(true);
      expect(result.messageId).toBe('test-message-id');
    });

    test('should include reset token in email body', async () => {
      await sendPasswordResetEmail('user@example.com', 'token-abc', 'John');

      expect(mockTransporter.sendMail).toHaveBeenCalled();
      const callArgs = mockTransporter.sendMail.mock.calls[0][0];
      expect(callArgs.html).toContain('token-abc');
    });

    test('should include user name in email', async () => {
      await sendPasswordResetEmail('user@example.com', 'token', 'Alice Smith');

      expect(mockTransporter.sendMail).toHaveBeenCalled();
      const callArgs = mockTransporter.sendMail.mock.calls[0][0];
      expect(callArgs.html).toContain('Alice Smith');
    });

    test('should mention 1 hour expiration', async () => {
      await sendPasswordResetEmail('user@example.com', 'token', 'User');

      expect(mockTransporter.sendMail).toHaveBeenCalled();
      const callArgs = mockTransporter.sendMail.mock.calls[0][0];
      expect(callArgs.html).toContain('1 hour');
    });
  });

  describe('sendWelcomeEmail', () => {
    test('should send welcome email successfully', async () => {
      const result = await sendWelcomeEmail('newuser@example.com', 'Bob Johnson');

      expect(result.success).toBe(true);
      expect(result.messageId).toBe('test-message-id');
    });

    test('should include welcome message', async () => {
      await sendWelcomeEmail('user@example.com', 'Carol');

      expect(mockTransporter.sendMail).toHaveBeenCalled();
      const callArgs = mockTransporter.sendMail.mock.calls[0][0];
      expect(callArgs.html).toContain('Welcome');
      expect(callArgs.html).toContain('Carol');
    });

    test('should include ShareBill features', async () => {
      await sendWelcomeEmail('user@example.com', 'User');

      expect(mockTransporter.sendMail).toHaveBeenCalled();
      const callArgs = mockTransporter.sendMail.mock.calls[0][0];
      expect(callArgs.html).toContain('ShareBill');
    });
  });

  describe('sendPaymentReminderEmail', () => {
    test('should send payment reminder successfully', async () => {
      const result = await sendPaymentReminderEmail(
        'user@example.com',
        'Dave Wilson',
        'Dinner Bill',
        150000,
        'Weekend Trip'
      );

      expect(result.success).toBe(true);
    });

    test('should include bill details', async () => {
      await sendPaymentReminderEmail(
        'user@example.com',
        'User',
        'Taxi Bill',
        50000,
        'Beach Trip'
      );

      expect(mockTransporter.sendMail).toHaveBeenCalled();
      const callArgs = mockTransporter.sendMail.mock.calls[0][0];
      expect(callArgs.html).toContain('Taxi Bill');
      expect(callArgs.html).toContain('50');
      expect(callArgs.html).toContain('Beach Trip');
    });
  });

  describe('sendWeeklySummaryEmail', () => {
    test('should send weekly summary successfully', async () => {
      const summary = {
        billsCreated: 5,
        paymentsMade: 3,
        totalSpent: 500000,
        totalReceived: 200000,
        totalOwed: 100000,
        totalOwedToYou: 150000,
      };

      const result = await sendWeeklySummaryEmail(
        'user@example.com',
        'Eve Anderson',
        summary
      );

      expect(result.success).toBe(true);
    });

    test('should include summary statistics', async () => {
      const summary = {
        billsCreated: 8,
        paymentsMade: 5,
        totalSpent: 750000,
        totalReceived: 300000,
      };

      await sendWeeklySummaryEmail('user@example.com', 'User', summary);

      expect(mockTransporter.sendMail).toHaveBeenCalled();
      const callArgs = mockTransporter.sendMail.mock.calls[0][0];
      expect(callArgs.html).toContain('8');
      expect(callArgs.html).toContain('5');
    });
  });
});
