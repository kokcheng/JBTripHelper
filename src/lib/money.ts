import type { BudgetPlan, ExpenseCategory, ExpenseEntry } from '../types/trip';

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  transport: 'Transport & Tolls',
  food: 'Food & Meals',
  cafe: 'Cafes & Bakes',
  massage: 'Massage & Wellness',
  shopping: 'Shopping',
  groceries: 'Groceries & Pharmacy',
  other: 'Other',
};

export interface EffectiveRate {
  rate: number | null;
  source: 'manual' | 'snapshot' | 'unavailable';
}

export function resolveEffectiveRate(
  snapshotRate: number | null,
  manualOverride: number | null,
): EffectiveRate {
  if (manualOverride !== null && Number.isFinite(manualOverride) && manualOverride > 0) {
    return { rate: manualOverride, source: 'manual' };
  }
  if (snapshotRate !== null && Number.isFinite(snapshotRate) && snapshotRate > 0) {
    return { rate: snapshotRate, source: 'snapshot' };
  }
  return { rate: null, source: 'unavailable' };
}

export function convertSgdToMyr(sgd: number, sgdToMyrRate: number): number {
  if (!Number.isFinite(sgd) || !Number.isFinite(sgdToMyrRate) || sgdToMyrRate <= 0) return 0;
  return Math.round(sgd * sgdToMyrRate * 100) / 100;
}

export function convertMyrToSgd(myr: number, sgdToMyrRate: number): number {
  if (!Number.isFinite(myr) || !Number.isFinite(sgdToMyrRate) || sgdToMyrRate <= 0) return 0;
  return Math.round((myr / sgdToMyrRate) * 100) / 100;
}

export interface BudgetTotals {
  totalMyr: number;
  totalSgd: number | null;
  perPersonMyr: number;
  perPersonSgd: number | null;
  suggestedCashMyr: number;
}

export function calculateBudgetTotals(
  budget: BudgetPlan,
  sgdToMyrRate: number | null,
): BudgetTotals {
  const categories: ExpenseCategory[] = [
    'transport',
    'food',
    'cafe',
    'massage',
    'shopping',
    'groceries',
    'other',
  ];

  const totalMyr =
    Math.round(
      categories.reduce((sum, key) => sum + Math.max(0, Number(budget[key]) || 0), 0) * 100,
    ) / 100;

  const people = Math.max(1, Math.min(6, Math.round(budget.peopleCount || 1)));
  const perPersonMyr = Math.round((totalMyr / people) * 100) / 100;

  const totalSgd = sgdToMyrRate ? convertMyrToSgd(totalMyr, sgdToMyrRate) : null;
  const perPersonSgd = sgdToMyrRate ? convertMyrToSgd(perPersonMyr, sgdToMyrRate) : null;

  // Cash reminder estimate: kopitiams/hawkers/massage tips/small transport often need cash (~60%),
  // while malls/groceries/shopping are mostly card/eWallet (~20%), rounded up to nearest RM50.
  const cashHeavy =
    (Math.max(0, budget.food) +
      Math.max(0, budget.cafe) +
      Math.max(0, budget.transport) +
      Math.max(0, budget.massage) +
      Math.max(0, budget.other)) *
    0.55;
  const cardHeavy = (Math.max(0, budget.shopping) + Math.max(0, budget.groceries)) * 0.2;
  const rawCash = cashHeavy + cardHeavy;
  const suggestedCashMyr = rawCash <= 0 ? 0 : Math.ceil(rawCash / 50) * 50;

  return {
    totalMyr,
    totalSgd,
    perPersonMyr,
    perPersonSgd,
    suggestedCashMyr,
  };
}

export interface ExpenseTotals {
  totalMyr: number | null;
  totalSgd: number | null;
  rawMyrOnly: number;
  rawSgdOnly: number;
  count: number;
}

export function calculateExpenseTotals(
  expenses: ExpenseEntry[],
  sgdToMyrRate: number | null,
): ExpenseTotals {
  let rawMyrOnly = 0;
  let rawSgdOnly = 0;

  for (const entry of expenses) {
    const val = Math.max(0, Number(entry.amount) || 0);
    if (entry.currency === 'MYR') {
      rawMyrOnly += val;
    } else {
      rawSgdOnly += val;
    }
  }

  rawMyrOnly = Math.round(rawMyrOnly * 100) / 100;
  rawSgdOnly = Math.round(rawSgdOnly * 100) / 100;

  if (!sgdToMyrRate || sgdToMyrRate <= 0) {
    return {
      totalMyr: rawSgdOnly === 0 ? rawMyrOnly : null,
      totalSgd: rawMyrOnly === 0 ? rawSgdOnly : null,
      rawMyrOnly,
      rawSgdOnly,
      count: expenses.length,
    };
  }

  const totalMyr = Math.round((rawMyrOnly + convertSgdToMyr(rawSgdOnly, sgdToMyrRate)) * 100) / 100;
  const totalSgd = Math.round((rawSgdOnly + convertMyrToSgd(rawMyrOnly, sgdToMyrRate)) * 100) / 100;

  return {
    totalMyr,
    totalSgd,
    rawMyrOnly,
    rawSgdOnly,
    count: expenses.length,
  };
}

export function formatMyr(amount: number): string {
  return `RM${amount.toLocaleString('en-SG', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatSgd(amount: number): string {
  return `S$${amount.toLocaleString('en-SG', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}
