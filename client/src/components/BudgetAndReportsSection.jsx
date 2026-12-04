import React, { useState } from 'react';
import {
  PieChart,
  SlidersHorizontal,
  Download,
  FileBarChart2,
  Printer,
  AlertTriangle,
  CheckCircle2,
  TrendingUp,
  Calendar,
  X,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { updateTripBudget } from '../services/tripService';

const CATEGORIES = ['Food', 'Transport', 'Accommodation', 'Activities', 'Shopping', 'Other'];

const formatCurrency = (val) =>
  `₹${Number(val || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const formatDate = (dateStr) => {
  if (!dateStr || dateStr === 'Undated') return dateStr || '';
  return new Date(dateStr).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
};

const CATEGORY_COLORS = {
  Food: 'bg-amber-500',
  Transport: 'bg-blue-500',
  Accommodation: 'bg-purple-500',
  Activities: 'bg-emerald-500',
  Shopping: 'bg-rose-500',
  Other: 'bg-slate-500',
};

export default function BudgetAndReportsSection({
  trip,
  summary,
  onTripAndSummaryUpdated,
  onNotifySuccess,
}) {
  const [showBudgetModal, setShowBudgetModal] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [budgetForm, setBudgetForm] = useState({
    totalLimit: '',
    categoryLimits: {
      Food: '',
      Transport: '',
      Accommodation: '',
      Activities: '',
      Shopping: '',
      Other: '',
    },
  });
  const [budgetError, setBudgetError] = useState('');
  const [budgetSubmitting, setBudgetSubmitting] = useState(false);

  const overview = summary?.overview || {};
  const budgetSummary = summary?.budgetSummary || {};
  const categoryBreakdown = summary?.categoryBreakdown || [];
  const dailySpending = summary?.dailySpending || [];
  const participantBalances = summary?.participantBalances || [];
  const suggestedSettlements = summary?.suggestedSettlements || [];
  const expenses = trip?.expenses || [];

  const openBudgetModal = () => {
    setBudgetError('');
    setBudgetForm({
      totalLimit: budgetSummary.totalLimit > 0 ? String(budgetSummary.totalLimit) : '',
      categoryLimits: {
        Food: budgetSummary.categoryLimits?.Food > 0 ? String(budgetSummary.categoryLimits.Food) : '',
        Transport: budgetSummary.categoryLimits?.Transport > 0 ? String(budgetSummary.categoryLimits.Transport) : '',
        Accommodation: budgetSummary.categoryLimits?.Accommodation > 0 ? String(budgetSummary.categoryLimits.Accommodation) : '',
        Activities: budgetSummary.categoryLimits?.Activities > 0 ? String(budgetSummary.categoryLimits.Activities) : '',
        Shopping: budgetSummary.categoryLimits?.Shopping > 0 ? String(budgetSummary.categoryLimits.Shopping) : '',
        Other: budgetSummary.categoryLimits?.Other > 0 ? String(budgetSummary.categoryLimits.Other) : '',
      },
    });
    setShowBudgetModal(true);
  };

  const handleSaveBudget = async (e) => {
    e.preventDefault();
    setBudgetError('');

    const totalLimitVal = budgetForm.totalLimit === '' ? 0 : Number(budgetForm.totalLimit);
    if (isNaN(totalLimitVal) || totalLimitVal < 0) {
      setBudgetError('Total budget limit must be a non-negative number.');
      return;
    }

    const cleanedCategoryLimits = {};
    for (const cat of CATEGORIES) {
      const raw = budgetForm.categoryLimits[cat];
      const num = raw === '' ? 0 : Number(raw);
      if (isNaN(num) || num < 0) {
        setBudgetError(`Budget limit for ${cat} must be a non-negative number.`);
        return;
      }
      cleanedCategoryLimits[cat] = num;
    }

    setBudgetSubmitting(true);
    try {
      const res = await updateTripBudget(trip._id, {
        totalLimit: totalLimitVal,
        currency: 'INR',
        categoryLimits: cleanedCategoryLimits,
      });
      onTripAndSummaryUpdated(res.trip, res.summary);
      setShowBudgetModal(false);
      onNotifySuccess('Trip budget updated successfully.');
    } catch (err) {
      setBudgetError(err.message || 'Failed to update trip budget.');
    } finally {
      setBudgetSubmitting(false);
    }
  };

  const escapeCsv = (value) => {
    const str = String(value ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const handleExportCSV = () => {
    const lines = [];
    lines.push('TRIPMATE EXPENSE & BUDGET REPORT');
    lines.push(`Trip Name,${escapeCsv(trip.name)}`);
    lines.push(`Destination,${escapeCsv(trip.destination)}`);
    lines.push(`Dates,${escapeCsv(formatDate(trip.startDate))} - ${escapeCsv(formatDate(trip.endDate))}`);
    lines.push(`Total Spent,${overview.totalExpenses || 0}`);
    lines.push(`Budget Limit,${budgetSummary.totalLimit || 0}`);
    lines.push(`Per Person Average,${overview.perPersonAverage || 0}`);
    lines.push('');

    lines.push('CATEGORY SUMMARY');
    lines.push('Category,Items,Total Spent (INR),Share (%),Budget Limit (INR)');
    for (const cat of categoryBreakdown) {
      lines.push(
        [cat.category, cat.count, cat.totalAmount, `${cat.percentage}%`, cat.budgetLimit || 0]
          .map(escapeCsv)
          .join(',')
      );
    }
    lines.push('');

    lines.push('PARTICIPANT BALANCES');
    lines.push('Participant,Role,Paid (INR),Share (INR),Net Balance (INR),Status');
    for (const p of participantBalances) {
      lines.push(
        [p.name, p.role, p.totalPaid, p.totalShare, p.netBalance, p.status]
          .map(escapeCsv)
          .join(',')
      );
    }
    lines.push('');

    lines.push('ITEMIZED EXPENSES');
    lines.push('Date,Title,Category,Amount (INR),Paid By,Split Type,Notes');
    for (const exp of expenses) {
      lines.push(
        [
          formatDate(exp.date),
          exp.title,
          exp.category,
          exp.amount,
          exp.paidByName || 'Trip Member',
          exp.splitType || 'equal',
          exp.notes || '',
        ]
          .map(escapeCsv)
          .join(',')
      );
    }

    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const safeName = (trip.name || 'tripmate-report').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    link.href = url;
    link.download = `${safeName}-expense-report.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onNotifySuccess('Expense report downloaded as CSV.');
  };

  const maxDailySpend = dailySpending.reduce((max, d) => Math.max(max, d.totalAmount), 0);
  const progressBarPct = Math.min(100, budgetSummary.budgetUsedPercentage || 0);

  return (
    <div className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 p-6 sm:p-8 shadow-sm mb-8 transition-colors duration-200">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-slate-100 dark:border-slate-700">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <PieChart className="w-4 h-4" />
            </div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">
              Budget Summary &amp; Expense Reports
            </h2>
            {budgetSummary.budgetHealth === 'exceeded' && (
              <span className="inline-flex items-center gap-1 text-xs bg-rose-50 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 px-2.5 py-0.5 rounded-full font-semibold">
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Over Budget</span>
              </span>
            )}
            {budgetSummary.budgetHealth === 'warning' && (
              <span className="inline-flex items-center gap-1 text-xs bg-amber-50 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 px-2.5 py-0.5 rounded-full font-semibold">
                <span>Near Budget Limit</span>
              </span>
            )}
            {budgetSummary.budgetHealth === 'healthy' && (
              <span className="inline-flex items-center gap-1 text-xs bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 px-2.5 py-0.5 rounded-full font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>On Track</span>
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Monitor trip budget limits, analyze category &amp; daily spending trends, and export detailed expense reports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openBudgetModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>{budgetSummary.totalLimit > 0 ? 'Edit Budget' : 'Set Trip Budget'}</span>
          </button>
          <button
            type="button"
            onClick={handleExportCSV}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => setShowReportModal(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-brand-600 dark:hover:bg-brand-700 text-white text-xs font-semibold shadow-sm transition"
          >
            <FileBarChart2 className="w-3.5 h-3.5" />
            <span>Full Report</span>
          </button>
        </div>
      </div>

      {/* KPI Metrics Row */}
      <div className="pt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/40">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Total Trip Spend
          </span>
          <p className="text-xl font-extrabold text-slate-900 dark:text-white mt-1">
            {formatCurrency(overview.totalExpenses)}
          </p>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Across {overview.expenseCount || 0} {overview.expenseCount === 1 ? 'expense' : 'expenses'}
          </span>
        </div>

        <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/40">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            {budgetSummary.totalLimit > 0
              ? budgetSummary.isOverBudget
                ? 'Over Budget By'
                : 'Remaining Budget'
              : 'Trip Budget'}
          </span>
          {budgetSummary.totalLimit > 0 ? (
            <>
              <p
                className={`text-xl font-extrabold mt-1 ${
                  budgetSummary.isOverBudget
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {formatCurrency(Math.abs(budgetSummary.remainingBudget))}
              </p>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                of {formatCurrency(budgetSummary.totalLimit)} limit ({budgetSummary.budgetUsedPercentage}%)
              </span>
            </>
          ) : (
            <>
              <p className="text-sm font-semibold text-slate-500 dark:text-slate-400 mt-1.5">
                Not configured
              </p>
              <button
                type="button"
                onClick={openBudgetModal}
                className="text-[11px] font-semibold text-brand-600 dark:text-brand-400 hover:underline mt-0.5"
              >
                + Set target budget
              </button>
            </>
          )}
        </div>

        <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/40">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Avg. Per Participant
          </span>
          <p className="text-xl font-extrabold text-slate-900 dark:text-white mt-1">
            {formatCurrency(overview.perPersonAverage)}
          </p>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Split across {overview.participantCount || 0} {overview.participantCount === 1 ? 'person' : 'people'}
          </span>
        </div>

        <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/40">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Daily Average
          </span>
          <p className="text-xl font-extrabold text-slate-900 dark:text-white mt-1">
            {formatCurrency(overview.dailyAverageSpend)}
          </p>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Over {overview.tripDaysCount || 1} trip {overview.tripDaysCount === 1 ? 'day' : 'days'}
          </span>
        </div>
      </div>

      {/* Budget Progress Bar if Budget Set */}
      {budgetSummary.totalLimit > 0 && (
        <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/40 dark:bg-slate-900/30 mb-6">
          <div className="flex items-center justify-between text-xs font-semibold mb-2">
            <span className="text-slate-700 dark:text-slate-200">
              Overall Budget Utilization
            </span>
            <span
              className={
                budgetSummary.budgetHealth === 'exceeded'
                  ? 'text-rose-600 dark:text-rose-400'
                  : budgetSummary.budgetHealth === 'warning'
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-emerald-600 dark:text-emerald-400'
              }
            >
              {budgetSummary.budgetUsedPercentage}% used
            </span>
          </div>
          <div className="w-full h-3 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                budgetSummary.budgetHealth === 'exceeded'
                  ? 'bg-rose-500'
                  : budgetSummary.budgetHealth === 'warning'
                  ? 'bg-amber-500'
                  : 'bg-emerald-500'
              }`}
              style={{ width: `${progressBarPct}%` }}
            />
          </div>
        </div>
      )}

      {/* Breakdown Grid: Category Breakdown + Daily Spending Report */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Category Breakdown */}
        <div className="lg:col-span-7 p-5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/40 dark:bg-slate-900/30">
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 mb-4">
            <TrendingUp className="w-4 h-4 text-brand-600 dark:text-brand-400" />
            <span>Spending by Category</span>
          </h3>

          <div className="space-y-3.5">
            {categoryBreakdown.map((cat) => {
              const barColor = CATEGORY_COLORS[cat.category] || 'bg-slate-500';
              const hasLimit = cat.budgetLimit > 0;
              const limitPct = hasLimit
                ? Math.min(100, Math.round((cat.totalAmount / cat.budgetLimit) * 100))
                : cat.percentage;

              return (
                <div key={cat.category}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <div className="flex items-center gap-2">
                      <span className={`w-2.5 h-2.5 rounded-full ${barColor}`} />
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {cat.category}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        ({cat.count} {cat.count === 1 ? 'item' : 'items'})
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900 dark:text-white">
                        {formatCurrency(cat.totalAmount)}
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 w-12 text-right">
                        {cat.percentage}%
                      </span>
                    </div>
                  </div>
                  <div className="w-full h-2 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        cat.isOverLimit ? 'bg-rose-500' : barColor
                      } transition-all duration-300`}
                      style={{ width: `${cat.totalAmount > 0 ? Math.max(4, limitPct) : 0}%` }}
                    />
                  </div>
                  {hasLimit && (
                    <div className="flex justify-between text-[10px] mt-0.5">
                      <span className="text-slate-400">
                        Category Limit: {formatCurrency(cat.budgetLimit)}
                      </span>
                      <span className={cat.isOverLimit ? 'text-rose-500 font-semibold' : 'text-emerald-600 dark:text-emerald-400'}>
                        {cat.isOverLimit
                          ? `Over by ${formatCurrency(Math.abs(cat.remaining))}`
                          : `${formatCurrency(cat.remaining)} left`}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Daily Spending Trend + Highest Expense */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/40 dark:bg-slate-900/30 flex-1">
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 mb-4">
              <Calendar className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>Daily Spend Breakdown</span>
            </h3>

            {dailySpending.length === 0 ? (
              <p className="text-xs text-slate-400 dark:text-slate-500 italic">
                Record expenses to view daily expenditure patterns.
              </p>
            ) : (
              <div className="space-y-3 max-h-56 overflow-y-auto pr-1">
                {dailySpending.map((day) => {
                  const pct = maxDailySpend > 0 ? Math.round((day.totalAmount / maxDailySpend) * 100) : 0;
                  return (
                    <div key={day.date}>
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="font-medium text-slate-700 dark:text-slate-300">
                          {formatDate(day.date)}{' '}
                          <span className="text-[11px] text-slate-400">({day.count})</span>
                        </span>
                        <span className="font-bold text-slate-900 dark:text-white">
                          {formatCurrency(day.totalAmount)}
                        </span>
                      </div>
                      <div className="w-full h-2 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-brand-600 rounded-full"
                          style={{ width: `${Math.max(5, pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {overview.highestExpense && (
            <div className="p-4 rounded-2xl border border-amber-200/80 dark:border-amber-900/60 bg-amber-50/50 dark:bg-amber-950/20">
              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                Top Expense Item
              </span>
              <div className="flex items-center justify-between mt-1">
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    {overview.highestExpense.title}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {overview.highestExpense.category} &bull; Paid by {overview.highestExpense.paidByName}
                  </p>
                </div>
                <span className="text-sm font-extrabold text-amber-700 dark:text-amber-300">
                  {formatCurrency(overview.highestExpense.amount)}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Modal: Set / Edit Budget */}
      {showBudgetModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 dark:bg-slate-950/70 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 max-w-lg w-full p-6 shadow-2xl relative transition-colors duration-200 max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => setShowBudgetModal(false)}
              disabled={budgetSubmitting}
              className="absolute top-5 right-5 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 transition"
              title="Close"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 mb-1">
              <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <SlidersHorizontal className="w-4 h-4" />
              </div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                Configure Trip Budget
              </h3>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-5">
              Set an overall target budget and optional limits per spending category.
            </p>

            {budgetError && (
              <div className="mb-4 p-3 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-red-900 dark:text-red-200 flex items-center gap-2 text-xs">
                <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 flex-shrink-0" />
                <span>{budgetError}</span>
              </div>
            )}

            <form onSubmit={handleSaveBudget} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Total Trip Budget (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  placeholder="e.g. 25000 (leave 0 to clear)"
                  value={budgetForm.totalLimit}
                  onChange={(e) => setBudgetForm({ ...budgetForm, totalLimit: e.target.value })}
                  className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-100"
                  disabled={budgetSubmitting}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                  Optional Category Limits (₹)
                </label>
                <div className="grid grid-cols-2 gap-3">
                  {CATEGORIES.map((cat) => (
                    <div key={cat}>
                      <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                        {cat}
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        placeholder="No limit"
                        value={budgetForm.categoryLimits[cat]}
                        onChange={(e) =>
                          setBudgetForm({
                            ...budgetForm,
                            categoryLimits: {
                              ...budgetForm.categoryLimits,
                              [cat]: e.target.value,
                            },
                          })
                        }
                        className="w-full px-3 py-1.5 text-xs rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-100"
                        disabled={budgetSubmitting}
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowBudgetModal(false)}
                  disabled={budgetSubmitting}
                  className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={budgetSubmitting}
                  className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg transition shadow-sm disabled:opacity-60"
                >
                  {budgetSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save Budget</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Full Printable Expense Report */}
      {showReportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 dark:bg-slate-950/80 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 max-w-3xl w-full p-6 sm:p-8 shadow-2xl relative max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-700 mb-6 print:hidden">
              <div className="flex items-center gap-2">
                <FileBarChart2 className="w-5 h-5 text-brand-600 dark:text-brand-400" />
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  TripMate Expense &amp; Budget Report
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportCSV}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print / PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowReportModal(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Report Body */}
            <div className="space-y-6 text-xs text-slate-800 dark:text-slate-200">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50 dark:bg-slate-900/50 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
                <div>
                  <h4 className="text-base font-extrabold text-slate-900 dark:text-white">
                    {trip.name}
                  </h4>
                  <p className="text-slate-500 dark:text-slate-400">
                    {trip.destination} &bull; {formatDate(trip.startDate)} — {formatDate(trip.endDate)}
                  </p>
                </div>
                <div className="sm:text-right">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                    Total Expenditure
                  </span>
                  <span className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400">
                    {formatCurrency(overview.totalExpenses)}
                  </span>
                </div>
              </div>

              {/* Category Summary Table */}
              <div>
                <h5 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                  Category Breakdown
                </h5>
                <div className="overflow-x-auto border border-slate-200 dark:border-slate-700 rounded-xl">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-slate-50 dark:bg-slate-900/60 text-slate-600 dark:text-slate-300">
                      <tr>
                        <th className="py-2 px-3 font-semibold">Category</th>
                        <th className="py-2 px-3 font-semibold">Items</th>
                        <th className="py-2 px-3 font-semibold">Spent</th>
                        <th className="py-2 px-3 font-semibold">Share</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                      {categoryBreakdown
                        .filter((c) => c.count > 0 || c.budgetLimit > 0)
                        .map((c) => (
                          <tr key={c.category}>
                            <td className="py-2 px-3 font-medium">{c.category}</td>
                            <td className="py-2 px-3">{c.count}</td>
                            <td className="py-2 px-3 font-semibold">{formatCurrency(c.totalAmount)}</td>
                            <td className="py-2 px-3">{c.percentage}%</td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Participant Balances Table */}
              <div>
                <h5 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                  Participant Financial Summary
                </h5>
                <div className="overflow-x-auto border border-slate-200 dark:border-slate-700 rounded-xl">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-slate-50 dark:bg-slate-900/60 text-slate-600 dark:text-slate-300">
                      <tr>
                        <th className="py-2 px-3 font-semibold">Participant</th>
                        <th className="py-2 px-3 font-semibold">Paid</th>
                        <th className="py-2 px-3 font-semibold">Share</th>
                        <th className="py-2 px-3 font-semibold">Net Balance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                      {participantBalances.map((p) => (
                        <tr key={p.participantId || p.name}>
                          <td className="py-2 px-3 font-medium">{p.name}</td>
                          <td className="py-2 px-3">{formatCurrency(p.totalPaid)}</td>
                          <td className="py-2 px-3">{formatCurrency(p.totalShare)}</td>
                          <td
                            className={`py-2 px-3 font-bold ${
                              p.netBalance > 0
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : p.netBalance < 0
                                ? 'text-rose-600 dark:text-rose-400'
                                : ''
                            }`}
                          >
                            {p.netBalance > 0
                              ? `+${formatCurrency(p.netBalance)} (gets back)`
                              : p.netBalance < 0
                              ? `-${formatCurrency(Math.abs(p.netBalance))} (owes)`
                              : 'Settled'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Suggested Settlements */}
              {suggestedSettlements.length > 0 && (
                <div>
                  <h5 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                    Pending Settlements
                  </h5>
                  <ul className="space-y-1.5">
                    {suggestedSettlements.map((s, idx) => (
                      <li
                        key={idx}
                        className="px-3 py-2 rounded-lg bg-indigo-50/50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-900/50 flex justify-between"
                      >
                        <span>
                          <strong>{s.fromName}</strong> pays <strong>{s.toName}</strong>
                        </span>
                        <span className="font-bold">{formatCurrency(s.amount)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Itemized Ledger */}
              <div>
                <h5 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                  Itemized Expense Ledger ({expenses.length})
                </h5>
                {expenses.length === 0 ? (
                  <p className="text-slate-400 italic">No expenses recorded.</p>
                ) : (
                  <div className="overflow-x-auto border border-slate-200 dark:border-slate-700 rounded-xl">
                    <table className="w-full text-left border-collapse">
                      <thead className="bg-slate-50 dark:bg-slate-900/60 text-slate-600 dark:text-slate-300">
                        <tr>
                          <th className="py-2 px-3 font-semibold">Date</th>
                          <th className="py-2 px-3 font-semibold">Title</th>
                          <th className="py-2 px-3 font-semibold">Category</th>
                          <th className="py-2 px-3 font-semibold">Paid By</th>
                          <th className="py-2 px-3 font-semibold">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                        {expenses.map((e) => (
                          <tr key={e._id}>
                            <td className="py-2 px-3 whitespace-nowrap">{formatDate(e.date)}</td>
                            <td className="py-2 px-3 font-medium">{e.title}</td>
                            <td className="py-2 px-3">{e.category}</td>
                            <td className="py-2 px-3">{e.paidByName || 'Trip Member'}</td>
                            <td className="py-2 px-3 font-bold">{formatCurrency(e.amount)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
