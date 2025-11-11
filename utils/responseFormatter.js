/**
 * Formats user object for API response
 * Converts _id to id for consistent frontend compatibility
 */
const formatUser = (user) => {
  if (!user) return null;

  return {
    id: user._id.toString(),
    email: user.email,
    displayName: user.displayName || "",
    phoneNumber: user.phoneNumber || "",
    avatarUrl: user.avatarUrl || null,
    preferredCurrency: user.preferredCurrency || "VND",
    notificationSettings: user.notificationSettings || {
      pushEnabled: true,
      emailEnabled: true,
    },
    privacySettings: user.privacySettings || {
      profileVisible: true,
    },
    createdAt: user.createdAt,
  };
};

/**
 * Formats event object for API response
 */
const formatEvent = (event) => {
  if (!event) return null;

  return {
    id: event._id.toString(),
    name: event.name,
    description: event.description || "",
    date: event.date,
    image: event.image || "",
    creatorId: event.creatorId.toString(),
    totalAmount: event.totalAmount || 0,
    memberCount: event.memberCount || 0,
    createdAt: event.createdAt,
    updatedAt: event.updatedAt,
  };
};

/**
 * Formats event member object for API response
 */
const formatEventMember = (member) => {
  if (!member) return null;

  const formatted = {
    id: member._id.toString(),
    eventId: member.eventId.toString(),
    userId: member.userId._id
      ? member.userId._id.toString()
      : member.userId.toString(),
    role: member.role,
    joinedAt: member.joinedAt,
  };

  // If user data is populated
  if (member.userId._id) {
    formatted.user = {
      id: member.userId._id.toString(),
      email: member.userId.email,
      displayName: member.userId.displayName || "",
    };
  }

  return formatted;
};

/**
 * Formats bill participant for API response
 */
const formatBillParticipant = (participant) => {
  return {
    userId: participant.userId.toString(),
    email: participant.email,
    displayName: participant.displayName || "",
    amount: participant.amount,
    paid: participant.paid,
    paidAt: participant.paidAt,
  };
};

/**
 * Formats bill object for API response
 */
const formatBill = (bill) => {
  if (!bill) return null;

  return {
    id: bill._id.toString(),
    eventId: bill.eventId ? bill.eventId.toString() : null,
    paidBy: bill.paidBy ? bill.paidBy.toString() : null,
    title: bill.title,
    description: bill.description || "",
    totalAmount: bill.totalAmount,
    splitAmount: bill.splitAmount,
    category: bill.category || "general",
    creatorId: bill.creatorId.toString(),
    participants: bill.participants.map(formatBillParticipant),
    status: bill.status,
    createdAt: bill.createdAt,
    updatedAt: bill.updatedAt,
    billImageUrl: bill.billImageUrl || null,
    splitType: bill.splitType || "equal",
    customSplits: bill.customSplits || [],
    items: bill.items || [],
  };
};

/**
 * Creates a success response
 */
const successResponse = (data, message) => {
  return {
    success: true,
    message: message || "Operation successful",
    ...data,
  };
};

/**
 * Creates an error response
 */
const errorResponse = (message, details = null) => {
  const response = {
    success: false,
    error: message,
  };

  if (details) {
    response.details = details;
  }

  return response;
};

module.exports = {
  formatUser,
  formatEvent,
  formatEventMember,
  formatBill,
  formatBillParticipant,
  successResponse,
  errorResponse,
};
