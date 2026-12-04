import React, { useState } from 'react';
import {
  Scale,
  ArrowRight,
  CheckCircle2,
  HandCoins,
  History,
  Trash2,
  X,
  AlertCircle,
  Loader2,
  Users,
  Wallet,
} from 'lucide-react';
import { recordSettlement, deleteSettlement } from '../services/tripService';

const PAYMENT_METHODS = ['UPI', 'Cash', 'Bank Transfer', 'Card', 'Other'];

const formatCurrency = (val) =>
  `₹${Number(val || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const formatDate = (dateStr) => {
  if (!dateStr) return '';
  return new Date(dateStr).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
};

export default function ExpenseSplitsAndSettlements({
  trip,
  summary,
  onTripAndSummaryUpdated,
  onNotifySuccess,
  onNotifyError,
}) {
  const [showSettleModal, setShowSettleModal] = useState(false);
  const [settleForm, setSettleForm] = useState({
    fromParticipantId: '',
    fromName: '',
    toParticipantId: '',
    toName: '',
    amount: '',
    method: 'UPI',
    note: '',
  });
  const [settleError, setSettleError] = useState('');
  const [settleSubmitting, setSettleSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  const participantBalances = summary?.participantBalances || [];
  const suggestedSettlements = summary?.suggestedSettlements || [];
  const recordedSettlements = summary?.recordedSettlements || [];
  const participants = trip?.participants || [];

  const openSettleModal = (suggestion = null) => {
    setSettleError('');
    if (suggestion) {
      setSettleForm({
        fromParticipantId: suggestion.fromParticipantId || '',
        fromName: suggestion.fromName || '',
        toParticipantId: suggestion.toParticipantId || '',
        toName: suggestion.toName || '',
        amount: String(suggestion.amount || ''),
        method: 'UPI',
        note: 'Trip expense settlement',
      });
    } else {
      const debtor = participantBalances.find((b) => b.netBalance < 0);
      const creditor = participantBalances.find((b) => b.netBalance > 0);
      setSettleForm({
        fromParticipantId: debtor?.participantId || participants[0]?._id || '',
        fromName: debtor?.name || participants[0]?.name || '',
        toParticipantId: creditor?.participantId || participants[1]?._id || '',
        toName: creditor?.name || participants[1]?.name || '',
        amount: debtor ? String(Math.abs(debtor.netBalance).toFixed(2)) : '',
        method: 'UPI',
        note: '',
      });
    }
    setShowSettleModal(true);
  };

  const handleRecordSettlement = async (e) => {
    e.preventDefault();
    setSettleError('');

    const parsedAmount = Number(settleForm.amount);
    if (!settleForm.fromName.trim() || !settleForm.toName.trim()) {
      setSettleError('Both payer and recipient must be selected.');
      return;
    }
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      setSettleError('Settlement amount must be greater than 0.');
      return;
    }

    setSettleSubmitting(true);
    try {
      const res = await recordSettlement(trip._id, {
        fromParticipantId: settleForm.fromParticipantId || null,
        fromName: settleForm.fromName.trim(),
        toParticipantId: settleForm.toParticipantId || null,
        toName: settleForm.toName.trim(),
        amount: parsedAmount,
        method: settleForm.method,
        note: settleForm.note.trim(),
      });
      onTripAndSummaryUpdated(res.trip, res.summary);
      setShowSettleModal(false);
      onNotifySuccess(res.message || 'Settlement recorded successfully.');
    } catch (err) {
      setSettleError(err.message || 'Failed to record settlement.');
    } finally {
      setSettleSubmitting(false);
    }
  };

  const handleDeleteSettlement = async (settlementId) => {
    setDeletingId(settlementId);
    try {
      const res = await deleteSettlement(trip._id, settlementId);
      onTripAndSummaryUpdated(res.trip, res.summary);
      onNotifySuccess('Settlement record removed.');
    } catch (err) {
      onNotifyError(err.message || 'Failed to remove settlement.');
    } finally {
      setDeletingId(null);
    }
  };

  // All known participants/names for dropdown selection
  const ledgerPeople = participantBalances.length > 0
    ? participantBalances
    : participants.map((p) => ({ participantId: p._id, name: p.name }));

  return (
    <div className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 p-6 sm:p-8 shadow-sm mb-8 transition-colors duration-200">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-100 dark:border-slate-700">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/70 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <Scale className="w-4 h-4" />
            </div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">
              Expense Splits &amp; Settlement Plan
            </h2>
            {summary?.overview?.isAllSettled ? (
              <span className="inline-flex items-center gap-1 text-xs bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 px-2.5 py-0.5 rounded-full font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>All Settled</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-xs bg-amber-50 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 px-2.5 py-0.5 rounded-full font-semibold">
                <span>
                  {suggestedSettlements.length} {suggestedSettlements.length === 1 ? 'transfer' : 'transfers'} pending ({formatCurrency(summary?.overview?.totalUnsettledAmount)})
                </span>
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Automatic participant balance ledger, minimum-transaction debt simplification, and payment tracking persisted in MongoDB.
          </p>
        </div>

        {ledgerPeople.length >= 2 && (
          <button
            type="button"
            onClick={() => openSettleModal(null)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-sm transition"
          >
            <HandCoins className="w-4 h-4" />
            <span>Record Settlement</span>
          </button>
        )}
      </div>

      {/* Content Grid: Left = Participant Balances, Right = Suggested & Recorded Settlements */}
      <div className="pt-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Participant Net Balance Ledger */}
        <div className="lg:col-span-6 space-y-3">
          <div className="flex items-center justify-between mb-1">
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <Users className="w-4 h-4 text-brand-600 dark:text-brand-400" />
              <span>Participant Balances</span>
            </h3>
            <span className="text-[11px] text-slate-400 dark:text-slate-400">
              Paid vs. Share
            </span>
          </div>

          {participantBalances.length === 0 ? (
            <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-900/40 border border-dashed border-slate-200 dark:border-slate-700 text-center">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Add participants and expenses to see individual balances.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {participantBalances.map((p) => {
                const isOwed = p.netBalance > 0;
                const owes = p.netBalance < 0;
                return (
                  <div
                    key={p.participantId || p.name}
                    className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-slate-900 dark:text-white">
                          {p.name}
                        </span>
                        <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-200/70 dark:bg-slate-700 text-slate-600 dark:text-slate-300 font-semibold">
                          {p.role}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                        <span>Paid: <strong className="text-slate-700 dark:text-slate-300">{formatCurrency(p.totalPaid)}</strong></span>
                        <span>Share: <strong className="text-slate-700 dark:text-slate-300">{formatCurrency(p.totalShare)}</strong></span>
                        {(p.settlementsPaid > 0 || p.settlementsReceived > 0) && (
                          <span className="text-indigo-600 dark:text-indigo-400">
                            Settled: {p.settlementsPaid > 0 ? `+${formatCurrency(p.settlementsPaid)} sent` : ''}{' '}
                            {p.settlementsReceived > 0 ? `-${formatCurrency(p.settlementsReceived)} recv` : ''}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="sm:text-right">
                      {isOwed && (
                        <div>
                          <span className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400">
                            +{formatCurrency(p.netBalance)}
                          </span>
                          <span className="block text-[10px] font-semibold text-emerald-700/80 dark:text-emerald-400/80">
                            gets back
                          </span>
                        </div>
                      )}
                      {owes && (
                        <div>
                          <span className="text-sm font-extrabold text-rose-600 dark:text-rose-400">
                            -{formatCurrency(Math.abs(p.netBalance))}
                          </span>
                          <span className="block text-[10px] font-semibold text-rose-700/80 dark:text-rose-400/80">
                            owes group
                          </span>
                        </div>
                      )}
                      {!isOwed && !owes && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-200/80 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                          Settled
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Suggested Settlements + Settlement History */}
        <div className="lg:col-span-6 space-y-5">
          {/* Suggested Settlements */}
          <div>
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 mb-3">
              <Wallet className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span>Who Owes Whom (Minimum Transfers)</span>
            </h3>

            {suggestedSettlements.length === 0 ? (
              <div className="p-6 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/50 text-center">
                <CheckCircle2 className="w-7 h-7 text-emerald-600 dark:text-emerald-400 mx-auto mb-2" />
                <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                  Everyone is settled up!
                </p>
                <p className="text-[11px] text-emerald-700/80 dark:text-emerald-400/80 mt-0.5">
                  No pending balances remain between trip participants.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {suggestedSettlements.map((item, idx) => (
                  <div
                    key={`${item.fromName}-${item.toName}-${idx}`}
                    className="p-3.5 rounded-2xl border border-indigo-200/80 dark:border-indigo-900/60 bg-indigo-50/40 dark:bg-indigo-950/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-bold text-rose-700 dark:text-rose-300">
                        {item.fromName}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                        <span>pays</span>
                        <ArrowRight className="w-3.5 h-3.5 text-indigo-500" />
                      </span>
                      <span className="font-bold text-emerald-700 dark:text-emerald-300">
                        {item.toName}
                      </span>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-3">
                      <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                        {formatCurrency(item.amount)}
                      </span>
                      <button
                        type="button"
                        onClick={() => openSettleModal(item)}
                        className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-semibold shadow-sm transition"
                      >
                        Settle Up
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Recorded Settlement History */}
          <div>
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 mb-2.5">
              <History className="w-4 h-4 text-slate-500 dark:text-slate-400" />
              <span>Recorded Payments ({recordedSettlements.length})</span>
            </h3>

            {recordedSettlements.length === 0 ? (
              <p className="text-xs text-slate-400 dark:text-slate-500 italic">
                No settlement payments have been recorded yet.
              </p>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {recordedSettlements.map((rec) => (
                  <div
                    key={rec._id}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/50 flex items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {rec.fromName}
                        </span>
                        <ArrowRight className="w-3 h-3 text-slate-400" />
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {rec.toName}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                          {rec.method}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {formatDate(rec.settledAt)}
                        {rec.note ? ` • ${rec.note}` : ''}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="font-bold text-emerald-600 dark:text-emerald-400">
                        {formatCurrency(rec.amount)}
                      </span>
                      <button
                        type="button"
                        disabled={deletingId === rec._id}
                        onClick={() => handleDeleteSettlement(rec._id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition disabled:opacity-50"
                        title="Remove recorded settlement"
                      >
                        {deletingId === rec._id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Modal: Record Settlement Payment */}
      {showSettleModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 dark:bg-slate-950/70 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 max-w-md w-full p-6 shadow-2xl relative transition-colors duration-200">
            <button
              onClick={() => setShowSettleModal(false)}
              disabled={settleSubmitting}
              className="absolute top-5 right-5 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 transition"
              title="Close"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 mb-1">
              <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-950/70 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                <HandCoins className="w-4 h-4" />
              </div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                Record Settlement Payment
              </h3>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-5">
              Mark a balance as paid between participants. Balances will recalculate automatically.
            </p>

            {settleError && (
              <div className="mb-4 p-3 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-red-900 dark:text-red-200 flex items-center gap-2 text-xs">
                <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 flex-shrink-0" />
                <span>{settleError}</span>
              </div>
            )}

            <form onSubmit={handleRecordSettlement} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Paid By (From) <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={settleForm.fromName}
                    onChange={(e) => {
                      const person = ledgerPeople.find((p) => p.name === e.target.value);
                      setSettleForm({
                        ...settleForm,
                        fromParticipantId: person?.participantId || '',
                        fromName: e.target.value,
                      });
                    }}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-100"
                    disabled={settleSubmitting}
                  >
                    <option value="">Select payer</option>
                    {ledgerPeople.map((p) => (
                      <option key={`from-${p.participantId || p.name}`} value={p.name}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Paid To (Recipient) <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={settleForm.toName}
                    onChange={(e) => {
                      const person = ledgerPeople.find((p) => p.name === e.target.value);
                      setSettleForm({
                        ...settleForm,
                        toParticipantId: person?.participantId || '',
                        toName: e.target.value,
                      });
                    }}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-100"
                    disabled={settleSubmitting}
                  >
                    <option value="">Select recipient</option>
                    {ledgerPeople.map((p) => (
                      <option key={`to-${p.participantId || p.name}`} value={p.name}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Amount (₹) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={settleForm.amount}
                    onChange={(e) => setSettleForm({ ...settleForm, amount: e.target.value })}
                    placeholder="e.g. 500.00"
                    className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-100"
                    disabled={settleSubmitting}
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Payment Method
                  </label>
                  <select
                    value={settleForm.method}
                    onChange={(e) => setSettleForm({ ...settleForm, method: e.target.value })}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-100"
                    disabled={settleSubmitting}
                  >
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Note <span className="text-slate-400 font-normal">(optional)</span>
                </label>
                <input
                  type="text"
                  value={settleForm.note}
                  onChange={(e) => setSettleForm({ ...settleForm, note: e.target.value })}
                  placeholder="e.g. Settled via GPay"
                  className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-100"
                  disabled={settleSubmitting}
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowSettleModal(false)}
                  disabled={settleSubmitting}
                  className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={settleSubmitting}
                  className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition shadow-sm disabled:opacity-60"
                >
                  {settleSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save Payment</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
