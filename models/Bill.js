const mongoose = require("mongoose");

const participantSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },
  email: {
    type: String,
    required: true,
  },
  displayName: {
    type: String,
    default: "",
  },
  amount: {
    type: Number,
    required: true,
  },
  paid: {
    type: Boolean,
    default: false,
  },
  paidAt: {
    type: Date,
    default: null,
  },
});

const billSchema = new mongoose.Schema(
  {
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Event",
      required: true,
    },
    title: {
      type: String,
      required: true,
    },
    description: {
      type: String,
      default: "",
    },
    totalAmount: {
      type: Number,
      required: true,
    },
    splitAmount: {
      type: Number,
      required: true,
    },
    category: {
      type: String,
      enum: [
        "food", // Ăn uống
        "transport", // Di chuyển
        "entertainment", // Giải trí
        "shopping", // Mua sắm
        "utilities", // Hóa đơn/Tiện ích
        "healthcare", // Sức khỏe
        "travel", // Du lịch
        "education", // Giáo dục
        "other", // Khác
      ],
      default: "other",
    },
    creatorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    paidBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    // Split configuration
    splitType: {
      type: String,
      enum: ["equal", "percentage", "custom", "itemized"],
      default: "equal",
    },
    customSplits: [
      {
        userId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "User",
          required: true,
        },
        percentage: Number, // For percentage split (0-100)
        amount: Number, // For custom amount split
      },
    ],
    items: [
      {
        name: {
          type: String,
          required: true,
        },
        price: {
          type: Number,
          required: true,
          min: 0,
        },
        quantity: {
          type: Number,
          default: 1,
          min: 1,
        },
        assignedTo: [
          {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
          },
        ],
      },
    ],
    participants: [participantSchema],
    status: {
      type: String,
      enum: ["active", "settled", "cancelled"],
      default: "active",
    },
    billImageUrl: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

billSchema.index({ creatorId: 1 });
billSchema.index({ "participants.userId": 1 });
billSchema.index({ status: 1 });
billSchema.index({ eventId: 1 });
billSchema.index({ paidBy: 1 });

/**
 * Calculate participant amounts based on split type
 */
billSchema.methods.calculateSplitAmounts = function () {
  const amounts = {};

  switch (this.splitType) {
    case "equal":
      // Equal split among all participants
      const equalAmount = this.totalAmount / this.participants.length;
      this.participants.forEach((p) => {
        amounts[p.userId.toString()] = equalAmount;
      });
      break;

    case "percentage":
      // Split by custom percentages
      this.customSplits.forEach((split) => {
        if (split.percentage) {
          amounts[split.userId.toString()] =
            (this.totalAmount * split.percentage) / 100;
        }
      });
      break;

    case "custom":
      // Custom amounts for each participant
      this.customSplits.forEach((split) => {
        if (split.amount !== undefined) {
          amounts[split.userId.toString()] = split.amount;
        }
      });
      break;

    case "itemized":
      // Calculate from items assigned to each participant
      this.items.forEach((item) => {
        const itemTotal = item.price * item.quantity;
        const splitCount = item.assignedTo.length || 1;
        const amountPerPerson = itemTotal / splitCount;

        item.assignedTo.forEach((userId) => {
          const userIdStr = userId.toString();
          amounts[userIdStr] = (amounts[userIdStr] || 0) + amountPerPerson;
        });
      });
      break;

    default:
      // Default to equal split
      const defaultAmount = this.totalAmount / this.participants.length;
      this.participants.forEach((p) => {
        amounts[p.userId.toString()] = defaultAmount;
      });
  }

  return amounts;
};

/**
 * Validate split configuration
 * Ensures split amounts/percentages match the bill total
 * @throws {Error} If validation fails
 */
billSchema.methods.validateSplit = function () {
  switch (this.splitType) {
    case "percentage":
      // Check percentages add up to 100
      const totalPercentage = this.customSplits.reduce((sum, split) => {
        return sum + (split.percentage || 0);
      }, 0);

      // Use strict 0.01% tolerance for percentages
      if (Math.abs(totalPercentage - 100) > 0.01) {
        throw new Error(
          `Percentages must add up to 100%. Current total: ${totalPercentage.toFixed(
            2
          )}%`
        );
      }
      break;

    case "custom":
      // Check custom amounts add up to total
      const totalCustom = this.customSplits.reduce((sum, split) => {
        return sum + (split.amount || 0);
      }, 0);

      // IMPROVED FIX: Use percentage-based tolerance (0.01%) instead of absolute 0.01
      // This works better for both small and large bills
      const tolerance = Math.max(this.totalAmount * 0.0001, 0.01);

      if (Math.abs(totalCustom - this.totalAmount) > tolerance) {
        throw new Error(
          `Custom amounts must add up to total amount. ` +
            `Expected: ${this.totalAmount.toFixed(
              2
            )}, Got: ${totalCustom.toFixed(2)}, ` +
            `Difference: ${Math.abs(totalCustom - this.totalAmount).toFixed(2)}`
        );
      }
      break;

    case "itemized":
      // Check all items have assignments
      if (this.items.length === 0) {
        throw new Error("Itemized bills must have at least one item");
      }

      // Validate each item
      this.items.forEach((item, index) => {
        if (item.assignedTo.length === 0) {
          throw new Error(
            `Item "${item.name}" must be assigned to at least one participant`
          );
        }

        // Validate item price and quantity
        if (item.price <= 0) {
          throw new Error(`Item "${item.name}" must have a positive price`);
        }
        if (item.quantity <= 0) {
          throw new Error(`Item "${item.name}" must have a positive quantity`);
        }
      });

      // CRITICAL FIX: Validate items total matches bill total
      const itemsTotal = this.items.reduce((sum, item) => {
        return sum + item.price * item.quantity;
      }, 0);

      // Use 0.01 tolerance for floating point comparison
      if (Math.abs(itemsTotal - this.totalAmount) > 0.01) {
        throw new Error(
          `Items total (${itemsTotal.toFixed(
            2
          )}) must match bill total (${this.totalAmount.toFixed(2)}). ` +
            `Difference: ${Math.abs(itemsTotal - this.totalAmount).toFixed(2)}`
        );
      }
      break;
  }

  return true;
};

module.exports = mongoose.model("Bill", billSchema);
