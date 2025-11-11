const { VALIDATION_RULES, ERROR_MESSAGES } = require('./constants');

/**
 * Validates email format
 * @param {string} email - Email to validate
 * @returns {boolean} - True if valid
 */
const isValidEmail = (email) => {
  return VALIDATION_RULES.EMAIL_REGEX.test(email);
};

/**
 * Validates password strength
 * @param {string} password - Password to validate
 * @returns {boolean} - True if valid
 * 
 * Requirements:
 * - Minimum 6 characters (for backward compatibility)
 * - Recommended: 8+ characters with uppercase, lowercase, and number
 */
const isValidPassword = (password) => {
  if (!password) return false;
  
  // Basic validation: minimum length
  if (password.length < VALIDATION_RULES.PASSWORD_MIN_LENGTH) {
    return false;
  }
  
  // Optional: Enhanced validation (can be enabled for new users)
  // Uncomment to enforce stronger passwords:
  // if (password.length < 8) return false;
  // if (!/[A-Z]/.test(password)) return false; // Uppercase
  // if (!/[a-z]/.test(password)) return false; // Lowercase
  // if (!/[0-9]/.test(password)) return false; // Number
  
  return true;
};

/**
 * Validates required fields presence
 * @param {object} data - Object with fields to validate
 * @param {string[]} requiredFields - Array of required field names
 * @returns {object} - { isValid: boolean, missingFields: string[] }
 */
const validateRequiredFields = (data, requiredFields) => {
  const missingFields = requiredFields.filter(field => {
    const value = data[field];
    return value === undefined || value === null || value === '';
  });

  return {
    isValid: missingFields.length === 0,
    missingFields,
  };
};

/**
 * Validates MongoDB ObjectId format
 * @param {string} id - ID to validate
 * @returns {boolean} - True if valid ObjectId
 */
const isValidObjectId = (id) => {
  return /^[0-9a-fA-F]{24}$/.test(id);
};

/**
 * Validates bill participants array
 * @param {Array} participants - Array of participants
 * @returns {object} - { isValid: boolean, error: string }
 */
const validateBillParticipants = (participants) => {
  if (!Array.isArray(participants)) {
    return { isValid: false, error: 'Participants must be an array' };
  }

  if (participants.length === 0) {
    return { isValid: false, error: 'At least one participant is required' };
  }

  for (const participant of participants) {
    if (!participant.userId || !participant.email) {
      return { 
        isValid: false, 
        error: 'Each participant must have userId and email' 
      };
    }

    if (!isValidObjectId(participant.userId)) {
      return { 
        isValid: false, 
        error: `Invalid userId format: ${participant.userId}` 
      };
    }

    if (!isValidEmail(participant.email)) {
      return { 
        isValid: false, 
        error: `Invalid email format: ${participant.email}` 
      };
    }
  }

  return { isValid: true };
};

/**
 * Validates positive number
 * @param {*} value - Value to validate
 * @returns {boolean} - True if valid positive number
 */
const isPositiveNumber = (value) => {
  const num = parseFloat(value);
  return !isNaN(num) && num > 0;
};

/**
 * Sanitizes string input (removes HTML tags, scripts, and extra whitespace)
 * SECURITY: Prevents XSS attacks
 * @param {string} str - String to sanitize
 * @returns {string} - Sanitized string
 */
const sanitizeString = (str) => {
  if (typeof str !== 'string') return '';
  
  // Remove all HTML tags and script content
  let sanitized = str
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '') // Remove <script> tags
    .replace(/<[^>]+>/g, '') // Remove all HTML tags
    .replace(/javascript:/gi, '') // Remove javascript: protocol
    .replace(/on\w+\s*=\s*["'][^"']*["']/gi, '') // Remove inline event handlers
    .trim()
    .replace(/\s+/g, ' '); // Normalize whitespace
  
  // Additional security: HTML entity encoding for special characters
  sanitized = sanitized
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;')
    .replace(/\//g, '&#x2F;');
  
  return sanitized;
};

module.exports = {
  isValidEmail,
  isValidPassword,
  validateRequiredFields,
  isValidObjectId,
  validateBillParticipants,
  isPositiveNumber,
  sanitizeString,
};
