const mongoose = require("mongoose");

const eventMemberSchema = new mongoose.Schema(
  {
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Event",
      required: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    role: {
      type: String,
      enum: ["admin", "member"],
      default: "member",
    },
    joinedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

eventMemberSchema.index({ eventId: 1, userId: 1 }, { unique: true });
eventMemberSchema.index({ userId: 1 });

module.exports = mongoose.model("EventMember", eventMemberSchema);
