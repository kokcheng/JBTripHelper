import type {
  AppSnapshot,
  FxSection,
  HourlyForecastPoint,
  WeatherSection,
} from '../src/types/snapshot.ts';

export const OPEN_METEO_SOURCE = 'Open-Meteo Forecast API (Johor Bahru)';
export const OPEN_METEO_URL = 'https://open-meteo.com/';
export const OPEN_METEO_ATTRIBUTION = 'Weather data by Open-Meteo.com (CC BY 4.0)';

export const FRANKFURTER_SOURCE = 'Frankfurter (ECB reference rates)';
export const FRANKFURTER_URL = 'https://frankfurter.dev/';
export const FRANKFURTER_ATTRIBUTION =
  'Reference exchange rate via Frankfurter (European Central Bank daily reference rates)';

export interface OpenMeteoRawResponse {
  latitude?: number;
  longitude?: number;
  timezone?: string;
  current?: {
    time?: string;
    temperature_2m?: number;
    apparent_temperature?: number;
    precipitation?: number;
    weather_code?: number;
  };
  hourly?: {
    time?: string[];
    temperature_2m?: number[];
    precipitation_probability?: number[];
    precipitation?: number[];
    weather_code?: number[];
  };
  daily?: {
    time?: string[];
    temperature_2m_max?: number[];
    temperature_2m_min?: number[];
    precipitation_probability_max?: number[];
    precipitation_sum?: number[];
    sunrise?: string[];
    sunset?: string[];
    weather_code?: number[];
  };
}

export interface FrankfurterRawResponse {
  amount?: number;
  base?: string;
  date?: string;
  rates?: Record<string, number>;
}

const WMO_WEATHER_LABELS: Record<number, string> = {
  0: 'Clear sky',
  1: 'Mainly clear',
  2: 'Partly cloudy',
  3: 'Overcast',
  45: 'Foggy',
  48: 'Rime fog',
  51: 'Light drizzle',
  53: 'Moderate drizzle',
  55: 'Dense drizzle',
  61: 'Slight rain',
  63: 'Moderate rain',
  65: 'Heavy rain',
  80: 'Slight rain showers',
  81: 'Moderate rain showers',
  82: 'Heavy rain showers',
  95: 'Thunderstorm',
  96: 'Thunderstorm with hail',
  99: 'Severe thunderstorm',
};

export function weatherCodeToLabel(code: number): string {
  return WMO_WEATHER_LABELS[code] ?? 'Variable clouds / showers';
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

export function normalizeOpenMeteoResponse(
  raw: OpenMeteoRawResponse,
  fetchedAt: string,
): WeatherSection {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Weather response payload is empty or invalid');
  }

  const dailyTimes = raw.daily?.time ?? [];
  const targetDate = raw.current?.time?.slice(0, 10) ?? dailyTimes[0];

  if (!targetDate) {
    throw new Error('Weather response missing forecast date');
  }

  const hourlyTimes = raw.hourly?.time ?? [];
  const hourlyTemps = raw.hourly?.temperature_2m ?? [];
  const hourlyProb = raw.hourly?.precipitation_probability ?? [];
  const hourlyPrecip = raw.hourly?.precipitation ?? [];
  const hourlyCodes = raw.hourly?.weather_code ?? [];

  const hourlyAll: HourlyForecastPoint[] = [];
  const hourlyToday: HourlyForecastPoint[] = [];
  for (let i = 0; i < hourlyTimes.length; i += 1) {
    const time = hourlyTimes[i];
    if (!time) continue;
    const temperatureC = hourlyTemps[i];
    const precipitationProbability = hourlyProb[i];
    const precipitationMm = hourlyPrecip[i];
    const weatherCode = hourlyCodes[i] ?? 0;

    if (!isFiniteNumber(temperatureC)) continue;

    const point: HourlyForecastPoint = {
      time,
      temperatureC: Math.round(temperatureC * 10) / 10,
      precipitationProbability: isFiniteNumber(precipitationProbability)
        ? Math.max(0, Math.min(100, Math.round(precipitationProbability)))
        : 0,
      precipitationMm: isFiniteNumber(precipitationMm)
        ? Math.max(0, Math.round(precipitationMm * 10) / 10)
        : 0,
      weatherCode,
      conditionLabel: weatherCodeToLabel(weatherCode),
    };

    hourlyAll.push(point);
    if (time.startsWith(targetDate)) {
      hourlyToday.push(point);
    }
  }

  const dailyIdx = Math.max(
    0,
    dailyTimes.findIndex((d) => d === targetDate),
  );
  const maxTemp = raw.daily?.temperature_2m_max?.[dailyIdx];
  const minTemp = raw.daily?.temperature_2m_min?.[dailyIdx];

  if (!isFiniteNumber(maxTemp) || !isFiniteNumber(minTemp)) {
    throw new Error('Weather response missing daily high/low temperatures');
  }

  const dailyCode = raw.daily?.weather_code?.[dailyIdx] ?? 2;
  const dailyPrecipProbMax = raw.daily?.precipitation_probability_max?.[dailyIdx];
  const dailyPrecipSum = raw.daily?.precipitation_sum?.[dailyIdx];

  const currentValid =
    raw.current &&
    typeof raw.current.time === 'string' &&
    isFiniteNumber(raw.current.temperature_2m);

  const currentCode = raw.current?.weather_code ?? dailyCode;

  return {
    status: 'ok',
    source: OPEN_METEO_SOURCE,
    sourceUrl: OPEN_METEO_URL,
    attribution: OPEN_METEO_ATTRIBUTION,
    sourceUpdatedAt: raw.current?.time ?? `${targetDate}T00:00`,
    fetchedAt,
    errorSummary: null,
    data: {
      locationName: 'Johor Bahru, Malaysia',
      latitude: isFiniteNumber(raw.latitude) ? raw.latitude : 1.4927,
      longitude: isFiniteNumber(raw.longitude) ? raw.longitude : 103.7414,
      timezone: raw.timezone ?? 'Asia/Singapore',
      current: currentValid
        ? {
            time: raw.current!.time!,
            temperatureC: Math.round(raw.current!.temperature_2m! * 10) / 10,
            apparentTemperatureC: isFiniteNumber(raw.current!.apparent_temperature)
              ? Math.round(raw.current!.apparent_temperature * 10) / 10
              : Math.round(raw.current!.temperature_2m! * 10) / 10,
            precipitationMm: isFiniteNumber(raw.current!.precipitation)
              ? Math.max(0, Math.round(raw.current!.precipitation * 10) / 10)
              : 0,
            weatherCode: currentCode,
            conditionLabel: weatherCodeToLabel(currentCode),
          }
        : null,
      daily: {
        date: targetDate,
        tempMaxC: Math.round(maxTemp * 10) / 10,
        tempMinC: Math.round(minTemp * 10) / 10,
        precipitationProbabilityMax: isFiniteNumber(dailyPrecipProbMax)
          ? Math.max(0, Math.min(100, Math.round(dailyPrecipProbMax)))
          : 0,
        precipitationSumMm: isFiniteNumber(dailyPrecipSum)
          ? Math.max(0, Math.round(dailyPrecipSum * 10) / 10)
          : 0,
        sunrise: raw.daily?.sunrise?.[dailyIdx] ?? null,
        sunset: raw.daily?.sunset?.[dailyIdx] ?? null,
        weatherCode: dailyCode,
        conditionLabel: weatherCodeToLabel(dailyCode),
      },
      hourlyToday,
      hourly: hourlyAll,
    },
  };
}

export function normalizeFrankfurterResponse(
  raw: FrankfurterRawResponse,
  fetchedAt: string,
): FxSection {
  if (!raw || typeof raw !== 'object') {
    throw new Error('FX response payload is empty or invalid');
  }

  const rate = raw.rates?.MYR;
  const date = raw.date;

  if (raw.base !== 'SGD' || !isFiniteNumber(rate) || rate <= 0 || rate > 20 || !date) {
    throw new Error('FX response missing valid SGD/MYR rate or date');
  }

  return {
    status: 'ok',
    source: FRANKFURTER_SOURCE,
    sourceUrl: FRANKFURTER_URL,
    attribution: FRANKFURTER_ATTRIBUTION,
    sourceUpdatedAt: date,
    fetchedAt,
    errorSummary: null,
    data: {
      base: 'SGD',
      quote: 'MYR',
      rate: Math.round(rate * 10000) / 10000,
      rateDate: date,
      note: 'ECB reference rate via Frankfurter. Money-changer and card rates differ.',
    },
  };
}

export function buildWeatherFallbackSection(
  previous: AppSnapshot | null,
  friendlyReason = 'Forecast refresh temporarily unavailable.',
): WeatherSection {
  if (previous?.weather?.data) {
    return {
      ...previous.weather,
      status: 'stale',
      errorSummary: friendlyReason,
    };
  }
  return {
    status: 'unavailable',
    source: OPEN_METEO_SOURCE,
    sourceUrl: OPEN_METEO_URL,
    attribution: OPEN_METEO_ATTRIBUTION,
    sourceUpdatedAt: null,
    fetchedAt: null,
    errorSummary: friendlyReason,
    data: null,
  };
}

export function buildFxFallbackSection(
  previous: AppSnapshot | null,
  friendlyReason = 'Reference rate refresh temporarily unavailable.',
): FxSection {
  if (previous?.fx?.data) {
    return {
      ...previous.fx,
      status: 'stale',
      errorSummary: friendlyReason,
    };
  }
  return {
    status: 'unavailable',
    source: FRANKFURTER_SOURCE,
    sourceUrl: FRANKFURTER_URL,
    attribution: FRANKFURTER_ATTRIBUTION,
    sourceUpdatedAt: null,
    fetchedAt: null,
    errorSummary: friendlyReason,
    data: null,
  };
}

export function isValidSnapshot(value: unknown): value is AppSnapshot {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<AppSnapshot>;
  return (
    candidate.schemaVersion === 1 &&
    typeof candidate.generatedAt === 'string' &&
    Boolean(candidate.weather) &&
    Boolean(candidate.fx)
  );
}

export function assembleSnapshot(params: {
  weather: WeatherSection;
  fx: FxSection;
  generatedAt: string;
  mode: 'live' | 'fixture';
}): AppSnapshot {
  return {
    schemaVersion: 1,
    generatedAt: params.generatedAt,
    mode: params.mode,
    weather: params.weather,
    fx: params.fx,
  };
}
