export type SectionStatus = 'ok' | 'stale' | 'unavailable';

export interface SnapshotSectionMeta {
  status: SectionStatus;
  source: string;
  sourceUrl: string;
  attribution: string;
  sourceUpdatedAt: string | null;
  fetchedAt: string | null;
  errorSummary: string | null;
}

export interface HourlyForecastPoint {
  /** Local ISO time in Asia/Singapore (UTC+8), e.g. "2026-12-25T14:00" */
  time: string;
  temperatureC: number;
  precipitationProbability: number;
  precipitationMm: number;
  weatherCode: number;
  conditionLabel: string;
}

export interface WeatherSnapshotData {
  locationName: string;
  latitude: number;
  longitude: number;
  timezone: string;
  current: {
    time: string;
    temperatureC: number;
    apparentTemperatureC: number;
    precipitationMm: number;
    weatherCode: number;
    conditionLabel: string;
  } | null;
  daily: {
    date: string;
    tempMaxC: number;
    tempMinC: number;
    precipitationProbabilityMax: number;
    precipitationSumMm: number;
    sunrise: string | null;
    sunset: string | null;
    weatherCode: number;
    conditionLabel: string;
  } | null;
  hourlyToday: HourlyForecastPoint[];
  /** Rolling 48-hour forecast (today + tomorrow in Asia/Singapore) for evening rollover */
  hourly?: HourlyForecastPoint[];
}

export interface WeatherSection extends SnapshotSectionMeta {
  data: WeatherSnapshotData | null;
}

export interface FxSnapshotData {
  base: 'SGD';
  quote: 'MYR';
  /** 1 SGD = rate MYR */
  rate: number;
  /** Date published by the reference provider (YYYY-MM-DD) */
  rateDate: string;
  note: string;
}

export interface FxSection extends SnapshotSectionMeta {
  data: FxSnapshotData | null;
}

export interface AppSnapshot {
  schemaVersion: 1;
  generatedAt: string;
  mode: 'live' | 'fixture';
  weather: WeatherSection;
  fx: FxSection;
}

/**
 * Clean extension point for a future v2 live-data provider (e.g., official checkpoint API).
 * In v1, only the static GitHub Pages snapshot provider is implemented.
 */
export interface SnapshotProvider {
  readonly id: string;
  loadSnapshot(): Promise<{ snapshot: AppSnapshot; fromFallback: boolean }>;
}
