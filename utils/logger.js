/**
 * Logger Utility
 * Centralized logging with different levels and formatting
 */

const LOG_LEVELS = {
  ERROR: 'ERROR',
  WARN: 'WARN',
  INFO: 'INFO',
  DEBUG: 'DEBUG',
};

const LOG_COLORS = {
  ERROR: '\x1b[31m', // Red
  WARN: '\x1b[33m',  // Yellow
  INFO: '\x1b[36m',  // Cyan
  DEBUG: '\x1b[90m', // Gray
  RESET: '\x1b[0m',
};

/**
 * Format log message with timestamp and level
 */
function formatLog(level, message, data = null) {
  const timestamp = new Date().toISOString();
  const color = LOG_COLORS[level] || '';
  const reset = LOG_COLORS.RESET;
  
  let logMessage = `${color}[${timestamp}] [${level}]${reset} ${message}`;
  
  if (data) {
    if (typeof data === 'object') {
      logMessage += `\n${JSON.stringify(data, null, 2)}`;
    } else {
      logMessage += ` ${data}`;
    }
  }
  
  return logMessage;
}

/**
 * Log error messages
 */
function error(message, error = null) {
  const logMessage = formatLog(LOG_LEVELS.ERROR, message);
  console.error(logMessage);
  
  if (error) {
    if (error instanceof Error) {
      console.error(`  Stack: ${error.stack}`);
    } else if (typeof error === 'object') {
      console.error(`  Details:`, error);
    } else {
      console.error(`  Details: ${error}`);
    }
  }
}

/**
 * Log warning messages
 */
function warn(message, data = null) {
  const logMessage = formatLog(LOG_LEVELS.WARN, message, data);
  console.warn(logMessage);
}

/**
 * Log info messages
 */
function info(message, data = null) {
  const logMessage = formatLog(LOG_LEVELS.INFO, message, data);
  console.log(logMessage);
}

/**
 * Log debug messages (only in development)
 */
function debug(message, data = null) {
  if (process.env.NODE_ENV === 'development') {
    const logMessage = formatLog(LOG_LEVELS.DEBUG, message, data);
    console.log(logMessage);
  }
}

/**
 * Log API request
 */
function logRequest(req) {
  if (process.env.NODE_ENV === 'development') {
    const message = `${req.method} ${req.url}`;
    const data = {
      ip: req.ip,
      user: req.user ? req.user._id : 'Anonymous',
      body: req.method !== 'GET' ? req.body : undefined,
    };
    info(message, data);
  }
}

/**
 * Log API response
 */
function logResponse(req, res, statusCode, duration) {
  if (process.env.NODE_ENV === 'development') {
    const message = `${req.method} ${req.url} ${statusCode} - ${duration}ms`;
    
    if (statusCode >= 500) {
      error(message);
    } else if (statusCode >= 400) {
      warn(message);
    } else {
      info(message);
    }
  }
}

/**
 * Log database query
 */
function logQuery(collection, operation, query = null) {
  if (process.env.NODE_ENV === 'development') {
    const message = `DB: ${collection}.${operation}`;
    debug(message, query);
  }
}

/**
 * Log transaction
 */
function logTransaction(action, details = null) {
  info(`💰 Transaction: ${action}`, details);
}

/**
 * Log security event
 */
function logSecurity(event, details = null) {
  warn(`🔒 Security: ${event}`, details);
}

module.exports = {
  error,
  warn,
  info,
  debug,
  logRequest,
  logResponse,
  logQuery,
  logTransaction,
  logSecurity,
};
