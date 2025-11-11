const mongoose = require('mongoose');
require('dotenv').config();

const Bill = require('../models/Bill');

const migrateBills = async () => {
  try {
    console.log('Connecting to MongoDB...');
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('Connected to MongoDB');

    console.log('\n=== Starting Bill Migration ===\n');

    const bills = await Bill.find({}).lean();
    console.log(`Found ${bills.length} bills to migrate`);

    if (bills.length === 0) {
      console.log('No bills to migrate');
      await mongoose.disconnect();
      return;
    }

    let updated = 0;
    let skipped = 0;
    let errors = 0;

    for (const bill of bills) {
      try {
        const updates = {};
        let needsUpdate = false;

        // Add paidBy field (default to creatorId if not exists)
        if (!bill.paidBy) {
          updates.paidBy = bill.creatorId;
          needsUpdate = true;
          console.log(`  Bill ${bill._id}: Adding paidBy = ${bill.creatorId}`);
        }

        // Add eventId field (set to null if not exists - will need manual fix)
        if (!bill.eventId) {
          // Try to find eventId from bill's context or set to null
          // NOTE: You may need to manually update these bills with correct eventId
          updates.eventId = null;
          needsUpdate = true;
          console.log(`  Bill ${bill._id}: Adding eventId = null (NEEDS MANUAL UPDATE)`);
        }

        if (needsUpdate) {
          await Bill.updateOne({ _id: bill._id }, { $set: updates });
          updated++;
        } else {
          skipped++;
        }
      } catch (error) {
        console.error(`  Error migrating bill ${bill._id}:`, error.message);
        errors++;
      }
    }

    console.log('\n=== Migration Summary ===');
    console.log(`Total bills: ${bills.length}`);
    console.log(`Updated: ${updated}`);
    console.log(`Skipped: ${skipped}`);
    console.log(`Errors: ${errors}`);

    if (updated > 0) {
      console.log('\n⚠️  IMPORTANT: Some bills have eventId = null');
      console.log('   Please manually update these bills with correct eventId values');
      console.log('   or delete them if they are orphaned bills.');
    }

    console.log('\n✅ Migration completed');

    await mongoose.disconnect();
    console.log('Disconnected from MongoDB');
  } catch (error) {
    console.error('Migration failed:', error);
    process.exit(1);
  }
};

// Run migration
migrateBills();
