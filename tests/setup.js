/**
 * Jest Test Setup
 * Loads environment variables before tests run
 */

require('dotenv').config();

// Set test environment variable if not set
if (!process.env.JWT_SECRET) {
  process.env.JWT_SECRET = 'test-jwt-secret-for-unit-tests-only';
}

// Suppress console logs during tests (optional)
global.console = {
  ...console,
  log: jest.fn(),
  debug: jest.fn(),
  info: jest.fn(),
  warn: jest.fn(),
  // Keep error logs for debugging
  error: console.error,
};
