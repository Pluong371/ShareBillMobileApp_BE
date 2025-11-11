/**
 * Settlement Service Unit Tests
 */

const {
  calculateNetBalances,
  optimizeTransactions,
} = require('../../services/settlementService');

describe('SettlementService', () => {
  describe('optimizeTransactions', () => {
    test('should optimize simple 2-person debt', () => {
      const balances = {
        user1: 100, // Should receive
        user2: -100, // Should pay
      };

      const transactions = optimizeTransactions(balances);

      expect(transactions).toHaveLength(1);
      expect(transactions[0]).toEqual({
        from: 'user2',
        to: 'user1',
        amount: 100,
      });
    });

    test('should optimize 3-person circular debt', () => {
      const balances = {
        alice: 500, // Should receive 500
        bob: -100, // Should pay 100
        carol: -400, // Should pay 400
      };

      const transactions = optimizeTransactions(balances);

      expect(transactions).toHaveLength(2);
      expect(transactions.length).toBeLessThanOrEqual(2);
      
      // Verify total amounts match
      const totalFrom = transactions.reduce((sum, t) => sum + t.amount, 0);
      expect(totalFrom).toBe(500);
    });

    test('should handle already settled balances', () => {
      const balances = {
        user1: 0,
        user2: 0,
        user3: 0,
      };

      const transactions = optimizeTransactions(balances);

      expect(transactions).toHaveLength(0);
    });

    test('should handle single debtor, multiple creditors', () => {
      const balances = {
        alice: 200,
        bob: 300,
        carol: -500,
      };

      const transactions = optimizeTransactions(balances);

      expect(transactions).toHaveLength(2);
      
      // Carol should pay to both Alice and Bob
      expect(transactions.every(t => t.from === 'carol')).toBe(true);
    });

    test('should round amounts to 2 decimal places', () => {
      const balances = {
        user1: 33.333333,
        user2: -33.333333,
      };

      const transactions = optimizeTransactions(balances);

      expect(transactions[0].amount).toBe(33.33);
    });

    test('should ignore tiny balances (< 0.01)', () => {
      const balances = {
        user1: 100,
        user2: -100,
        user3: 0.005, // Should be ignored
      };

      const transactions = optimizeTransactions(balances);

      expect(transactions).toHaveLength(1);
      expect(transactions[0].from).toBe('user2');
      expect(transactions[0].to).toBe('user1');
    });
  });
});
