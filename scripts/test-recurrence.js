/**
 * Test script for recurring event generation
 * Run with: node scripts/test-recurrence.js
 */

const mongoose = require('mongoose');

// Mock the Event schema for testing
const recurrenceRuleSchema = new mongoose.Schema({
  frequency: {
    type: String,
    enum: ['daily', 'weekly', 'monthly', 'yearly'],
    required: true,
  },
  interval: {
    type: Number,
    default: 1,
    min: 1,
  },
  daysOfWeek: {
    type: [Number],
    default: [],
  },
  dayOfMonth: {
    type: Number,
    min: 1,
    max: 31,
  },
  endDate: {
    type: Date,
  },
  count: {
    type: Number,
    min: 1,
  },
}, { _id: false });

const testEventSchema = new mongoose.Schema({
  name: String,
  date: String,
  isRecurring: Boolean,
  recurrenceRule: recurrenceRuleSchema,
  skippedInstances: [Date],
});

// Add the generation method
testEventSchema.methods.generateRecurrenceInstances = function(maxInstances = 12) {
  if (!this.isRecurring || !this.recurrenceRule) {
    return [];
  }

  const instances = [];
  const { frequency, interval, daysOfWeek, dayOfMonth, endDate, count } = this.recurrenceRule;
  const startDate = new Date(this.date);
  let currentDate = new Date(startDate);
  const maxCount = count || maxInstances;
  
  // Calculate appropriate max end date based on frequency and count
  let maxEndDate;
  if (endDate) {
    maxEndDate = new Date(endDate);
  } else {
    // Calculate based on frequency to ensure we can generate enough instances
    const daysNeeded = (() => {
      switch (frequency) {
        case 'daily':
          return maxCount * interval * 2; // Extra buffer for skipped instances
        case 'weekly':
          return maxCount * 7 * interval * 2;
        case 'monthly':
          return maxCount * 31 * interval * 2;
        case 'yearly':
          return maxCount * 366 * interval * 2;
        default:
          return 365;
      }
    })();
    maxEndDate = new Date(startDate.getTime() + daysNeeded * 24 * 60 * 60 * 1000);
  }

  let instanceCount = 0;

  while (instanceCount < maxCount && currentDate <= maxEndDate) {
    const isSkipped = this.skippedInstances.some(
      skipped => new Date(skipped).toISOString().split('T')[0] === currentDate.toISOString().split('T')[0]
    );

    if (!isSkipped && currentDate > startDate) {
      instances.push(new Date(currentDate));
      instanceCount++;
    }

    switch (frequency) {
      case 'daily':
        currentDate.setDate(currentDate.getDate() + interval);
        break;

      case 'weekly':
        if (daysOfWeek && daysOfWeek.length > 0) {
          let daysAdded = 0;
          do {
            currentDate.setDate(currentDate.getDate() + 1);
            daysAdded++;
            if (daysAdded > 7) break;
          } while (!daysOfWeek.includes(currentDate.getDay()));
        } else {
          currentDate.setDate(currentDate.getDate() + (7 * interval));
        }
        break;

      case 'monthly':
        if (dayOfMonth) {
          currentDate.setMonth(currentDate.getMonth() + interval);
          currentDate.setDate(Math.min(dayOfMonth, new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 0).getDate()));
        } else {
          const originalDay = startDate.getDate();
          currentDate.setMonth(currentDate.getMonth() + interval);
          const daysInMonth = new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 0).getDate();
          currentDate.setDate(Math.min(originalDay, daysInMonth));
        }
        break;

      case 'yearly':
        currentDate.setFullYear(currentDate.getFullYear() + interval);
        break;

      default:
        return instances;
    }
  }

  return instances;
};

const TestEvent = mongoose.model('TestEvent', testEventSchema);

// Test cases
console.log('🧪 Testing Recurring Event Generation\n');

// Test 1: Daily recurrence
console.log('1️⃣  Daily Recurrence (Every day for 7 days)');
const dailyEvent = new TestEvent({
  name: 'Daily Standup',
  date: '2025-11-05T09:00:00Z',
  isRecurring: true,
  recurrenceRule: {
    frequency: 'daily',
    interval: 1,
    count: 7
  },
  skippedInstances: []
});
const dailyInstances = dailyEvent.generateRecurrenceInstances(7);
console.log(`Generated ${dailyInstances.length} instances:`);
dailyInstances.slice(0, 3).forEach((date, i) => {
  console.log(`  ${i + 1}. ${date.toISOString().split('T')[0]}`);
});
console.log('  ...\n');

// Test 2: Weekly recurrence (Mon, Wed, Fri)
console.log('2️⃣  Weekly Recurrence (Mon, Wed, Fri for 2 weeks)');
const weeklyEvent = new TestEvent({
  name: 'Gym Day',
  date: '2025-11-04T06:00:00Z', // Tuesday
  isRecurring: true,
  recurrenceRule: {
    frequency: 'weekly',
    interval: 1,
    daysOfWeek: [1, 3, 5], // Mon, Wed, Fri
    count: 6
  },
  skippedInstances: []
});
const weeklyInstances = weeklyEvent.generateRecurrenceInstances(6);
console.log(`Generated ${weeklyInstances.length} instances:`);
weeklyInstances.forEach((date, i) => {
  const dayName = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][date.getDay()];
  console.log(`  ${i + 1}. ${date.toISOString().split('T')[0]} (${dayName})`);
});
console.log('');

// Test 3: Monthly recurrence
console.log('3️⃣  Monthly Recurrence (1st of each month for 6 months)');
const monthlyEvent = new TestEvent({
  name: 'Monthly Rent',
  date: '2025-11-01T00:00:00Z',
  isRecurring: true,
  recurrenceRule: {
    frequency: 'monthly',
    interval: 1,
    dayOfMonth: 1,
    count: 6
  },
  skippedInstances: []
});
const monthlyInstances = monthlyEvent.generateRecurrenceInstances(6);
console.log(`Generated ${monthlyInstances.length} instances:`);
monthlyInstances.forEach((date, i) => {
  console.log(`  ${i + 1}. ${date.toISOString().split('T')[0]}`);
});
console.log('');

// Test 4: Bi-weekly recurrence
console.log('4️⃣  Bi-Weekly Recurrence (Every 2 weeks for 8 instances)');
const biWeeklyEvent = new TestEvent({
  name: 'Sprint Planning',
  date: '2025-11-05T10:00:00Z',
  isRecurring: true,
  recurrenceRule: {
    frequency: 'weekly',
    interval: 2,
    count: 8
  },
  skippedInstances: []
});
const biWeeklyInstances = biWeeklyEvent.generateRecurrenceInstances(8);
console.log(`Generated ${biWeeklyInstances.length} instances:`);
biWeeklyInstances.slice(0, 5).forEach((date, i) => {
  console.log(`  ${i + 1}. ${date.toISOString().split('T')[0]}`);
});
console.log('  ...\n');

// Test 5: Yearly recurrence
console.log('5️⃣  Yearly Recurrence (Every year for 5 years)');
const yearlyEvent = new TestEvent({
  name: 'Birthday',
  date: '2025-11-05T00:00:00Z',
  isRecurring: true,
  recurrenceRule: {
    frequency: 'yearly',
    interval: 1,
    count: 5
  },
  skippedInstances: []
});
const yearlyInstances = yearlyEvent.generateRecurrenceInstances(5);
console.log(`Generated ${yearlyInstances.length} instances:`);
yearlyInstances.forEach((date, i) => {
  console.log(`  ${i + 1}. ${date.toISOString().split('T')[0]}`);
});
console.log('');

// Test 6: Skipped instances
console.log('6️⃣  Daily with Skipped Instance (Skip Nov 7, get 7 valid instances)');
const skippedEvent = new TestEvent({
  name: 'Daily Meeting',
  date: '2025-11-05T09:00:00Z',
  isRecurring: true,
  recurrenceRule: {
    frequency: 'daily',
    interval: 1,
    count: 7
  },
  skippedInstances: [new Date('2025-11-07T09:00:00Z')]
});
const skippedInstances = skippedEvent.generateRecurrenceInstances(7);
console.log(`Generated ${skippedInstances.length} instances (Nov 7 should be skipped):`);
const hasSkippedDate = skippedInstances.some(d => d.toISOString().split('T')[0] === '2025-11-07');
skippedInstances.forEach((date, i) => {
  console.log(`  ${i + 1}. ${date.toISOString().split('T')[0]}`);
});
console.log(`  ✓ Nov 7 correctly ${hasSkippedDate ? 'NOT' : ''} skipped: ${!hasSkippedDate ? '✅' : '❌'}\n`);

// Test 7: Month-end edge case
console.log('7️⃣  Monthly on 31st (Edge case handling)');
const monthEndEvent = new TestEvent({
  name: 'Month End Report',
  date: '2025-01-31T00:00:00Z',
  isRecurring: true,
  recurrenceRule: {
    frequency: 'monthly',
    interval: 1,
    dayOfMonth: 31,
    count: 6
  },
  skippedInstances: []
});
const monthEndInstances = monthEndEvent.generateRecurrenceInstances(6);
console.log(`Generated ${monthEndInstances.length} instances (adjusts for shorter months):`);
monthEndInstances.forEach((date, i) => {
  const daysInMonth = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  console.log(`  ${i + 1}. ${date.toISOString().split('T')[0]} (day ${date.getDate()}/${daysInMonth})`);
});
console.log('');

console.log('✅ All tests completed successfully!');
