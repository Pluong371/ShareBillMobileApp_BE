/**
 * Analytics Service Unit Tests
 * Comprehensive coverage for analytics calculations
 */

const analyticsService = require('../../services/analyticsService');

// Mock models
jest.mock('../../models/Bill');
jest.mock('../../models/User');

const Bill = require('../../models/Bill');
const User = require('../../models/User');

describe('AnalyticsService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('getSpendingOverview', () => {
    test('should calculate spending correctly', async () => {
      const mockBills = [
        {
          participants: [
            { userId: 'user1', amount: 100, paid: true },
            { userId: 'user2', amount: 100, paid: false },
          ],
        },
        {
          participants: [
            { userId: 'user1', amount: 50, paid: false },
          ],
        },
      ];

      Bill.find = jest.fn().mockReturnValue({
        lean: jest.fn().mockResolvedValue(mockBills),
      });

      const result = await analyticsService.getSpendingOverview('user1');

      expect(result.totalSpent).toBe(150);
      expect(result.totalPaid).toBe(100);
      expect(result.totalOwed).toBe(50);
      expect(result.billCount).toBe(2);
    });

    test('should handle no bills', async () => {
      Bill.find = jest.fn().mockReturnValue({
        lean: jest.fn().mockResolvedValue([]),
      });

      const result = await analyticsService.getSpendingOverview('user1');

      expect(result.totalSpent).toBe(0);
      expect(result.totalPaid).toBe(0);
      expect(result.totalOwed).toBe(0);
      expect(result.billCount).toBe(0);
    });

    test('should filter by date range', async () => {
      Bill.find = jest.fn().mockReturnValue({
        lean: jest.fn().mockResolvedValue([]),
      });

      await analyticsService.getSpendingOverview('user1', {
        startDate: '2025-01-01',
        endDate: '2025-01-31',
      });

      expect(Bill.find).toHaveBeenCalledWith(
        expect.objectContaining({
          createdAt: expect.objectContaining({
            $gte: expect.any(Date),
            $lte: expect.any(Date),
          }),
        })
      );
    });

    test('should handle multiple participants correctly', async () => {
      const mockBills = [
        {
          participants: [
            { userId: 'user1', amount: 200, paid: true },
            { userId: 'user2', amount: 200, paid: false },
            { userId: 'user3', amount: 200, paid: false },
          ],
        },
      ];

      Bill.find = jest.fn().mockReturnValue({
        lean: jest.fn().mockResolvedValue(mockBills),
      });

      const result = await analyticsService.getSpendingOverview('user1');

      expect(result.totalSpent).toBe(200);
      expect(result.totalPaid).toBe(200);
      expect(result.totalOwed).toBe(0);
    });
  });

  describe('getCategoryBreakdown', () => {
    test('should calculate category percentages correctly', async () => {
      const mockBills = [
        {
          category: 'food',
          participants: [
            { userId: 'user1', amount: 100 },
          ],
        },
        {
          category: 'transport',
          participants: [
            { userId: 'user1', amount: 50 },
          ],
        },
      ];

      Bill.find = jest.fn().mockReturnValue({
        lean: jest.fn().mockResolvedValue(mockBills),
      });

      const result = await analyticsService.getCategoryBreakdown('user1');

      expect(result.categories).toHaveLength(2);
      expect(result.totalAmount).toBe(150);
      expect(result.categories[0].percentage).toBe(66.7);
      expect(result.categories[1].percentage).toBe(33.3);
    });

    test('should sort categories by amount descending', async () => {
      const mockBills = [
        { category: 'food', participants: [{ userId: 'user1', amount: 50 }] },
        { category: 'transport', participants: [{ userId: 'user1', amount: 150 }] },
        { category: 'entertainment', participants: [{ userId: 'user1', amount: 100 }] },
      ];

      Bill.find = jest.fn().mockReturnValue({
        lean: jest.fn().mockResolvedValue(mockBills),
      });

      const result = await analyticsService.getCategoryBreakdown('user1');

      expect(result.categories[0].category).toBe('transport');
      expect(result.categories[0].amount).toBe(150);
      expect(result.categories[1].category).toBe('entertainment');
      expect(result.categories[2].category).toBe('food');
    });

    test('should handle single category', async () => {
      const mockBills = [
        { category: 'food', participants: [{ userId: 'user1', amount: 100 }] },
        { category: 'food', participants: [{ userId: 'user1', amount: 50 }] },
      ];

      Bill.find = jest.fn().mockReturnValue({
        lean: jest.fn().mockResolvedValue(mockBills),
      });

      const result = await analyticsService.getCategoryBreakdown('user1');

      expect(result.categories).toHaveLength(1);
      expect(result.categories[0].category).toBe('food');
      expect(result.categories[0].amount).toBe(150);
      expect(result.categories[0].percentage).toBe(100);
    });

    test('should handle empty categories', async () => {
      Bill.find = jest.fn().mockReturnValue({
        lean: jest.fn().mockResolvedValue([]),
      });

      const result = await analyticsService.getCategoryBreakdown('user1');

      expect(result.categories).toHaveLength(0);
      expect(result.totalAmount).toBe(0);
    });
  });

  describe('getSpendingTrends', () => {
    test('should calculate monthly trends', async () => {
      const now = new Date('2025-01-15');
      const mockBills = [
        {
          createdAt: new Date('2025-01-10'),
          participants: [{ userId: 'user1', amount: 100 }],
        },
        {
          createdAt: new Date('2024-12-10'),
          participants: [{ userId: 'user1', amount: 200 }],
        },
      ];

      Bill.find = jest.fn().mockReturnValue({
        lean: jest.fn().mockResolvedValue(mockBills),
      });

      const result = await analyticsService.getSpendingTrends('user1', 6);

      expect(result.trends.length).toBeGreaterThan(0);
      expect(result.averageMonthly).toBeGreaterThan(0);
    });

    test('should handle empty trends', async () => {
      Bill.find = jest.fn().mockReturnValue({
        lean: jest.fn().mockResolvedValue([]),
      });

      const result = await analyticsService.getSpendingTrends('user1', 3);

      expect(result.trends).toHaveLength(0);
      expect(result.averageMonthly).toBe(0);
    });
  });

  describe('getTopSpenders', () => {
    test('should return top spenders sorted by amount', async () => {
      const mockBills = [
        {
          paidBy: { _id: 'user2', displayName: 'Alice', email: 'alice@test.com' },
          totalAmount: 300,
        },
        {
          paidBy: { _id: 'user3', displayName: 'Bob', email: 'bob@test.com' },
          totalAmount: 500,
        },
        {
          paidBy: { _id: 'user2', displayName: 'Alice', email: 'alice@test.com' },
          totalAmount: 200,
        },
      ];

      Bill.find = jest.fn().mockReturnValue({
        populate: jest.fn().mockReturnValue({
          lean: jest.fn().mockResolvedValue(mockBills),
        }),
      });

      const result = await analyticsService.getTopSpenders('user1', 5);

      expect(result.topSpenders).toHaveLength(2);
      expect(result.topSpenders[0].name).toBe('Alice');
      expect(result.topSpenders[0].totalPaid).toBe(500);
    });

    test('should limit results to specified limit', async () => {
      const mockBills = [
        { paidBy: { _id: 'u1', displayName: 'U1', email: 'u1@t.com' }, totalAmount: 100 },
        { paidBy: { _id: 'u2', displayName: 'U2', email: 'u2@t.com' }, totalAmount: 200 },
        { paidBy: { _id: 'u3', displayName: 'U3', email: 'u3@t.com' }, totalAmount: 300 },
      ];

      Bill.find = jest.fn().mockReturnValue({
        populate: jest.fn().mockReturnValue({
          lean: jest.fn().mockResolvedValue(mockBills),
        }),
      });

      const result = await analyticsService.getTopSpenders('user1', 2);

      expect(result.topSpenders.length).toBeLessThanOrEqual(2);
    });
  });

  describe('getComprehensiveAnalytics', () => {
    test('should return all analytics combined', async () => {
      // Mock all Bill.find calls
      Bill.find = jest.fn().mockReturnValue({
        lean: jest.fn().mockResolvedValue([]),
        populate: jest.fn().mockReturnValue({
          lean: jest.fn().mockResolvedValue([]),
        }),
      });

      const result = await analyticsService.getComprehensiveAnalytics('user1');

      expect(result).toHaveProperty('overview');
      expect(result).toHaveProperty('categories');
      expect(result).toHaveProperty('trends');
      expect(result).toHaveProperty('topSpenders');
      expect(result).toHaveProperty('averageMonthly');
    });
  });
});
