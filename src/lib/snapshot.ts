import type {
  AppSnapshot,
  HourlyForecastPoint,
  SectionStatus,
  SnapshotProvider,
  WeatherSnapshotData,
} from '../types/snapshot';
import { getSampleSnapshotUrl, getSnapshotUrl } from './baseUrl';
import {
  formatHHMM12h,
  formatShortDayLabel,
  getCurrentSgIsoHour,
  getTodaySgDate,
  hoursSince,
} from './time';

const CACHED_SNAPSHOT_KEY = 'jb-trip-helper:last-snapshot-v1';

// Thresholds for showing stale badges on snapshot data
const WEATHER_STALE_HOURS = 3;
const FX_STALE_HOURS = 36;

export function isValidAppSnapshot(value: unknown): value is AppSnapshot {
  if (!value || typeof value !== 'object') return false;
  const obj = value as Partial<AppSnapshot>;
  return (
    obj.schemaVersion === 1 &&
    typeof obj.generatedAt === 'string' &&
    Boolean(obj.weather) &&
    Boolean(obj.fx)
  );
}

export function getEffectiveWeatherStatus(
  snapshot: AppSnapshot,
  now: Date = new Date(),
): SectionStatus {
  if (snapshot.weather.status === 'unavailable' || !snapshot.weather.data) {
    return 'unavailable';
  }
  if (snapshot.weather.status === 'stale' || snapshot.mode === 'fixture') {
    return 'stale';
  }
  const age = hoursSince(snapshot.weather.fetchedAt, now);
  if (age !== null && age > WEATHER_STALE_HOURS) {
    return 'stale';
  }
  return 'ok';
}

export function getEffectiveFxStatus(
  snapshot: AppSnapshot,
  now: Date = new Date(),
): SectionStatus {
  if (snapshot.fx.status === 'unavailable' || !snapshot.fx.data) {
    return 'unavailable';
  }
  if (snapshot.fx.status === 'stale' || snapshot.mode === 'fixture') {
    return 'stale';
  }
  const age = hoursSince(snapshot.fx.fetchedAt, now);
  if (age !== null && age > FX_STALE_HOURS) {
    return 'stale';
  }
  return 'ok';
}

export interface NextHoursSelection {
  points: HourlyForecastPoint[];
  rollsIntoTomorrow: boolean;
  isHistoricalFallback: boolean;
  startDate: string | null;
}

/**
 * Selects the next `count` (default 12) consecutive hourly forecast points from the
 * current Asia/Singapore hour, rolling smoothly into tomorrow when needed.
 * Falls back cleanly to the latest available snapshot hours if the snapshot is stale/older.
 */
export function selectNextHours(
  weatherData: WeatherSnapshotData | null | undefined,
  now: Date = new Date(),
  count = 12,
): NextHoursSelection {
  if (!weatherData) {
    return { points: [], rollsIntoTomorrow: false, isHistoricalFallback: false, startDate: null };
  }

  const pool =
    weatherData.hourly && weatherData.hourly.length > 0
      ? weatherData.hourly
      : weatherData.hourlyToday;

  if (!pool || pool.length === 0) {
    return { points: [], rollsIntoTomorrow: false, isHistoricalFallback: false, startDate: null };
  }

  const currentIsoHour = getCurrentSgIsoHour(now);
  const upcoming = pool.filter((pt) => pt.time >= currentIsoHour).slice(0, count);

  if (upcoming.length > 0) {
    const startDate = upcoming[0]!.time.slice(0, 10);
    const endDate = upcoming[upcoming.length - 1]!.time.slice(0, 10);
    return {
      points: upcoming,
      rollsIntoTomorrow: endDate > startDate,
      isHistoricalFallback: false,
      startDate,
    };
  }

  // Snapshot is from an earlier time/day (e.g. offline or fixture): show the latest available hours honestly.
  const fallbackPoints = pool.slice(-count);
  const startDate = fallbackPoints[0]?.time.slice(0, 10) ?? null;
  const endDate = fallbackPoints[fallbackPoints.length - 1]?.time.slice(0, 10) ?? null;

  return {
    points: fallbackPoints,
    rollsIntoTomorrow: Boolean(startDate && endDate && endDate > startDate),
    isHistoricalFallback: true,
    startDate,
  };
}

/**
 * Summarizes rain likelihood from the exact hourly slice shown in the UI strip so the
 * narrative and hourly cards can never contradict each other.
 */
export function summarizeRainWindow(
  hourly: HourlyForecastPoint[],
  options?: { nowDate?: string; isHistoricalFallback?: boolean },
): {
  rainLikely: boolean;
  summary: string;
  peakChance: number;
  windowLabel: string | null;
} {
  if (hourly.length === 0) {
    return {
      rainLikely: false,
      summary: 'Hourly rain forecast unavailable in this snapshot.',
      peakChance: 0,
      windowLabel: null,
    };
  }

  let peakChance = 0;
  const rainyHours: HourlyForecastPoint[] = [];

  for (const point of hourly) {
    if (point.precipitationProbability > peakChance) {
      peakChance = point.precipitationProbability;
    }
    if (point.precipitationProbability >= 50 || point.precipitationMm >= 1) {
      rainyHours.push(point);
    }
  }

  const windowHours = hourly.length;
  const refDate = options?.nowDate ?? hourly[0]!.time.slice(0, 10) ?? getTodaySgDate();

  if (rainyHours.length === 0) {
    const scopeText = options?.isHistoricalFallback
      ? 'in the saved forecast window'
      : `over the next ${windowHours} hours`;
    return {
      rainLikely: false,
      summary: `Low rain chance in JB ${scopeText} (up to ${peakChance}%).`,
      peakChance,
      windowLabel: null,
    };
  }

  const first = rainyHours[0]!;
  const last = rainyHours[rainyHours.length - 1]!;
  const firstDate = first.time.slice(0, 10);
  const lastDate = last.time.slice(0, 10);

  const startTime = formatHHMM12h(first.time.slice(11, 16));
  const endTime = formatHHMM12h(last.time.slice(11, 16));
  const startLabel =
    firstDate > refDate ? `${startTime} (${formatShortDayLabel(firstDate)})` : startTime;
  const endLabel =
    lastDate > firstDate ? `${endTime} (${formatShortDayLabel(lastDate)})` : endTime;

  const windowLabel =
    first.time === last.time ? `around ${startLabel}` : `${startLabel} – ${endLabel}`;

  const firstHourNum = Number(first.time.slice(11, 13));
  let periodPhrase: string;
  if (firstDate > refDate) {
    periodPhrase = `tomorrow (${windowLabel}`;
  } else if (lastDate > firstDate) {
    periodPhrase = `tonight into tomorrow (${windowLabel}`;
  } else if (firstHourNum < 12) {
    periodPhrase = `this morning (${windowLabel}`;
  } else if (firstHourNum < 17) {
    periodPhrase = `this afternoon (${windowLabel}`;
  } else {
    periodPhrase = `this evening (${windowLabel}`;
  }

  return {
    rainLikely: true,
    summary: `Rain likely in JB ${periodPhrase}, up to ${peakChance}%).`,
    peakChance,
    windowLabel,
  };
}

function readCachedSnapshot(): AppSnapshot | null {
  try {
    const raw = localStorage.getItem(CACHED_SNAPSHOT_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isValidAppSnapshot(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function writeCachedSnapshot(snapshot: AppSnapshot): void {
  try {
    localStorage.setItem(CACHED_SNAPSHOT_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore quota or privacy mode errors
  }
}

export function createUnavailableSnapshot(): AppSnapshot {
  return {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    mode: 'fixture',
    weather: {
      status: 'unavailable',
      source: 'Open-Meteo Forecast API (Johor Bahru)',
      sourceUrl: 'https://open-meteo.com/',
      attribution: 'Weather data by Open-Meteo.com (CC BY 4.0)',
      sourceUpdatedAt: null,
      fetchedAt: null,
      errorSummary: 'Connect once to download the latest Johor Bahru forecast snapshot.',
      data: null,
    },
    fx: {
      status: 'unavailable',
      source: 'Frankfurter (ECB reference rates)',
      sourceUrl: 'https://frankfurter.dev/',
      attribution: 'Reference exchange rate via Frankfurter (ECB)',
      sourceUpdatedAt: null,
      fetchedAt: null,
      errorSummary:
        'Connect once to download the latest reference rate, or enter your own rate below.',
      data: null,
    },
  };
}

export const staticSnapshotProvider: SnapshotProvider = {
  id: 'github-pages-static-snapshot',
  async loadSnapshot(): Promise<{ snapshot: AppSnapshot; fromFallback: boolean }> {
    const primaryUrl = getSnapshotUrl();
    try {
      const res = await fetch(primaryUrl, { cache: 'no-cache' });
      if (res.ok) {
        const json: unknown = await res.json();
        if (isValidAppSnapshot(json)) {
          writeCachedSnapshot(json);
          return { snapshot: json, fromFallback: false };
        }
      }
    } catch {
      // Offline or snapshot not yet generated locally; fall through to cached/sample snapshot
    }

    const cached = readCachedSnapshot();
    if (cached) {
      return {
        snapshot: {
          ...cached,
          weather: { ...cached.weather, status: cached.weather.data ? 'stale' : 'unavailable' },
          fx: { ...cached.fx, status: cached.fx.data ? 'stale' : 'unavailable' },
        },
        fromFallback: true,
      };
    }

    try {
      const sampleRes = await fetch(getSampleSnapshotUrl());
      if (sampleRes.ok) {
        const sampleJson: unknown = await sampleRes.json();
        if (isValidAppSnapshot(sampleJson)) {
          return {
            snapshot: {
              ...sampleJson,
              mode: 'fixture',
              weather: { ...sampleJson.weather, status: 'stale' },
              fx: { ...sampleJson.fx, status: 'stale' },
            },
            fromFallback: true,
          };
        }
      }
    } catch {
      // Both primary and sample failed
    }

    return { snapshot: createUnavailableSnapshot(), fromFallback: true };
  },
};
