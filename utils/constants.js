// HTTP Status Codes
const HTTP_STATUS = {
  OK: 200,
  CREATED: 201,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  INTERNAL_SERVER_ERROR: 500,
};

// User Roles
const USER_ROLES = {
  ADMIN: 'admin',
  MEMBER: 'member',
};

// Bill Status
const BILL_STATUS = {
  ACTIVE: 'active',
  SETTLED: 'settled',
  CANCELLED: 'cancelled',
};

// Bill Categories
const BILL_CATEGORIES = {
  GENERAL: 'general',
  FOOD: 'food',
  TRANSPORT: 'transport',
  ACCOMMODATION: 'accommodation',
  ENTERTAINMENT: 'entertainment',
  SHOPPING: 'shopping',
  UTILITIES: 'utilities',
  OTHER: 'other',
};

// JWT Configuration
const JWT_CONFIG = {
  EXPIRES_IN: process.env.JWT_EXPIRES_IN || '7d',
  SECRET: (() => {
    if (!process.env.JWT_SECRET) {
      // In test environment, use a default test secret
      if (process.env.NODE_ENV === 'test') {
        return 'test-jwt-secret-for-unit-tests-only';
      }
      console.error('❌ FATAL: JWT_SECRET environment variable is not set!');
      console.error('Please set JWT_SECRET in your .env file');
      process.exit(1);
    }
    return process.env.JWT_SECRET;
  })(),
};

// Validation Rules
const VALIDATION_RULES = {
  PASSWORD_MIN_LENGTH: 6,
  EMAIL_REGEX: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  DISPLAY_NAME_MAX_LENGTH: 100,
  EVENT_NAME_MAX_LENGTH: 200,
  BILL_TITLE_MAX_LENGTH: 200,
};

// Error Messages
const ERROR_MESSAGES = {
  // Auth errors
  INVALID_CREDENTIALS: 'Invalid email or password',
  EMAIL_ALREADY_EXISTS: 'User with this email already exists',
  USER_NOT_FOUND: 'User not found',
  UNAUTHORIZED: 'Access denied',
  INVALID_TOKEN: 'Invalid or expired token',
  
  // Validation errors
  MISSING_REQUIRED_FIELDS: 'Missing required fields',
  INVALID_EMAIL: 'Invalid email format',
  PASSWORD_TOO_SHORT: `Password must be at least ${VALIDATION_RULES.PASSWORD_MIN_LENGTH} characters`,
  
  // Event errors
  EVENT_NOT_FOUND: 'Event not found',
  NOT_EVENT_MEMBER: 'You are not a member of this event',
  ONLY_ADMIN_CAN_UPDATE: 'Only admins can update the event',
  ALREADY_EVENT_MEMBER: 'This user is already a member of the event',
  
  // Bill errors
  BILL_NOT_FOUND: 'Bill not found',
  NOT_BILL_PARTICIPANT: 'You are not a participant in this bill',
  INVALID_PARTICIPANTS: 'Invalid participants data',
  
  // Generic errors
  INTERNAL_ERROR: 'Internal server error',
  RESOURCE_NOT_FOUND: 'Resource not found',
};

module.exports = {
  HTTP_STATUS,
  USER_ROLES,
  BILL_STATUS,
  BILL_CATEGORIES,
  JWT_CONFIG,
  VALIDATION_RULES,
  ERROR_MESSAGES,
};
