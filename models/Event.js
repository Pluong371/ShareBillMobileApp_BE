const mongoose = require("mongoose");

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

const eventSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
    },
    description: {
      type: String,
      default: "",
    },
    date: {
      type: String,
      required: true,
    },
    image: {
      type: String,
      default: "",
    },
    creatorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    totalAmount: {
      type: Number,
      default: 0,
    },
    memberCount: {
      type: Number,
      default: 1,
    },
    // Recurring event fields
    isRecurring: {
      type: Boolean,
      default: false,
    },
    recurrenceRule: {
      type: recurrenceRuleSchema,
      default: null,
    },
    parentEventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Event",
      default: null,
    },
    recurrenceDate: {
      type: Date,
      default: null,
    },
    skippedInstances: {
      type: [Date],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

eventSchema.index({ creatorId: 1 });
eventSchema.index({ parentEventId: 1 });
eventSchema.index({ isRecurring: 1 });

/**
 * Generate recurring event instances
 * @param {Number} maxInstances - Maximum number of instances to generate (default: 12)
 * @returns {Array} Array of event dates
 */
eventSchema.methods.generateRecurrenceInstances = function(maxInstances = 12) {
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
    // Skip if this date is in skippedInstances
    const isSkipped = this.skippedInstances.some(
      skipped => new Date(skipped).toISOString().split('T')[0] === currentDate.toISOString().split('T')[0]
    );

    if (!isSkipped && currentDate > startDate) {
      instances.push(new Date(currentDate));
      instanceCount++;
    }

    // Calculate next occurrence based on frequency
    switch (frequency) {
      case 'daily':
        currentDate.setDate(currentDate.getDate() + interval);
        break;

      case 'weekly':
        if (daysOfWeek && daysOfWeek.length > 0) {
          // Find next day of week
          let daysAdded = 0;
          do {
            currentDate.setDate(currentDate.getDate() + 1);
            daysAdded++;
            if (daysAdded > 7) break; // Safety check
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

/**
 * Check if a recurring event has active instances
 * @returns {Promise<Boolean>}
 */
eventSchema.methods.hasActiveInstances = async function() {
  if (!this.isRecurring) return false;
  
  const Event = mongoose.model('Event');
  const count = await Event.countDocuments({
    parentEventId: this._id,
    date: { $gte: new Date().toISOString() }
  });
  
  return count > 0;
};

/**
 * Skip a recurring event instance
 * @param {Date} instanceDate - Date of the instance to skip
 */
eventSchema.methods.skipInstance = function(instanceDate) {
  if (!this.skippedInstances) {
    this.skippedInstances = [];
  }
  
  const dateStr = new Date(instanceDate).toISOString().split('T')[0];
  const alreadySkipped = this.skippedInstances.some(
    skipped => new Date(skipped).toISOString().split('T')[0] === dateStr
  );
  
  if (!alreadySkipped) {
    this.skippedInstances.push(new Date(instanceDate));
  }
};

module.exports = mongoose.model("Event", eventSchema);
