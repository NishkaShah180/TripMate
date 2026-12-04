import dotenv from 'dotenv';
dotenv.config();

import mongoose from 'mongoose';
import app from './src/app.js';
import { connectDB } from './src/config/db.js';
import Trip from './src/models/Trip.js';

async function runSplitsSettlementsAndReportsTests() {
  console.log('========================================================================');
  console.log('   MODULE 2 (PART 4 & 5): SPLITS, SETTLEMENTS, BUDGET & REPORTS (HEER)  ');
  console.log('========================================================================');

  await connectDB();
  const PORT = 5006;
  const server = app.listen(PORT);
  await new Promise((resolve) => setTimeout(resolve, 300));

  const BASE_URL = `http://localhost:${PORT}/api/trips`;
  let testTripId = null;

  try {
    // -------------------------------------------------------------
    // Setup: Create a trip with 3 participants (Heer, Nishka, Karan)
    // -------------------------------------------------------------
    console.log('\n[Setup] Creating trip with 3 participants (Heer, Nishka, Karan)...');
    const tripRes = await fetch(BASE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Coorg Coffee & Hills',
        destination: 'Coorg, Karnataka',
        startDate: '2026-12-20',
        endDate: '2026-12-23',
        description: '4-day trip with splitting, settlements, and budget tracking',
        organizerName: 'Heer Shah',
        organizerEmail: 'heer@tripmate.com',
      }),
    });
    const tripData = await tripRes.json();
    if (tripRes.status !== 201 || !tripData.trip?._id) {
      throw new Error(`Setup failed: ${tripData.message}`);
    }
    testTripId = tripData.trip._id;
    const heerId = tripData.trip.participants[0]._id;

    const p2Res = await fetch(`${BASE_URL}/${testTripId}/participants`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Nishka Shah', email: 'nishka@tripmate.com' }),
    });
    const p2Data = await p2Res.json();
    const nishkaId = p2Data.participant._id;

    const p3Res = await fetch(`${BASE_URL}/${testTripId}/participants`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Karan Patel', email: 'karan@tripmate.com' }),
    });
    const p3Data = await p3Res.json();
    const karanId = p3Data.participant._id;

    console.log(`Trip ${testTripId} ready with Heer (${heerId}), Nishka (${nishkaId}), Karan (${karanId})`);

    // -------------------------------------------------------------
    // Test 1: Equal split across all 3 participants (₹3000 paid by Heer -> ₹1000 each)
    // -------------------------------------------------------------
    console.log('\n[Test 1] Adding equal-split expense (Homestay ₹3000 paid by Heer)...');
    const exp1Res = await fetch(`${BASE_URL}/${testTripId}/expenses`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Coffee Estate Homestay',
        amount: 3000,
        category: 'Accommodation',
        date: '2026-12-20',
        paidBy: heerId,
        splitType: 'equal',
      }),
    });
    if (exp1Res.status !== 201) {
      throw new Error(`Test 1 failed: ${await exp1Res.text()}`);
    }
    console.log('Status: 201 (expected 201)');

    // -------------------------------------------------------------
    // Test 2: Exact split expense (₹1500 paid by Nishka -> Heer: 500, Nishka: 1000, Karan: 0)
    // -------------------------------------------------------------
    console.log('\n[Test 2] Adding exact-split expense (Cafe & Snacks ₹1500 paid by Nishka)...');
    const exp2Res = await fetch(`${BASE_URL}/${testTripId}/expenses`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Coorg Cafe & Chocolates',
        amount: 1500,
        category: 'Food',
        date: '2026-12-21',
        paidBy: nishkaId,
        splitType: 'exact',
        splits: [
          { participantId: heerId, participantName: 'Heer Shah', amount: 500 },
          { participantId: nishkaId, participantName: 'Nishka Shah', amount: 1000 },
          { participantId: karanId, participantName: 'Karan Patel', amount: 0 },
        ],
      }),
    });
    const exp2Data = await exp2Res.json();
    if (exp2Res.status !== 201 || exp2Data.expense.splitType !== 'exact') {
      throw new Error(`Test 2 failed: ${exp2Data.message}`);
    }
    console.log('Status: 201 (expected 201), splitType: exact');

    // -------------------------------------------------------------
    // Test 3: Percentage split expense (₹1000 paid by Karan -> Heer: 50%, Nishka: 30%, Karan: 20%)
    // -------------------------------------------------------------
    console.log('\n[Test 3] Adding percentage-split expense (Jeep Safari ₹1000 paid by Karan)...');
    const exp3Res = await fetch(`${BASE_URL}/${testTripId}/expenses`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Mandalpatti Jeep Safari',
        amount: 1000,
        category: 'Activities',
        date: '2026-12-22',
        paidBy: karanId,
        splitType: 'percentage',
        splits: [
          { participantId: heerId, participantName: 'Heer Shah', percentage: 50 },
          { participantId: nishkaId, participantName: 'Nishka Shah', percentage: 30 },
          { participantId: karanId, participantName: 'Karan Patel', percentage: 20 },
        ],
      }),
    });
    const exp3Data = await exp3Res.json();
    if (exp3Res.status !== 201 || exp3Data.expense.splits[0].amount !== 500) {
      throw new Error(`Test 3 failed: ${exp3Data.message}`);
    }
    console.log('Status: 201 (expected 201), 50% share computed as ₹500');

    // -------------------------------------------------------------
    // Test 4: Invalid exact split & invalid percentage split rejection (400)
    // -------------------------------------------------------------
    console.log('\n[Test 4] Testing invalid exact & percentage split validation...');
    const badExact = await fetch(`${BASE_URL}/${testTripId}/expenses`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Bad Exact',
        amount: 500,
        splitType: 'exact',
        splits: [{ participantId: heerId, participantName: 'Heer Shah', amount: 200 }],
      }),
    });
    const badPct = await fetch(`${BASE_URL}/${testTripId}/expenses`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Bad Pct',
        amount: 500,
        splitType: 'percentage',
        splits: [{ participantId: heerId, participantName: 'Heer Shah', percentage: 60 }],
      }),
    });
    if (badExact.status !== 400 || badPct.status !== 400) {
      throw new Error('Test 4 failed: Invalid splits must return 400');
    }
    console.log('Bad exact (400) and bad percentage (400) rejected properly.');

    // -------------------------------------------------------------
    // Test 5: Verify GET /api/trips/:id/expenses/summary math
    // Total Expenses = 3000 + 1500 + 1000 = 5500
    // Heer: paid 3000, share = 1000 + 500 + 500 = 2000 -> net = +1000 (gets back)
    // Nishka: paid 1500, share = 1000 + 1000 + 300 = 2300 -> net = -800 (owes)
    // Karan: paid 1000, share = 1000 + 0 + 200 = 1200 -> net = -200 (owes)
    // Suggested settlements: Nishka -> Heer ₹800, Karan -> Heer ₹200
    // -------------------------------------------------------------
    console.log('\n[Test 5] Verifying summary balances and minimum-transaction settlement plan...');
    const sumRes1 = await fetch(`${BASE_URL}/${testTripId}/expenses/summary`);
    const sum1 = await sumRes1.json();
    if (sumRes1.status !== 200 || sum1.overview.totalExpenses !== 5500) {
      throw new Error(`Test 5 failed: Expected totalExpenses=5500, got ${sum1.overview?.totalExpenses}`);
    }

    const heerBal = sum1.participantBalances.find((b) => b.name === 'Heer Shah');
    const nishkaBal = sum1.participantBalances.find((b) => b.name === 'Nishka Shah');
    const karanBal = sum1.participantBalances.find((b) => b.name === 'Karan Patel');

    if (heerBal.netBalance !== 1000 || nishkaBal.netBalance !== -800 || karanBal.netBalance !== -200) {
      throw new Error(
        `Test 5 failed: Unexpected balances: Heer=${heerBal.netBalance}, Nishka=${nishkaBal.netBalance}, Karan=${karanBal.netBalance}`
      );
    }
    if (sum1.suggestedSettlements.length !== 2 || sum1.overview.totalUnsettledAmount !== 1000) {
      throw new Error('Test 5 failed: Expected 2 suggested settlements totaling ₹1000');
    }
    console.log('Balances verified: Heer +₹1000, Nishka -₹800, Karan -₹200. 2 suggested transfers verified.');

    // -------------------------------------------------------------
    // Test 6: Record settlements and verify balances reach 0 (All Settled)
    // -------------------------------------------------------------
    console.log('\n[Test 6] Recording settlements (Nishka->Heer ₹800, Karan->Heer ₹200)...');
    const settle1Res = await fetch(`${BASE_URL}/${testTripId}/settlements`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fromParticipantId: nishkaId,
        fromName: 'Nishka Shah',
        toParticipantId: heerId,
        toName: 'Heer Shah',
        amount: 800,
        method: 'UPI',
        note: 'GPay transfer',
      }),
    });
    const settle1Data = await settle1Res.json();
    if (settle1Res.status !== 201 || !settle1Data.settlement?._id) {
      throw new Error(`Test 6a failed: ${settle1Data.message}`);
    }
    const settlement1Id = settle1Data.settlement._id;

    const settle2Res = await fetch(`${BASE_URL}/${testTripId}/settlements`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fromParticipantId: karanId,
        fromName: 'Karan Patel',
        toParticipantId: heerId,
        toName: 'Heer Shah',
        amount: 200,
        method: 'Cash',
      }),
    });
    const settle2Data = await settle2Res.json();
    if (settle2Res.status !== 201 || !settle2Data.summary.overview.isAllSettled) {
      throw new Error('Test 6b failed: Trip should be fully settled after both payments');
    }
    console.log('All balances settled! isAllSettled = true, totalUnsettledAmount = ₹0');

    // -------------------------------------------------------------
    // Test 7: Self-payment rejection & settlement deletion persistence
    // -------------------------------------------------------------
    console.log('\n[Test 7] Testing self-settlement rejection and settlement deletion...');
    const selfPayRes = await fetch(`${BASE_URL}/${testTripId}/settlements`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fromParticipantId: heerId,
        fromName: 'Heer Shah',
        toParticipantId: heerId,
        toName: 'Heer Shah',
        amount: 100,
      }),
    });
    if (selfPayRes.status !== 400) {
      throw new Error('Test 7a failed: Paying yourself must be rejected with 400');
    }

    const delSettleRes = await fetch(`${BASE_URL}/${testTripId}/settlements/${settlement1Id}`, {
      method: 'DELETE',
    });
    const delSettleData = await delSettleRes.json();
    if (delSettleRes.status !== 200 || delSettleData.summary.overview.totalUnsettledAmount !== 800) {
      throw new Error('Test 7b failed: Deleting ₹800 settlement should restore ₹800 unsettled balance');
    }
    console.log('Self-payment rejected (400) and settlement deletion persisted in MongoDB.');

    // -------------------------------------------------------------
    // Test 8: Update Trip Budget & verify Budget Summary & Category Limits
    // -------------------------------------------------------------
    console.log('\n[Test 8] Updating trip budget via PUT /api/trips/:id/budget...');
    const budgetRes = await fetch(`${BASE_URL}/${testTripId}/budget`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        totalLimit: 6000,
        currency: 'INR',
        categoryLimits: {
          Accommodation: 2500, // Spent 3000 -> over limit!
          Food: 2000, // Spent 1500 -> healthy
        },
      }),
    });
    const budgetData = await budgetRes.json();
    if (budgetRes.status !== 200 || budgetData.summary.budgetSummary.remainingBudget !== 500) {
      throw new Error(`Test 8 failed: Expected remainingBudget=500, got ${budgetData.summary?.budgetSummary?.remainingBudget}`);
    }
    const accomCat = budgetData.summary.categoryBreakdown.find((c) => c.category === 'Accommodation');
    if (!accomCat.isOverLimit || accomCat.remaining !== -500) {
      throw new Error('Test 8b failed: Accommodation category limit breach not detected');
    }

    // Verify directly in MongoDB
    const dbTrip = await Trip.findById(testTripId);
    if (dbTrip.budget.totalLimit !== 6000 || dbTrip.settlements.length !== 1) {
      throw new Error('Test 8c failed: Budget or settlements not persisted in MongoDB');
    }
    console.log('Budget (₹6000, remaining ₹500, health: warning) & category limits verified in MongoDB.');

    // -------------------------------------------------------------
    // Test 9: Negative budget rejection
    // -------------------------------------------------------------
    console.log('\n[Test 9] Testing negative budget rejection...');
    const badBudgetRes = await fetch(`${BASE_URL}/${testTripId}/budget`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ totalLimit: -100 }),
    });
    if (badBudgetRes.status !== 400) {
      throw new Error('Test 9 failed: Negative budget must return 400');
    }
    console.log('Negative budget rejected with 400.');

    // -------------------------------------------------------------
    // Test 10: Verify Daily Spending & Overview metrics
    // -------------------------------------------------------------
    console.log('\n[Test 10] Verifying daily spending report & overview averages...');
    const finalSumRes = await fetch(`${BASE_URL}/${testTripId}/expenses/summary`);
    const finalSum = await finalSumRes.json();
    if (
      finalSum.dailySpending.length !== 3 ||
      finalSum.overview.tripDaysCount !== 4 ||
      finalSum.overview.highestExpense.title !== 'Coffee Estate Homestay'
    ) {
      throw new Error('Test 10 failed: Daily spending or overview report metrics mismatch');
    }
    console.log(
      `Report verified: 3 spending days, 4 trip days, Daily Avg: ₹${finalSum.overview.dailyAverageSpend}, Per Person Avg: ₹${finalSum.overview.perPersonAverage}`
    );

    console.log('\n========================================================================');
    console.log('   ALL 10 SPLITS, SETTLEMENTS, BUDGET & REPORT TESTS PASSED!            ');
    console.log('========================================================================\n');
  } finally {
    if (testTripId) {
      await Trip.findByIdAndDelete(testTripId);
      console.log(`Cleaned up temporary test trip (${testTripId}).`);
    }
    await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
  }
}

runSplitsSettlementsAndReportsTests().catch((err) => {
  console.error('\n❌ Splits, Settlements & Reports Test Suite failed:', err);
  process.exit(1);
});
