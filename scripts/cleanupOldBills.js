const mongoose = require('mongoose');
require('dotenv').config();

const Bill = require('../models/Bill');

/**
 * This script handles old bills that have null eventId or paidBy
 * Options:
 * 1. Delete them (recommended if they're orphaned)
 * 2. Update them with placeholder values
 */

const cleanupOldBills = async () => {
  try {
    console.log('Connecting to MongoDB...');
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('Connected to MongoDB\n');

    console.log('=== Checking for bills with null eventId or paidBy ===\n');

    // Find bills with null eventId or paidBy
    const problematicBills = await Bill.find({
      $or: [
        { eventId: null },
        { paidBy: null }
      ]
    }).lean();

    console.log(`Found ${problematicBills.length} bills with null fields:`);
    
    if (problematicBills.length === 0) {
      console.log('✅ All bills have eventId and paidBy. No cleanup needed!');
      await mongoose.disconnect();
      return;
    }

    problematicBills.forEach((bill, index) => {
      console.log(`\nBill ${index + 1}:`);
      console.log(`  ID: ${bill._id}`);
      console.log(`  Title: ${bill.title}`);
      console.log(`  EventID: ${bill.eventId || 'NULL'}`);
      console.log(`  PaidBy: ${bill.paidBy || 'NULL'}`);
      console.log(`  CreatorID: ${bill.creatorId}`);
      console.log(`  Created: ${bill.createdAt}`);
    });

    console.log('\n=== RECOMMENDATION ===');
    console.log('These bills cannot be properly displayed in the app because:');
    console.log('1. Without eventId - cannot show in event detail screen');
    console.log('2. Without paidBy - balance calculation will be incorrect');
    console.log('\nOptions:');
    console.log('A) DELETE these bills (recommended if orphaned)');
    console.log('B) Keep them but they will show eventId/paidBy as null');
    console.log('\nTo DELETE, run: node scripts/cleanupOldBills.js --delete');

    // Check if --delete flag is provided
    if (process.argv.includes('--delete')) {
      console.log('\n=== DELETING OLD BILLS ===');
      const result = await Bill.deleteMany({
        $or: [
          { eventId: null },
          { paidBy: null }
        ]
      });
      console.log(`✅ Deleted ${result.deletedCount} bills`);
    } else {
      console.log('\n⚠️  No action taken. Bills remain in database.');
      console.log('   They will appear in API with eventId/paidBy as null.');
    }

    await mongoose.disconnect();
    console.log('\n✅ Cleanup completed');
  } catch (error) {
    console.error('❌ Cleanup failed:', error);
    process.exit(1);
  }
};

// Run cleanup
cleanupOldBills();
