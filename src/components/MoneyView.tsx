import {
  ArrowLeftRight,
  Banknote,
  Pencil,
  Plus,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import {
  calculateBudgetTotals,
  calculateExpenseTotals,
  convertMyrToSgd,
  convertSgdToMyr,
  EXPENSE_CATEGORY_LABELS,
  formatMyr,
  formatSgd,
  resolveEffectiveRate,
} from '../lib/money';
import { getEffectiveFxStatus } from '../lib/snapshot';
import { formatSgTimestamp } from '../lib/time';
import type { AppSnapshot } from '../types/snapshot';
import type { BudgetPlan, ExpenseCategory, ExpenseEntry, MoneyState } from '../types/trip';
import { StatusBadge } from './StatusBadge';

interface MoneyViewProps {
  money: MoneyState;
  snapshot: AppSnapshot | null;
  snapshotLoading: boolean;
  onSetManualRate: (rate: number | null) => void;
  onSetConverter: (patch: {
    converterAmount?: string;
    converterDirection?: 'SGD_TO_MYR' | 'MYR_TO_SGD';
  }) => void;
  onUpdateBudget: (patch: Partial<BudgetPlan>) => void;
  onAddExpense: (entry: Omit<ExpenseEntry, 'id' | 'createdAt'>) => void;
  onUpdateExpense: (id: string, patch: Partial<Omit<ExpenseEntry, 'id' | 'createdAt'>>) => void;
  onDeleteExpense: (id: string) => void;
}

const BUDGET_FIELDS: ExpenseCategory[] = [
  'transport',
  'food',
  'cafe',
  'massage',
  'shopping',
  'groceries',
  'other',
];

export function MoneyView({
  money,
  snapshot,
  snapshotLoading,
  onSetManualRate,
  onSetConverter,
  onUpdateBudget,
  onAddExpense,
  onUpdateExpense,
  onDeleteExpense,
}: MoneyViewProps) {
  const [rateDraft, setRateDraft] = useState<string>(
    money.manualRateOverride !== null ? String(money.manualRateOverride) : '',
  );

  // Expense form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [expenseAmount, setExpenseAmount] = useState('');
  const [expenseCurrency, setExpenseCurrency] = useState<'MYR' | 'SGD'>('MYR');
  const [expenseCategory, setExpenseCategory] = useState<ExpenseCategory>('food');
  const [expenseNote, setExpenseNote] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const isInitialLoading = snapshotLoading && !snapshot;
  const fxStatus = snapshot ? getEffectiveFxStatus(snapshot) : 'unavailable';
  const effectiveRate = resolveEffectiveRate(
    snapshot?.fx.data?.rate ?? null,
    money.manualRateOverride,
  );

  const budgetTotals = useMemo(
    () => calculateBudgetTotals(money.budget, effectiveRate.rate),
    [money.budget, effectiveRate.rate],
  );

  const expenseTotals = useMemo(
    () => calculateExpenseTotals(money.expenses, effectiveRate.rate),
    [money.expenses, effectiveRate.rate],
  );

  const convNumeric = Number(money.converterAmount) || 0;
  const convertedDisplay =
    effectiveRate.rate && convNumeric > 0
      ? money.converterDirection === 'SGD_TO_MYR'
        ? formatMyr(convertSgdToMyr(convNumeric, effectiveRate.rate))
        : formatSgd(convertMyrToSgd(convNumeric, effectiveRate.rate))
      : '—';

  const handleApplyRate = () => {
    const parsed = Number(rateDraft);
    if (Number.isFinite(parsed) && parsed > 0.5 && parsed < 20) {
      onSetManualRate(Math.round(parsed * 10000) / 10000);
    }
  };

  const handleExpenseSubmit = (event: FormEvent) => {
    event.preventDefault();
    const numeric = Number(expenseAmount);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      setFormError('Enter an amount greater than 0.');
      return;
    }
    setFormError(null);

    if (editingId) {
      onUpdateExpense(editingId, {
        amount: Math.round(numeric * 100) / 100,
        currency: expenseCurrency,
        category: expenseCategory,
        note: expenseNote.trim() || EXPENSE_CATEGORY_LABELS[expenseCategory],
      });
      setEditingId(null);
    } else {
      onAddExpense({
        amount: Math.round(numeric * 100) / 100,
        currency: expenseCurrency,
        category: expenseCategory,
        note: expenseNote.trim() || EXPENSE_CATEGORY_LABELS[expenseCategory],
      });
    }

    setExpenseAmount('');
    setExpenseNote('');
  };

  const startEdit = (entry: ExpenseEntry) => {
    setEditingId(entry.id);
    setExpenseAmount(String(entry.amount));
    setExpenseCurrency(entry.currency);
    setExpenseCategory(entry.category);
    setExpenseNote(entry.note);
    setFormError(null);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setExpenseAmount('');
    setExpenseNote('');
    setFormError(null);
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
          Money, Budget & Expense Tracker
        </h1>
        <p className="mt-0.5 text-sm" style={{ color: 'var(--muted)' }}>
          Convert MYR ↔ SGD, estimate your group spend, and log expenses offline on this device.
        </p>
      </div>

      {/* Converter & Rate Override */}
      <section className="app-card p-4 sm:p-5" aria-labelledby="money-converter-heading">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 id="money-converter-heading" className="text-base font-bold">
              Currency Converter
            </h2>
            <p className="text-xs" style={{ color: 'var(--muted)' }}>
              {effectiveRate.source === 'manual'
                ? 'Active rate: your manual override (stored on-device)'
                : 'Reference rate from ECB via Frankfurter — money-changer and card rates differ'}
            </p>
          </div>
          <StatusBadge
            tone={
              effectiveRate.source === 'manual'
                ? 'ok'
                : isInitialLoading
                  ? 'neutral'
                  : fxStatus === 'ok'
                    ? 'ok'
                    : fxStatus === 'stale'
                      ? 'warn'
                      : 'danger'
            }
            label={
              effectiveRate.source === 'manual'
                ? 'Custom rate active'
                : isInitialLoading
                  ? 'Loading snapshot…'
                  : fxStatus === 'ok'
                    ? 'Reference rate'
                    : fxStatus === 'stale'
                      ? 'Stale snapshot'
                      : 'Rate unavailable'
            }
          />
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="app-subtle-box space-y-3 p-4">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="money-conv-input" className="text-xs font-semibold">
                {money.converterDirection === 'MYR_TO_SGD' ? 'Enter MYR (RM)' : 'Enter SGD (S$)'}
              </label>
              <button
                type="button"
                onClick={() =>
                  onSetConverter({
                    converterDirection:
                      money.converterDirection === 'MYR_TO_SGD' ? 'SGD_TO_MYR' : 'MYR_TO_SGD',
                  })
                }
                className="inline-flex min-h-10 items-center gap-1 rounded-lg px-2.5 text-xs font-semibold"
                style={{ color: 'var(--brand)' }}
              >
                <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Swap currencies</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <input
                id="money-conv-input"
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                value={money.converterAmount}
                onChange={(e) => onSetConverter({ converterAmount: e.target.value })}
                className="app-input tabular-nums max-w-[160px] text-lg font-bold"
              />
              <span className="text-base font-bold" style={{ color: 'var(--muted)' }}>
                =
              </span>
              <span
                className="tabular-nums text-2xl font-extrabold"
                style={{ color: 'var(--brand)' }}
              >
                {convertedDisplay}
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {['50', '100', '200', '500'].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => onSetConverter({ converterAmount: preset })}
                  className="min-h-10 rounded-lg border px-3 text-xs font-semibold tabular-nums"
                  style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
                >
                  {money.converterDirection === 'MYR_TO_SGD' ? `RM${preset}` : `S$${preset}`}
                </button>
              ))}
            </div>
          </div>

          <div className="app-subtle-box space-y-2.5 p-4">
            <p className="tabular-nums text-lg font-extrabold">
              {effectiveRate.rate
                ? `S$1 = RM${effectiveRate.rate.toFixed(4)}`
                : isInitialLoading
                  ? 'Loading rate…'
                  : 'No rate set'}
            </p>
            {effectiveRate.source === 'manual' && snapshot?.fx.data ? (
              <p className="text-xs" style={{ color: 'var(--muted)' }}>
                Snapshot reference only: S$1 = RM{snapshot.fx.data.rate.toFixed(4)} (
                {formatSgTimestamp(snapshot.fx.data.rateDate)} · fetched{' '}
                {formatSgTimestamp(snapshot.fx.fetchedAt)} — not active while custom rate is set).
              </p>
            ) : (
              <p className="text-xs" style={{ color: 'var(--muted)' }}>
                {snapshot?.fx.data
                  ? `Snapshot ref date: ${formatSgTimestamp(snapshot.fx.data.rateDate)} · Fetched ${formatSgTimestamp(snapshot.fx.fetchedAt)}`
                  : 'Enter a manual rate below to calculate offline conversions.'}
              </p>
            )}
            <div className="flex flex-wrap gap-2 pt-1">
              <label htmlFor="money-manual-rate" className="sr-only">
                Manual SGD to MYR exchange rate override
              </label>
              <input
                id="money-manual-rate"
                type="number"
                inputMode="decimal"
                step="0.001"
                min="0.5"
                max="20"
                placeholder="Override e.g. 3.30"
                value={rateDraft}
                onChange={(e) => setRateDraft(e.target.value)}
                className="app-input tabular-nums min-w-[120px] flex-1"
              />
              <button type="button" onClick={handleApplyRate} className="app-btn-primary text-xs">
                Save
              </button>
              {money.manualRateOverride !== null && (
                <button
                  type="button"
                  onClick={() => {
                    setRateDraft('');
                    onSetManualRate(null);
                  }}
                  className="app-btn-secondary text-xs"
                >
                  Reset
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Budget Estimator & Split */}
      <section className="app-card p-4 sm:p-5" aria-labelledby="budget-heading">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id="budget-heading" className="text-base font-bold">
              Trip Budget Estimator & Group Split
            </h2>
            <p className="text-xs" style={{ color: 'var(--muted)' }}>
              Enter planned spending in MYR; see totals in both currencies and per-person share.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Users className="h-4 w-4" style={{ color: 'var(--brand)' }} aria-hidden="true" />
            <span className="text-xs font-semibold">Split by:</span>
            <div className="flex gap-1" role="group" aria-label="Number of people">
              {[1, 2, 3, 4, 5, 6].map((n) => {
                const active = money.budget.peopleCount === n;
                return (
                  <button
                    key={n}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onUpdateBudget({ peopleCount: n })}
                    className="min-h-10 min-w-9 rounded-lg border text-xs font-bold tabular-nums"
                    style={
                      active
                        ? {
                            backgroundColor: 'var(--brand)',
                            color: 'var(--brand-ink)',
                            borderColor: 'var(--brand)',
                          }
                        : { borderColor: 'var(--border)' }
                    }
                  >
                    {n}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {BUDGET_FIELDS.map((cat) => (
            <div key={cat} className="min-w-0">
              <label htmlFor={`budget-${cat}`} className="mb-1 block text-xs font-semibold">
                {EXPENSE_CATEGORY_LABELS[cat]} (RM)
              </label>
              <input
                id={`budget-${cat}`}
                type="number"
                inputMode="decimal"
                min={0}
                step={5}
                value={money.budget[cat]}
                onChange={(e) =>
                  onUpdateBudget({
                    [cat]: Math.max(0, Number(e.target.value) || 0),
                  })
                }
                className="app-input tabular-nums"
              />
            </div>
          ))}
        </div>

        {/* Budget Totals & Cash Reminder */}
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          <div className="app-subtle-box p-4">
            <p className="text-xs font-semibold" style={{ color: 'var(--muted)' }}>
              Total planned budget
            </p>
            <p className="tabular-nums mt-1 text-2xl font-extrabold">
              {formatMyr(budgetTotals.totalMyr)}
            </p>
            <p className="tabular-nums text-sm font-semibold" style={{ color: 'var(--brand)' }}>
              {budgetTotals.totalSgd !== null
                ? `≈ ${formatSgd(budgetTotals.totalSgd)}`
                : 'Set FX rate for SGD'}
            </p>
          </div>

          <div className="app-subtle-box p-4">
            <p className="text-xs font-semibold" style={{ color: 'var(--muted)' }}>
              Per person ({money.budget.peopleCount}{' '}
              {money.budget.peopleCount === 1 ? 'person' : 'people'})
            </p>
            <p className="tabular-nums mt-1 text-2xl font-extrabold">
              {formatMyr(budgetTotals.perPersonMyr)}
            </p>
            <p className="tabular-nums text-sm font-semibold" style={{ color: 'var(--brand)' }}>
              {budgetTotals.perPersonSgd !== null ? `≈ ${formatSgd(budgetTotals.perPersonSgd)}` : '—'}
            </p>
          </div>

          <div
            className="rounded-xl p-4"
            style={{ backgroundColor: 'var(--brand-soft)', border: '1px solid var(--brand)' }}
          >
            <div
              className="flex items-center gap-1.5 text-xs font-bold"
              style={{ color: 'var(--brand)' }}
            >
              <Banknote className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Suggested MYR cash (estimate)</span>
            </div>
            <p className="tabular-nums mt-1 text-2xl font-extrabold">
              ~{formatMyr(budgetTotals.suggestedCashMyr)}
            </p>
            <p className="mt-0.5 text-xs" style={{ color: 'var(--muted)' }}>
              Rough estimate for cash-preferring kopitiams, bakeries & tips; rest via card or TNG
              eWallet.
            </p>
          </div>
        </div>
      </section>

      {/* Expense Tracker */}
      <section className="app-card p-4 sm:p-5" aria-labelledby="expenses-heading">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id="expenses-heading" className="text-base font-bold">
              On-Trip Expense Tracker
            </h2>
            <p className="text-xs" style={{ color: 'var(--muted)' }}>
              Log spending in MYR or SGD as you go — stored only on this device.
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs font-semibold" style={{ color: 'var(--muted)' }}>
              Spent so far ({expenseTotals.count})
            </p>
            <p className="tabular-nums text-xl font-extrabold">
              {expenseTotals.totalMyr !== null
                ? formatMyr(expenseTotals.totalMyr)
                : `${formatMyr(expenseTotals.rawMyrOnly)} + ${formatSgd(expenseTotals.rawSgdOnly)}`}
            </p>
            {expenseTotals.totalSgd !== null && (
              <p className="tabular-nums text-xs font-semibold" style={{ color: 'var(--brand)' }}>
                ≈ {formatSgd(expenseTotals.totalSgd)}
              </p>
            )}
          </div>
        </div>

        <form onSubmit={handleExpenseSubmit} className="app-subtle-box mt-4 space-y-3 p-3.5" noValidate>
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold">
              {editingId ? 'Edit expense entry' : 'Add an expense'}
            </p>
            {editingId && (
              <button
                type="button"
                onClick={cancelEdit}
                className="inline-flex min-h-9 items-center gap-1 text-xs font-semibold"
                style={{ color: 'var(--muted)' }}
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Cancel edit</span>
              </button>
            )}
          </div>

          <div className="grid gap-2.5 sm:grid-cols-4">
            <div className="min-w-0">
              <label htmlFor="exp-amount" className="mb-1 block text-xs font-semibold">
                Amount
              </label>
              <input
                id="exp-amount"
                type="number"
                inputMode="decimal"
                step="0.05"
                min="0"
                placeholder="e.g. 28.50"
                value={expenseAmount}
                onChange={(e) => {
                  setExpenseAmount(e.target.value);
                  if (formError) setFormError(null);
                }}
                aria-invalid={Boolean(formError)}
                className="app-input tabular-nums"
              />
            </div>

            <div className="min-w-0">
              <label htmlFor="exp-currency" className="mb-1 block text-xs font-semibold">
                Currency
              </label>
              <select
                id="exp-currency"
                value={expenseCurrency}
                onChange={(e) => setExpenseCurrency(e.target.value as 'MYR' | 'SGD')}
                className="app-input"
              >
                <option value="MYR">MYR (RM)</option>
                <option value="SGD">SGD (S$)</option>
              </select>
            </div>

            <div className="min-w-0">
              <label htmlFor="exp-category" className="mb-1 block text-xs font-semibold">
                Category
              </label>
              <select
                id="exp-category"
                value={expenseCategory}
                onChange={(e) => setExpenseCategory(e.target.value as ExpenseCategory)}
                className="app-input"
              >
                {BUDGET_FIELDS.map((cat) => (
                  <option key={cat} value={cat}>
                    {EXPENSE_CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>

            <div className="min-w-0">
              <label htmlFor="exp-note" className="mb-1 block text-xs font-semibold">
                Note
              </label>
              <input
                id="exp-note"
                type="text"
                maxLength={80}
                placeholder="e.g. Banana cake & kopi"
                value={expenseNote}
                onChange={(e) => setExpenseNote(e.target.value)}
                className="app-input"
              />
            </div>
          </div>

          {formError && (
            <p role="alert" className="text-xs font-semibold" style={{ color: 'var(--danger-ink)' }}>
              {formError}
            </p>
          )}

          <button type="submit" className="app-btn-primary text-sm">
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{editingId ? 'Save changes' : 'Add expense'}</span>
          </button>
        </form>

        {/* Expense entries list */}
        {money.expenses.length === 0 ? (
          <div className="app-subtle-box mt-4 p-5 text-center text-sm">
            <p className="font-semibold">No expenses logged yet</p>
            <p className="mt-1 text-xs" style={{ color: 'var(--muted)' }}>
              Add your train tickets, Grab rides, meals, or shopping above to track running totals
              offline.
            </p>
          </div>
        ) : (
          <ul className="mt-4 divide-y" style={{ borderColor: 'var(--border)' }}>
            {money.expenses.map((entry) => {
              const equiv =
                effectiveRate.rate && entry.currency === 'MYR'
                  ? formatSgd(convertMyrToSgd(entry.amount, effectiveRate.rate))
                  : effectiveRate.rate && entry.currency === 'SGD'
                    ? formatMyr(convertSgdToMyr(entry.amount, effectiveRate.rate))
                    : null;

              return (
                <li
                  key={entry.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-3"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">{entry.note}</p>
                    <p className="text-xs" style={{ color: 'var(--muted)' }}>
                      {EXPENSE_CATEGORY_LABELS[entry.category]}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="tabular-nums text-right">
                      <p className="text-sm font-bold">
                        {entry.currency === 'MYR' ? formatMyr(entry.amount) : formatSgd(entry.amount)}
                      </p>
                      {equiv && (
                        <p className="text-xs" style={{ color: 'var(--muted)' }}>
                          ≈ {equiv}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => startEdit(entry)}
                      aria-label={`Edit expense ${entry.note}`}
                      className="app-btn-secondary min-w-11 px-2"
                    >
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteExpense(entry.id)}
                      aria-label={`Delete expense ${entry.note}`}
                      className="app-btn-secondary min-w-11 px-2"
                      style={{ color: 'var(--danger-ink)' }}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
