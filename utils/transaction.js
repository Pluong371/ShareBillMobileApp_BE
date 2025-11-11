const mongoose = require("mongoose");

// Check if transactions are supported
let transactionsSupported = null;

/**
 * Check if MongoDB supports transactions
 * @returns {Promise<boolean>}
 */
async function checkTransactionSupport() {
  if (transactionsSupported !== null) {
    return transactionsSupported;
  }

  let session = null;
  try {
    session = await mongoose.startSession();

    try {
      // Start transaction
      await session.startTransaction();

      // Try to perform a simple read operation with the session
      // This will fail on standalone MongoDB when trying to use transaction numbers
      await mongoose.connection.db
        .collection("_transactionTest")
        .findOne({}, { session });

      // If we get here, transactions are supported
      await session.abortTransaction();
      transactionsSupported = true;
      console.log(
        "✅ MongoDB transactions are supported (replica set detected)"
      );
    } catch (txError) {
      // Transaction not supported (standalone MongoDB)
      transactionsSupported = false;
      console.log(
        "⚠️ MongoDB transactions not supported (standalone mode). Operations will run without transactions."
      );
      console.log("   Error:", txError.message);

      // Try to abort if transaction was started
      try {
        await session.abortTransaction();
      } catch (abortError) {
        // Ignore abort errors
      }
    }
  } catch (error) {
    // Session creation failed
    transactionsSupported = false;
    console.log(
      "⚠️ MongoDB transactions not supported (session creation failed). Operations will run without transactions."
    );
    console.log("   Error:", error.message);
  } finally {
    // Always end session if it was created
    if (session) {
      try {
        session.endSession();
      } catch (endError) {
        // Ignore session end errors
      }
    }
  }

  return transactionsSupported;
}

/**
 * Execute operations within a transaction (if supported)
 * Falls back to non-transactional execution on standalone MongoDB
 * @param {Function} operations - Async function containing operations to execute
 * @returns {Promise} - Result of the transaction
 */
async function withTransaction(operations) {
  const supported = await checkTransactionSupport();

  if (!supported) {
    // Run without transaction on standalone MongoDB
    console.log(
      "⚠️ Running operations without transaction (standalone MongoDB)"
    );
    return await operations(null);
  }

  // Run with transaction on replica set
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    // Execute operations with session
    const result = await operations(session);

    // Commit transaction
    await session.commitTransaction();

    return result;
  } catch (error) {
    // Rollback transaction on error
    await session.abortTransaction();
    console.error("❌ Transaction failed and was rolled back:", error);
    throw error;
  } finally {
    // End session
    session.endSession();
  }
}

/**
 * Execute operations with retry logic
 * Useful for handling transaction conflicts
 * @param {Function} operations - Async function to execute
 * @param {Number} maxRetries - Maximum number of retries (default: 3)
 * @returns {Promise} - Result of the operations
 */
async function withRetry(operations, maxRetries = 3) {
  let lastError;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await operations();
    } catch (error) {
      lastError = error;

      // Check if error is retryable (transaction conflict, etc.)
      if (
        error.hasErrorLabel &&
        error.hasErrorLabel("TransientTransactionError")
      ) {
        console.log(
          `⚠️ Transaction conflict, retrying (attempt ${attempt}/${maxRetries})`
        );

        // Exponential backoff
        await new Promise((resolve) =>
          setTimeout(resolve, Math.pow(2, attempt) * 100)
        );
        continue;
      }

      // Non-retryable error, throw immediately
      throw error;
    }
  }

  // All retries failed
  throw lastError;
}

/**
 * Execute transaction with retry logic
 * Combines both transaction and retry mechanisms
 * @param {Function} operations - Async function containing operations
 * @param {Number} maxRetries - Maximum number of retries
 * @returns {Promise} - Result of the transaction
 */
async function withTransactionAndRetry(operations, maxRetries = 3) {
  return withRetry(async () => {
    return withTransaction(operations);
  }, maxRetries);
}

module.exports = {
  withTransaction,
  withRetry,
  withTransactionAndRetry,
};
