/**
 * Expense Splitting, Settlement Calculation, and Budget Report Engine
 * Module 2 (Part 4 & 5) — Heer Shah
 */

export const EXPENSE_CATEGORIES = [
  'Food',
  'Transport',
  'Accommodation',
  'Activities',
  'Shopping',
  'Other',
];

const toCents = (val) => Math.round((Number(val) || 0) * 100);
const fromCents = (cents) => Math.round(cents) / 100;

/**
 * Distributes an integer cent total equally among N items so the sum matches exactly.
 */
export function distributeEqualCents(totalCents, count) {
  if (count <= 0) return [];
  const base = Math.floor(totalCents / count);
  const remainder = totalCents - base * count;
  return Array.from({ length: count }, (_, idx) => base + (idx < remainder ? 1 : 0));
}

/**
 * Validates and normalizes expense splits for an expense amount.
 * Supports: 'equal', 'exact', 'percentage'.
 *
 * @param {Object} params
 * @param {number} params.amount - Positive total expense amount
 * @param {string} [params.splitType='equal']
 * @param {Array} [params.rawSplits=[]]
 * @param {Array} [params.participants=[]] - Trip participants array
 * @returns {{ error?: string, splitType: string, splits: Array }}
 */
export function buildAndValidateSplits({
  amount,
  splitType = 'equal',
  rawSplits = [],
  participants = [],
}) {
  const validSplitTypes = ['equal', 'exact', 'percentage'];
  const normalizedType = String(splitType || 'equal').trim().toLowerCase();

  if (!validSplitTypes.includes(normalizedType)) {
    return { error: `Split type must be one of: ${validSplitTypes.join(', ')}` };
  }

  const totalCents = toCents(amount);

  // Helper to resolve a split target against trip participants
  const resolveTarget = (item) => {
    const idStr = item?.participantId ? String(item.participantId) : null;
    const matched = idStr
      ? participants.find((p) => String(p._id) === idStr)
      : item?.participantName
      ? participants.find(
          (p) => p.name.trim().toLowerCase() === String(item.participantName).trim().toLowerCase()
        )
      : null;

    return {
      participantId: matched ? matched._id : item?.participantId || null,
      participantName: matched
        ? matched.name
        : String(item?.participantName || '').trim(),
    };
  };

  if (normalizedType === 'equal') {
    // If explicit subset provided, split equally among them; otherwise default to empty (all current participants)
    if (!Array.isArray(rawSplits) || rawSplits.length === 0) {
      return { splitType: 'equal', splits: [] };
    }

    const targets = [];
    const seenKeys = new Set();
    for (const item of rawSplits) {
      const target = resolveTarget(item);
      if (!target.participantName) {
        return { error: 'Each split participant must have a valid name or participant ID' };
      }
      const key = target.participantId
        ? `id:${target.participantId}`
        : `name:${target.participantName.toLowerCase()}`;
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        targets.push(target);
      }
    }

    if (targets.length === 0) {
      return { error: 'At least one participant must be included in the split' };
    }

    const shares = distributeEqualCents(totalCents, targets.length);
    const splits = targets.map((target, idx) => ({
      participantId: target.participantId,
      participantName: target.participantName,
      amount: fromCents(shares[idx]),
      percentage: Math.round((10000 / targets.length)) / 100,
    }));

    return { splitType: 'equal', splits };
  }

  if (normalizedType === 'exact') {
    if (!Array.isArray(rawSplits) || rawSplits.length === 0) {
      return { error: 'Exact splits require at least one participant split entry' };
    }

    const splits = [];
    let sumCents = 0;

    for (const item of rawSplits) {
      const target = resolveTarget(item);
      if (!target.participantName) {
        return { error: 'Each split participant must have a valid name or participant ID' };
      }
      const shareNum = Number(item.amount);
      if (isNaN(shareNum) || shareNum < 0) {
        return { error: `Invalid split amount for ${target.participantName}` };
      }
      const shareCents = toCents(shareNum);
      sumCents += shareCents;
      splits.push({
        participantId: target.participantId,
        participantName: target.participantName,
        amount: fromCents(shareCents),
        percentage: totalCents > 0 ? Math.round((shareCents / totalCents) * 10000) / 100 : 0,
      });
    }

    if (Math.abs(sumCents - totalCents) > 1) {
      return {
        error: `Exact split amounts (₹${fromCents(sumCents).toFixed(2)}) must equal the total expense (₹${fromCents(totalCents).toFixed(2)})`,
      };
    }

    // Absorb 1 cent rounding difference into the first non-zero split if needed
    if (sumCents !== totalCents && splits.length > 0) {
      const diff = totalCents - sumCents;
      const firstNonZero = splits.find((s) => toCents(s.amount) + diff >= 0) || splits[0];
      firstNonZero.amount = fromCents(toCents(firstNonZero.amount) + diff);
    }

    return { splitType: 'exact', splits };
  }

  // normalizedType === 'percentage'
  if (!Array.isArray(rawSplits) || rawSplits.length === 0) {
    return { error: 'Percentage splits require at least one participant split entry' };
  }

  let totalPct = 0;
  const parsed = [];
  for (const item of rawSplits) {
    const target = resolveTarget(item);
    if (!target.participantName) {
      return { error: 'Each split participant must have a valid name or participant ID' };
    }
    const pct = Number(item.percentage);
    if (isNaN(pct) || pct < 0 || pct > 100) {
      return { error: `Invalid split percentage for ${target.participantName}` };
    }
    totalPct += pct;
    parsed.push({ target, pct });
  }

  if (Math.abs(totalPct - 100) > 0.05) {
    return {
      error: `Split percentages must add up to 100% (currently ${totalPct.toFixed(2)}%)`,
    };
  }

  // Compute exact cent shares with largest-remainder rounding to match totalCents
  const rawCents = parsed.map((entry) => (totalCents * entry.pct) / 100);
  const floored = rawCents.map((c) => Math.floor(c));
  let remainderCents = totalCents - floored.reduce((a, b) => a + b, 0);
  const indexedRemainders = rawCents
    .map((c, idx) => ({ idx, frac: c - floored[idx] }))
    .sort((a, b) => b.frac - a.frac);

  for (let i = 0; i < remainderCents; i++) {
    floored[indexedRemainders[i % indexedRemainders.length].idx] += 1;
  }

  const splits = parsed.map((entry, idx) => ({
    participantId: entry.target.participantId,
    participantName: entry.target.participantName,
    amount: fromCents(floored[idx]),
    percentage: Math.round(entry.pct * 100) / 100,
  }));

  return { splitType: 'percentage', splits };
}

/**
 * Computes complete expense splitting, participant balances, minimal settlement plan,
 * budget progress, category breakdown, and daily spending report for a Trip document.
 */
export function calculateTripFinancials(trip) {
  const participants = trip?.participants || [];
  const expenses = trip?.expenses || [];
  const recordedSettlements = trip?.settlements || [];
  const budget = trip?.budget || {};

  // Build ledger keyed by participant ID or normalized lowercase name
  const ledgerMap = new Map();
  const nameToKey = new Map();

  const ensureLedgerEntry = ({ participantId, name, email = '', role = 'member' }) => {
    const idStr = participantId ? String(participantId) : null;
    const cleanName = String(name || '').trim() || 'Trip Member';
    const lowerName = cleanName.toLowerCase();

    let key = idStr && ledgerMap.has(`id:${idStr}`) ? `id:${idStr}` : null;
    if (!key && nameToKey.has(lowerName)) {
      key = nameToKey.get(lowerName);
    }
    if (!key) {
      key = idStr ? `id:${idStr}` : `name:${lowerName}`;
      ledgerMap.set(key, {
        participantId: idStr,
        name: cleanName,
        email,
        role,
        paidCents: 0,
        shareCents: 0,
        settlementsPaidCents: 0,
        settlementsReceivedCents: 0,
        expensePaidCount: 0,
      });
      nameToKey.set(lowerName, key);
    }
    return ledgerMap.get(key);
  };

  // Seed ledger with all current trip participants first
  for (const p of participants) {
    ensureLedgerEntry({
      participantId: p._id,
      name: p.name,
      email: p.email || '',
      role: p.role || 'member',
    });
  }

  // Category & daily accumulators
  const categoryStats = new Map();
  for (const cat of EXPENSE_CATEGORIES) {
    categoryStats.set(cat, { category: cat, cents: 0, count: 0 });
  }
  const dailyMap = new Map();

  let totalExpenseCents = 0;
  let highestExpense = null;

  // Process every expense
  for (const exp of expenses) {
    const expCents = toCents(exp.amount);
    totalExpenseCents += expCents;

    if (!highestExpense || expCents > toCents(highestExpense.amount)) {
      highestExpense = {
        _id: exp._id,
        title: exp.title,
        amount: fromCents(expCents),
        category: exp.category || 'Other',
        date: exp.date,
        paidByName: exp.paidByName || 'Trip Member',
      };
    }

    // Category aggregation
    const catKey = EXPENSE_CATEGORIES.includes(exp.category) ? exp.category : 'Other';
    const catEntry = categoryStats.get(catKey);
    catEntry.cents += expCents;
    catEntry.count += 1;

    // Daily aggregation
    const dateKey = exp.date ? new Date(exp.date).toISOString().slice(0, 10) : 'Undated';
    if (!dailyMap.has(dateKey)) {
      dailyMap.set(dateKey, { date: dateKey, cents: 0, count: 0 });
    }
    const dayEntry = dailyMap.get(dateKey);
    dayEntry.cents += expCents;
    dayEntry.count += 1;

    // Credit payer
    const payerEntry = ensureLedgerEntry({
      participantId: exp.paidBy,
      name: exp.paidByName || participants[0]?.name || 'Trip Member',
    });
    payerEntry.paidCents += expCents;
    payerEntry.expensePaidCount += 1;

    // Debit split shares
    if (Array.isArray(exp.splits) && exp.splits.length > 0) {
      let splitSumCents = 0;
      const resolvedSplits = exp.splits.map((s) => {
        const sc = toCents(s.amount);
        splitSumCents += sc;
        return {
          entry: ensureLedgerEntry({
            participantId: s.participantId,
            name: s.participantName,
          }),
          cents: sc,
        };
      });

      // Handle any legacy mismatch defensively
      const diff = expCents - splitSumCents;
      if (diff !== 0 && resolvedSplits.length > 0) {
        resolvedSplits[0].cents += diff;
      }

      for (const item of resolvedSplits) {
        item.entry.shareCents += item.cents;
      }
    } else if (participants.length > 0) {
      // Default equal split across all trip participants
      const equalShares = distributeEqualCents(expCents, participants.length);
      participants.forEach((p, idx) => {
        const entry = ensureLedgerEntry({
          participantId: p._id,
          name: p.name,
        });
        entry.shareCents += equalShares[idx];
      });
    } else {
      // No participants on trip: attribute share to payer
      payerEntry.shareCents += expCents;
    }
  }

  // Process recorded settlements
  for (const s of recordedSettlements) {
    const settleCents = toCents(s.amount);
    if (settleCents <= 0) continue;

    const fromEntry = ensureLedgerEntry({
      participantId: s.fromParticipantId,
      name: s.fromName,
    });
    const toEntry = ensureLedgerEntry({
      participantId: s.toParticipantId,
      name: s.toName,
    });

    fromEntry.settlementsPaidCents += settleCents;
    toEntry.settlementsReceivedCents += settleCents;
  }

  // Compute net balances
  const participantBalances = [];
  const creditors = [];
  const debtors = [];

  for (const item of ledgerMap.values()) {
    const netCents =
      item.paidCents -
      item.shareCents +
      item.settlementsPaidCents -
      item.settlementsReceivedCents;

    let status = 'settled';
    if (netCents > 0) status = 'owed';
    else if (netCents < 0) status = 'owes';

    participantBalances.push({
      participantId: item.participantId,
      name: item.name,
      email: item.email,
      role: item.role,
      totalPaid: fromCents(item.paidCents),
      totalShare: fromCents(item.shareCents),
      settlementsPaid: fromCents(item.settlementsPaidCents),
      settlementsReceived: fromCents(item.settlementsReceivedCents),
      netBalance: fromCents(netCents),
      expensePaidCount: item.expensePaidCount,
      status,
    });

    if (netCents > 0) {
      creditors.push({
        participantId: item.participantId,
        name: item.name,
        cents: netCents,
      });
    } else if (netCents < 0) {
      debtors.push({
        participantId: item.participantId,
        name: item.name,
        cents: Math.abs(netCents),
      });
    }
  }

  // Greedy minimum-transaction settlement matching
  creditors.sort((a, b) => b.cents - a.cents);
  debtors.sort((a, b) => b.cents - a.cents);

  const suggestedSettlements = [];
  let dIdx = 0;
  let cIdx = 0;

  while (dIdx < debtors.length && cIdx < creditors.length) {
    const debtor = debtors[dIdx];
    const creditor = creditors[cIdx];
    const transferCents = Math.min(debtor.cents, creditor.cents);

    if (transferCents > 0) {
      suggestedSettlements.push({
        fromParticipantId: debtor.participantId,
        fromName: debtor.name,
        toParticipantId: creditor.participantId,
        toName: creditor.name,
        amount: fromCents(transferCents),
      });
    }

    debtor.cents -= transferCents;
    creditor.cents -= transferCents;

    if (debtor.cents === 0) dIdx++;
    if (creditor.cents === 0) cIdx++;
  }

  const totalExpenses = fromCents(totalExpenseCents);
  const totalLimit = Number(budget?.totalLimit) || 0;
  const categoryLimits = budget?.categoryLimits || {};

  const categoryBreakdown = Array.from(categoryStats.values()).map((cat) => {
    const amount = fromCents(cat.cents);
    const limit = Number(categoryLimits?.[cat.category]) || 0;
    const pctOfSpend =
      totalExpenseCents > 0 ? Math.round((cat.cents / totalExpenseCents) * 1000) / 10 : 0;
    return {
      category: cat.category,
      totalAmount: amount,
      count: cat.count,
      percentage: pctOfSpend,
      budgetLimit: limit,
      remaining: limit > 0 ? fromCents(toCents(limit) - cat.cents) : 0,
      isOverLimit: limit > 0 && cat.cents > toCents(limit),
    };
  });

  const dailySpending = Array.from(dailyMap.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((d) => ({
      date: d.date,
      totalAmount: fromCents(d.cents),
      count: d.count,
    }));

  // Compute trip duration days (minimum 1)
  let tripDaysCount = 1;
  if (trip?.startDate && trip?.endDate) {
    const s = new Date(trip.startDate);
    const e = new Date(trip.endDate);
    if (!isNaN(s.getTime()) && !isNaN(e.getTime())) {
      const diffDays = Math.ceil((e - s) / (1000 * 60 * 60 * 24)) + 1;
      tripDaysCount = diffDays > 0 ? diffDays : 1;
    }
  }

  const remainingBudget = totalLimit > 0 ? fromCents(toCents(totalLimit) - totalExpenseCents) : 0;
  const budgetUsedPercentage =
    totalLimit > 0 ? Math.round((totalExpenses / totalLimit) * 1000) / 10 : 0;

  let budgetHealth = 'unset';
  if (totalLimit > 0) {
    if (budgetUsedPercentage > 100) budgetHealth = 'exceeded';
    else if (budgetUsedPercentage >= 80) budgetHealth = 'warning';
    else budgetHealth = 'healthy';
  }

  const totalUnsettledAmount = fromCents(
    suggestedSettlements.reduce((sum, s) => sum + toCents(s.amount), 0)
  );
  const totalSettledAmount = fromCents(
    recordedSettlements.reduce((sum, s) => sum + toCents(s.amount), 0)
  );

  return {
    overview: {
      totalExpenses,
      expenseCount: expenses.length,
      participantCount: participants.length,
      perPersonAverage:
        participants.length > 0
          ? fromCents(Math.round(totalExpenseCents / participants.length))
          : totalExpenses,
      tripDaysCount,
      dailyAverageSpend: fromCents(Math.round(totalExpenseCents / tripDaysCount)),
      highestExpense,
      totalSettledAmount,
      totalUnsettledAmount,
      isAllSettled: suggestedSettlements.length === 0,
    },
    budgetSummary: {
      totalLimit,
      currency: budget?.currency || 'INR',
      totalSpent: totalExpenses,
      remainingBudget,
      budgetUsedPercentage,
      isOverBudget: totalLimit > 0 && totalExpenses > totalLimit,
      budgetHealth,
      categoryLimits: {
        Food: Number(categoryLimits?.Food) || 0,
        Transport: Number(categoryLimits?.Transport) || 0,
        Accommodation: Number(categoryLimits?.Accommodation) || 0,
        Activities: Number(categoryLimits?.Activities) || 0,
        Shopping: Number(categoryLimits?.Shopping) || 0,
        Other: Number(categoryLimits?.Other) || 0,
      },
    },
    categoryBreakdown,
    dailySpending,
    participantBalances,
    suggestedSettlements,
    recordedSettlements: [...recordedSettlements].sort(
      (a, b) => new Date(b.settledAt || 0) - new Date(a.settledAt || 0)
    ),
  };
}
