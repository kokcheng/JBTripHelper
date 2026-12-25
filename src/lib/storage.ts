import type { PersistedAppState, ThemePreference, TripPlanState } from '../types/trip';
import { getTodaySgDate } from './time';

export const APP_STATE_STORAGE_KEY = 'jb-trip-helper:state-v1';
export const THEME_STORAGE_KEY = 'jb-trip-helper:theme';

export function createDefaultTripPlan(today: string = getTodaySgDate()): TripPlanState {
  return {
    tripDate: today,
    crossing: 'woodlands',
    transportMode: 'train',
    startAreaId: 'central',
    customSgTravelMinutes: null,
    targetArrivalJb: '10:00',
    targetBackInSg: '20:30',
    useLastKtmReturn: false,
    bufferPreset: 'normal',
    customBufferMinutes: null,
    stops: [
      { id: 'seed-1', placeId: 'hiap-joo-bakery', durationMinutes: 30 },
      { id: 'seed-2', placeId: 'flowers-in-the-window', durationMinutes: 75 },
      { id: 'seed-3', placeId: 'jb-city-square', durationMinutes: 90 },
    ],
    planName: 'JB Day Trip',
  };
}

export function createDefaultAppState(today: string = getTodaySgDate()): PersistedAppState {
  return {
    version: 1,
    trip: createDefaultTripPlan(today),
    savedCopy: null,
    favorites: ['hiap-joo-bakery', 'mid-valley-southkey', 'thai-odyssey-ksl'],
    checklistByDate: {},
    money: {
      manualRateOverride: null,
      converterAmount: '100',
      converterDirection: 'MYR_TO_SGD',
      budget: {
        transport: 45,
        food: 90,
        cafe: 55,
        massage: 120,
        shopping: 100,
        groceries: 120,
        other: 30,
        peopleCount: 2,
      },
      expenses: [],
    },
  };
}

export function loadAppState(): PersistedAppState {
  const fallback = createDefaultAppState();
  try {
    const raw = localStorage.getItem(APP_STATE_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PersistedAppState>;
    if (parsed.version !== 1 || !parsed.trip || !parsed.money) {
      return fallback;
    }
    return {
      version: 1,
      trip: { ...fallback.trip, ...parsed.trip },
      savedCopy: parsed.savedCopy ?? null,
      favorites: Array.isArray(parsed.favorites) ? parsed.favorites : fallback.favorites,
      checklistByDate: parsed.checklistByDate ?? {},
      money: {
        ...fallback.money,
        ...parsed.money,
        budget: { ...fallback.money.budget, ...(parsed.money.budget ?? {}) },
        expenses: Array.isArray(parsed.money.expenses) ? parsed.money.expenses : [],
      },
    };
  } catch {
    return fallback;
  }
}

export function saveAppState(state: PersistedAppState): void {
  try {
    localStorage.setItem(APP_STATE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota / private browsing errors gracefully
  }
}

export function loadThemePreference(): ThemePreference {
  try {
    const val = localStorage.getItem(THEME_STORAGE_KEY);
    if (val === 'light' || val === 'dark') return val;
    return 'system';
  } catch {
    return 'system';
  }
}

export function saveThemePreference(theme: ThemePreference): void {
  try {
    if (theme === 'system') {
      localStorage.removeItem(THEME_STORAGE_KEY);
    } else {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    }
  } catch {
    // Ignore storage errors
  }
}
