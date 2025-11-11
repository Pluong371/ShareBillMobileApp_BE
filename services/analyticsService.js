/**
 * Analytics Service
 * Provides spending analytics and statistics
 */

const Bill = require('../models/Bill');
const Event = require('../models/Event');
const { BILL_STATUS } = require('../utils/constants');

/**
 * Get spending overview for a user
 * @param {String} userId - User ID
 * @param {Object} options - Query options (startDate, endDate)
 */
async function getSpendingOverview(userId, options = {}) {
  const { startDate, endDate } = options;
  
  const query = {
    'participants.userId': userId,
    status: BILL_STATUS.ACTIVE,
  };
  
  if (startDate || endDate) {
    query.createdAt = {};
    if (startDate) query.createdAt.$gte = new Date(startDate);
    if (endDate) query.createdAt.$lte = new Date(endDate);
  }
  
  const bills = await Bill.find(query).lean();
  
  let totalSpent = 0;
  let totalPaid = 0;
  let totalOwed = 0;
  
  for (const bill of bills) {
    const participant = bill.participants.find(
      p => p.userId.toString() === userId.toString()
    );
    
    if (participant) {
      totalSpent += participant.amount;
      
      if (participant.paid) {
        totalPaid += participant.amount;
      } else {
        totalOwed += participant.amount;
      }
    }
  }
  
  return {
    totalSpent: parseFloat(totalSpent.toFixed(2)),
    totalPaid: parseFloat(totalPaid.toFixed(2)),
    totalOwed: parseFloat(totalOwed.toFixed(2)),
    billCount: bills.length,
  };
}

/**
 * Get category breakdown for a user
 */
async function getCategoryBreakdown(userId, options = {}) {
  const { startDate, endDate } = options;
  
  const query = {
    'participants.userId': userId,
    status: BILL_STATUS.ACTIVE,
  };
  
  if (startDate || endDate) {
    query.createdAt = {};
    if (startDate) query.createdAt.$gte = new Date(startDate);
    if (endDate) query.createdAt.$lte = new Date(endDate);
  }
  
  const bills = await Bill.find(query).lean();
  
  const categoryTotals = {};
  
  for (const bill of bills) {
    const participant = bill.participants.find(
      p => p.userId.toString() === userId.toString()
    );
    
    if (participant) {
      const category = bill.category || 'general';
      if (!categoryTotals[category]) {
        categoryTotals[category] = 0;
      }
      categoryTotals[category] += participant.amount;
    }
  }
  
  const categories = Object.keys(categoryTotals).map(category => ({
    category,
    amount: parseFloat(categoryTotals[category].toFixed(2)),
    percentage: 0, // Will calculate after
  }));
  
  const total = categories.reduce((sum, c) => sum + c.amount, 0);
  categories.forEach(c => {
    c.percentage = total > 0 ? parseFloat(((c.amount / total) * 100).toFixed(1)) : 0;
  });
  
  categories.sort((a, b) => b.amount - a.amount);
  
  return {
    categories,
    totalAmount: parseFloat(total.toFixed(2)),
  };
}

/**
 * Get spending trends (monthly)
 */
async function getSpendingTrends(userId, months = 6) {
  const endDate = new Date();
  const startDate = new Date();
  startDate.setMonth(startDate.getMonth() - months);
  
  const bills = await Bill.find({
    'participants.userId': userId,
    status: BILL_STATUS.ACTIVE,
    createdAt: { $gte: startDate, $lte: endDate },
  }).lean();
  
  const monthlyData = {};
  
  for (const bill of bills) {
    const participant = bill.participants.find(
      p => p.userId.toString() === userId.toString()
    );
    
    if (participant) {
      const date = new Date(bill.createdAt);
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      
      if (!monthlyData[key]) {
        monthlyData[key] = 0;
      }
      monthlyData[key] += participant.amount;
    }
  }
  
  const trends = Object.keys(monthlyData).sort().map(key => ({
    month: key,
    amount: parseFloat(monthlyData[key].toFixed(2)),
  }));
  
  return {
    trends,
    averageMonthly: trends.length > 0
      ? parseFloat((trends.reduce((sum, t) => sum + t.amount, 0) / trends.length).toFixed(2))
      : 0,
  };
}

/**
 * Get top spenders in user's events
 */
async function getTopSpenders(userId, limit = 5) {
  const bills = await Bill.find({
    'participants.userId': userId,
    status: BILL_STATUS.ACTIVE,
  }).populate('paidBy', 'displayName email').lean();
  
  const spenderTotals = {};
  
  for (const bill of bills) {
    const paidById = bill.paidBy._id.toString();
    
    if (!spenderTotals[paidById]) {
      spenderTotals[paidById] = {
        userId: paidById,
        name: bill.paidBy.displayName || 'Unknown',
        email: bill.paidBy.email,
        totalPaid: 0,
        billCount: 0,
      };
    }
    
    spenderTotals[paidById].totalPaid += bill.totalAmount;
    spenderTotals[paidById].billCount += 1;
  }
  
  const topSpenders = Object.values(spenderTotals)
    .sort((a, b) => b.totalPaid - a.totalPaid)
    .slice(0, limit)
    .map(s => ({
      ...s,
      totalPaid: parseFloat(s.totalPaid.toFixed(2)),
    }));
  
  return {
    topSpenders,
  };
}

/**
 * Get comprehensive analytics for a user
 */
async function getComprehensiveAnalytics(userId, options = {}) {
  const [overview, categories, trends, topSpenders] = await Promise.all([
    getSpendingOverview(userId, options),
    getCategoryBreakdown(userId, options),
    getSpendingTrends(userId, 6),
    getTopSpenders(userId, 5),
  ]);
  
  return {
    overview,
    categories: categories.categories,
    trends: trends.trends,
    averageMonthly: trends.averageMonthly,
    topSpenders: topSpenders.topSpenders,
  };
}

module.exports = {
  getSpendingOverview,
  getCategoryBreakdown,
  getSpendingTrends,
  getTopSpenders,
  getComprehensiveAnalytics,
};
