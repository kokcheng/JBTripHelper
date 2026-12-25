import { describe, expect, it } from 'vitest';
import {
  calculateBudgetTotals,
  calculateExpenseTotals,
  convertMyrToSgd,
  convertSgdToMyr,
  resolveEffectiveRate,
} from '../../src/lib/money';
import type { BudgetPlan, ExpenseEntry } from '../../src/types/trip';

describe('Money converter, budget, split, and expense utilities', () => {
  it('prefers manual rate override over snapshot reference rate', () => {
    expect(resolveEffectiveRate(3.3145, 3.28)).toEqual({ rate: 3.28, source: 'manual' });
    expect(resolveEffectiveRate(3.3145, null)).toEqual({ rate: 3.3145, source: 'snapshot' });
    expect(resolveEffectiveRate(null, null)).toEqual({ rate: null, source: 'unavailable' });
  });

  it('converts accurately between SGD and MYR', () => {
    expect(convertSgdToMyr(100, 3.3145)).toBe(331.45);
    expect(convertMyrToSgd(331.45, 3.3145)).toBe(100);
    expect(convertMyrToSgd(100, 3.3333)).toBe(30);
  });

  it('calculates budget totals, per-person split (1-6 people), and cash suggestion', () => {
    const budget: BudgetPlan = {
      transport: 40,
      food: 100,
      cafe: 60,
      massage: 120,
      shopping: 100,
      groceries: 80,
      other: 0,
      peopleCount: 4,
    };

    const totals = calculateBudgetTotals(budget, 3.25);
    expect(totals.totalMyr).toBe(500);
    expect(totals.perPersonMyr).toBe(125);
    expect(totals.totalSgd).toBe(153.85);
    expect(totals.perPersonSgd).toBe(38.46);
    // Cash suggestion should be a sensible RM50-rounded estimate
    expect(totals.suggestedCashMyr % 50).toBe(0);
    expect(totals.suggestedCashMyr).toBeGreaterThanOrEqual(200);
  });

  it('computes mixed MYR and SGD expense totals in both currencies', () => {
    const expenses: ExpenseEntry[] = [
      {
        id: '1',
        amount: 10,
        currency: 'SGD',
        category: 'transport',
        note: 'KTM outbound',
        createdAt: '2026-12-25T09:00:00Z',
      },
      {
        id: '2',
        amount: 66,
        currency: 'MYR',
        category: 'food',
        note: 'Lunch',
        createdAt: '2026-12-25T12:00:00Z',
      },
    ];

    const totals = calculateExpenseTotals(expenses, 3.3);
    expect(totals.rawSgdOnly).toBe(10);
    expect(totals.rawMyrOnly).toBe(66);
    expect(totals.totalMyr).toBe(99);
    expect(totals.totalSgd).toBe(30);
    expect(totals.count).toBe(2);
  });
});
