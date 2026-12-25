import { useCallback, useEffect, useState } from 'react';
import { createDefaultTripPlan, loadAppState, saveAppState } from '../lib/storage';
import type {
  BudgetPlan,
  ExpenseEntry,
  PersistedAppState,
  TripPlanState,
} from '../types/trip';

export function useTripState() {
  const [state, setState] = useState<PersistedAppState>(() => loadAppState());

  useEffect(() => {
    saveAppState(state);
  }, [state]);

  const updateTrip = useCallback((patch: Partial<TripPlanState>) => {
    setState((prev) => {
      const nextTrip = { ...prev.trip, ...patch };
      // KTM train only runs via Woodlands Train Checkpoint
      if (patch.transportMode === 'train') {
        nextTrip.crossing = 'woodlands';
      }
      return { ...prev, trip: nextTrip };
    });
  }, []);

  const addStop = useCallback((placeId: string, durationMinutes = 60) => {
    setState((prev) => {
      const id = `stop-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      return {
        ...prev,
        trip: {
          ...prev.trip,
          stops: [...prev.trip.stops, { id, placeId, durationMinutes }],
        },
      };
    });
  }, []);

  const removeStop = useCallback((stopId: string) => {
    setState((prev) => ({
      ...prev,
      trip: {
        ...prev.trip,
        stops: prev.trip.stops.filter((s) => s.id !== stopId),
      },
    }));
  }, []);

  const moveStop = useCallback((index: number, direction: -1 | 1) => {
    setState((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.trip.stops.length) return prev;
      const copy = [...prev.trip.stops];
      const [moved] = copy.splice(index, 1);
      if (!moved) return prev;
      copy.splice(target, 0, moved);
      return {
        ...prev,
        trip: { ...prev.trip, stops: copy },
      };
    });
  }, []);

  const updateStopDuration = useCallback((stopId: string, durationMinutes: number) => {
    setState((prev) => ({
      ...prev,
      trip: {
        ...prev.trip,
        stops: prev.trip.stops.map((s) =>
          s.id === stopId ? { ...s, durationMinutes: Math.max(15, Math.min(480, durationMinutes)) } : s,
        ),
      },
    }));
  }, []);

  const duplicateCurrentPlan = useCallback(() => {
    setState((prev) => ({
      ...prev,
      savedCopy: {
        ...prev.trip,
        planName: `${prev.trip.planName || 'JB Day Trip'} (copy)`,
        stops: prev.trip.stops.map((s) => ({ ...s })),
      },
    }));
  }, []);

  const restoreSavedCopy = useCallback(() => {
    setState((prev) => {
      if (!prev.savedCopy) return prev;
      return {
        ...prev,
        trip: {
          ...prev.savedCopy,
          stops: prev.savedCopy.stops.map((s) => ({ ...s })),
        },
      };
    });
  }, []);

  const clearCurrentPlan = useCallback(() => {
    setState((prev) => ({
      ...prev,
      trip: {
        ...createDefaultTripPlan(prev.trip.tripDate),
        crossing: prev.trip.crossing,
        transportMode: prev.trip.transportMode,
        stops: [],
      },
    }));
  }, []);

  const toggleFavorite = useCallback((placeId: string) => {
    setState((prev) => {
      const exists = prev.favorites.includes(placeId);
      return {
        ...prev,
        favorites: exists
          ? prev.favorites.filter((id) => id !== placeId)
          : [...prev.favorites, placeId],
      };
    });
  }, []);

  const toggleChecklistItem = useCallback((tripDate: string, itemId: string) => {
    setState((prev) => {
      const currentForDate = prev.checklistByDate[tripDate] ?? {};
      return {
        ...prev,
        checklistByDate: {
          ...prev.checklistByDate,
          [tripDate]: {
            ...currentForDate,
            [itemId]: !currentForDate[itemId],
          },
        },
      };
    });
  }, []);

  const resetChecklistForDate = useCallback((tripDate: string) => {
    setState((prev) => ({
      ...prev,
      checklistByDate: {
        ...prev.checklistByDate,
        [tripDate]: {},
      },
    }));
  }, []);

  const setManualRateOverride = useCallback((rate: number | null) => {
    setState((prev) => ({
      ...prev,
      money: {
        ...prev.money,
        manualRateOverride: rate,
      },
    }));
  }, []);

  const setConverter = useCallback(
    (patch: { converterAmount?: string; converterDirection?: 'SGD_TO_MYR' | 'MYR_TO_SGD' }) => {
      setState((prev) => ({
        ...prev,
        money: { ...prev.money, ...patch },
      }));
    },
    [],
  );

  const updateBudget = useCallback((patch: Partial<BudgetPlan>) => {
    setState((prev) => ({
      ...prev,
      money: {
        ...prev.money,
        budget: { ...prev.money.budget, ...patch },
      },
    }));
  }, []);

  const addExpense = useCallback((entry: Omit<ExpenseEntry, 'id' | 'createdAt'>) => {
    setState((prev) => ({
      ...prev,
      money: {
        ...prev.money,
        expenses: [
          {
            ...entry,
            id: `exp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            createdAt: new Date().toISOString(),
          },
          ...prev.money.expenses,
        ],
      },
    }));
  }, []);

  const updateExpense = useCallback(
    (id: string, patch: Partial<Omit<ExpenseEntry, 'id' | 'createdAt'>>) => {
      setState((prev) => ({
        ...prev,
        money: {
          ...prev.money,
          expenses: prev.money.expenses.map((e) => (e.id === id ? { ...e, ...patch } : e)),
        },
      }));
    },
    [],
  );

  const deleteExpense = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      money: {
        ...prev.money,
        expenses: prev.money.expenses.filter((e) => e.id !== id),
      },
    }));
  }, []);

  return {
    state,
    updateTrip,
    addStop,
    removeStop,
    moveStop,
    updateStopDuration,
    duplicateCurrentPlan,
    restoreSavedCopy,
    clearCurrentPlan,
    toggleFavorite,
    toggleChecklistItem,
    resetChecklistForDate,
    setManualRateOverride,
    setConverter,
    updateBudget,
    addExpense,
    updateExpense,
    deleteExpense,
  };
}
