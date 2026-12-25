export type TabId = 'today' | 'plan' | 'places' | 'money' | 'checklist';

export type CrossingId = 'woodlands' | 'tuas';

export type TransportMode = 'train' | 'bus' | 'car';

export type BufferPreset = 'tight' | 'normal' | 'relaxed';

export type ThemePreference = 'system' | 'light' | 'dark';

export type AreaId =
  | 'jb-sentral'
  | 'ksl'
  | 'mid-valley'
  | 'mount-austin'
  | 'eco-botanic'
  | 'paradigm';

export type PlaceCategory =
  | 'cafe'
  | 'food'
  | 'mall'
  | 'massage'
  | 'grocery'
  | 'attraction';

export interface Place {
  id: string;
  name: string;
  category: PlaceCategory;
  area: AreaId;
  whyGo: string;
  address: string;
  landmark: string;
  nearJbSentral: boolean;
  coordinates?: { lat: number; lng: number };
  priceBandMyr?: { min: number; max: number; label: string };
  hoursNote: string;
  hoursVerified: boolean;
  lastVerified: string;
  sourceNote: string;
}

export interface OfficialLink {
  id: string;
  title: string;
  agency: string;
  url: string;
  summary: string;
  category: 'checkpoint' | 'immigration' | 'driving' | 'train' | 'customs';
  lastVerified: string;
}

export interface ItineraryStop {
  id: string;
  placeId: string;
  durationMinutes: number;
  note?: string;
}

export type ExpenseCategory =
  | 'transport'
  | 'food'
  | 'cafe'
  | 'massage'
  | 'shopping'
  | 'groceries'
  | 'other';

export interface BudgetPlan {
  transport: number;
  food: number;
  cafe: number;
  massage: number;
  shopping: number;
  groceries: number;
  other: number;
  peopleCount: number;
}

export interface ExpenseEntry {
  id: string;
  amount: number;
  currency: 'MYR' | 'SGD';
  category: ExpenseCategory;
  note: string;
  createdAt: string;
}

export interface TripPlanState {
  tripDate: string; // YYYY-MM-DD in Asia/Singapore
  crossing: CrossingId;
  transportMode: TransportMode;
  startAreaId: string;
  customSgTravelMinutes: number | null;
  targetArrivalJb: string; // HH:MM (24h)
  targetBackInSg: string; // HH:MM (24h)
  useLastKtmReturn: boolean;
  bufferPreset: BufferPreset;
  customBufferMinutes: number | null;
  stops: ItineraryStop[];
  planName: string;
}

export interface ChecklistStateByDate {
  [tripDate: string]: Record<string, boolean>;
}

export interface MoneyState {
  manualRateOverride: number | null;
  converterAmount: string;
  converterDirection: 'SGD_TO_MYR' | 'MYR_TO_SGD';
  budget: BudgetPlan;
  expenses: ExpenseEntry[];
}

export interface PersistedAppState {
  version: 1;
  trip: TripPlanState;
  savedCopy: TripPlanState | null;
  favorites: string[];
  checklistByDate: ChecklistStateByDate;
  money: MoneyState;
}
