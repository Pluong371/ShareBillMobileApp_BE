/**
 * Settlement Service
 * Smart settlement optimization using graph-based algorithm
 */

const Bill = require('../models/Bill');
const EventMember = require('../models/EventMember');
const User = require('../models/User');
const { BILL_STATUS } = require('../utils/constants');

/**
 * Calculate net balance for each user in an event
 * @param {String} eventId - Event ID
 * @returns {Object} - { userId: netBalance, ... }
 */
async function calculateNetBalances(eventId) {
  // Get all active bills for the event
  const bills = await Bill.find({ 
    eventId, 
    status: BILL_STATUS.ACTIVE 
  }).lean();

  const balances = {};

  for (const bill of bills) {
    const paidByUserId = bill.paidBy.toString();

    // Add amount paid by paidBy user
    if (!balances[paidByUserId]) {
      balances[paidByUserId] = 0;
    }
    balances[paidByUserId] += bill.totalAmount;

    // Subtract amount owed by each participant
    for (const participant of bill.participants) {
      const userId = participant.userId.toString();
      
      if (!balances[userId]) {
        balances[userId] = 0;
      }
      
      balances[userId] -= participant.amount;
    }
  }

  // Round to 2 decimal places
  for (const userId in balances) {
    balances[userId] = parseFloat(balances[userId].toFixed(2));
  }

  return balances;
}

/**
 * Optimize transactions using greedy algorithm
 * @param {Object} balances - { userId: netBalance }
 * @returns {Array} - Optimized transactions
 */
function optimizeTransactions(balances) {
  // Separate creditors (positive balance) and debtors (negative balance)
  const creditors = [];
  const debtors = [];

  for (const [userId, balance] of Object.entries(balances)) {
    if (balance > 0.01) {
      // User should receive money
      creditors.push({ userId, amount: balance });
    } else if (balance < -0.01) {
      // User should pay money
      debtors.push({ userId, amount: Math.abs(balance) });
    }
    // If balance is ~0, user is already settled
  }

  // Sort descending by amount (largest first)
  creditors.sort((a, b) => b.amount - a.amount);
  debtors.sort((a, b) => b.amount - a.amount);

  // Greedy algorithm to match debtors with creditors
  const transactions = [];
  let i = 0; // debtor index
  let j = 0; // creditor index

  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i];
    const creditor = creditors[j];

    // Amount to transfer is minimum of what debtor owes and creditor should receive
    const amount = Math.min(debtor.amount, creditor.amount);

    // Create transaction
    transactions.push({
      from: debtor.userId,
      to: creditor.userId,
      amount: parseFloat(amount.toFixed(2)),
    });

    // Update balances
    debtor.amount -= amount;
    creditor.amount -= amount;

    // Move to next debtor/creditor if current one is settled
    if (debtor.amount < 0.01) {
      i++;
    }
    if (creditor.amount < 0.01) {
      j++;
    }
  }

  return transactions;
}

/**
 * Calculate optimized settlement for an event
 * @param {String} eventId - Event ID
 * @returns {Object} - Settlement plan with transactions
 */
async function calculateOptimizedSettlement(eventId) {
  try {
    // Step 1: Calculate net balances
    const balances = await calculateNetBalances(eventId);

    // Step 2: Optimize transactions
    const transactions = optimizeTransactions(balances);

    // Step 3: Get user details for each transaction
    const userIds = new Set();
    transactions.forEach(t => {
      userIds.add(t.from);
      userIds.add(t.to);
    });

    const users = await User.find({ 
      _id: { $in: Array.from(userIds) } 
    }).select('displayName email').lean();

    const userMap = {};
    users.forEach(user => {
      userMap[user._id.toString()] = user;
    });

    // Enrich transactions with user details
    const enrichedTransactions = transactions.map(t => ({
      from: t.from,
      to: t.to,
      amount: t.amount,
      fromName: userMap[t.from]?.displayName || 'Unknown',
      toName: userMap[t.to]?.displayName || 'Unknown',
      fromEmail: userMap[t.from]?.email,
      toEmail: userMap[t.to]?.email,
    }));

    // Step 4: Calculate original transaction count
    // (Each bill participant owes paidBy user, except paidBy)
    const bills = await Bill.find({ 
      eventId, 
      status: BILL_STATUS.ACTIVE 
    }).lean();

    let originalTransactionCount = 0;
    for (const bill of bills) {
      // Count how many participants owe money (excluding paidBy)
      const paidByUserId = bill.paidBy.toString();
      originalTransactionCount += bill.participants.filter(
        p => p.userId.toString() !== paidByUserId && p.amount > 0
      ).length;
    }

    // Step 5: Calculate savings
    const optimizedTransactionCount = transactions.length;
    const savedTransactions = originalTransactionCount - optimizedTransactionCount;
    const savingsPercentage = originalTransactionCount > 0
      ? Math.round((savedTransactions / originalTransactionCount) * 100)
      : 0;

    return {
      eventId,
      balances, // Net balance for each user
      originalTransactionCount,
      optimizedTransactionCount,
      savedTransactions,
      savingsPercentage,
      transactions: enrichedTransactions,
    };
  } catch (error) {
    console.error('❌ Error calculating settlement:', error);
    throw error;
  }
}

/**
 * Get settlement status for an event
 * @param {String} eventId - Event ID
 * @returns {Object} - Settlement status
 */
async function getSettlementStatus(eventId) {
  try {
    const balances = await calculateNetBalances(eventId);

    // Check if event is settled (all balances ~0)
    const isSettled = Object.values(balances).every(b => Math.abs(b) < 0.01);

    // Count users with debts
    const usersWithDebts = Object.values(balances).filter(b => b < -0.01).length;
    const usersWithCredits = Object.values(balances).filter(b => b > 0.01).length;

    return {
      eventId,
      isSettled,
      balances,
      usersWithDebts,
      usersWithCredits,
      totalUsers: Object.keys(balances).length,
    };
  } catch (error) {
    console.error('❌ Error getting settlement status:', error);
    throw error;
  }
}

/**
 * Calculate what a specific user owes or is owed
 * @param {String} eventId - Event ID
 * @param {String} userId - User ID
 * @returns {Object} - User's settlement info
 */
async function getUserSettlement(eventId, userId) {
  try {
    const balances = await calculateNetBalances(eventId);
    const userBalance = balances[userId.toString()] || 0;

    const settlement = await calculateOptimizedSettlement(eventId);

    // Find transactions involving this user
    const userTransactions = settlement.transactions.filter(
      t => t.from === userId.toString() || t.to === userId.toString()
    );

    return {
      userId,
      netBalance: userBalance,
      shouldPay: userBalance < 0 ? Math.abs(userBalance) : 0,
      shouldReceive: userBalance > 0 ? userBalance : 0,
      isSettled: Math.abs(userBalance) < 0.01,
      transactions: userTransactions,
    };
  } catch (error) {
    console.error('❌ Error getting user settlement:', error);
    throw error;
  }
}

module.exports = {
  calculateNetBalances,
  optimizeTransactions,
  calculateOptimizedSettlement,
  getSettlementStatus,
  getUserSettlement,
};
