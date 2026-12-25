import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import type { AppSnapshot, FxSection, WeatherSection } from '../src/types/snapshot.ts';
import {
  assembleSnapshot,
  buildFxFallbackSection,
  buildWeatherFallbackSection,
  isValidSnapshot,
  normalizeFrankfurterResponse,
  normalizeOpenMeteoResponse,
  type FrankfurterRawResponse,
  type OpenMeteoRawResponse,
} from './normalize-snapshot.ts';

// Johor Bahru (JB Sentral / city centre) coordinates
const JB_LAT = 1.4628;
const JB_LON = 103.7634;

const OPEN_METEO_ENDPOINT =
  `https://api.open-meteo.com/v1/forecast?latitude=${JB_LAT}&longitude=${JB_LON}` +
  '&current=temperature_2m,apparent_temperature,precipitation,weather_code' +
  '&hourly=temperature_2m,precipitation_probability,precipitation,weather_code' +
  '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,sunrise,sunset' +
  '&timezone=Asia%2FSingapore&forecast_days=2';

const FRANKFURTER_ENDPOINT = 'https://api.frankfurter.dev/v1/latest?base=SGD&symbols=MYR';

const TIMEOUT_MS = 12_000;

async function fetchJsonWithTimeout<T>(url: string, label: string): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'jb-trip-helper-snapshot-builder/0.1 (GitHub Actions)',
      },
    });
    if (!response.ok) {
      throw new Error(`${label} returned HTTP ${response.status}`);
    }
    return (await response.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

async function loadPreviousSnapshot(url?: string): Promise<AppSnapshot | null> {
  if (!url) return null;
  try {
    const raw = await fetchJsonWithTimeout<unknown>(url, 'Previous snapshot');
    if (isValidSnapshot(raw)) {
      console.log(`Loaded previous deployed snapshot from ${url} for fallback if needed.`);
      return raw;
    }
    console.warn('Previous snapshot URL returned unexpected schema; ignoring.');
    return null;
  } catch (error) {
    console.warn(
      `Could not load previous snapshot from ${url}: ${error instanceof Error ? error.message : String(error)}`,
    );
    return null;
  }
}

function readFixtureJson<T>(relativePath: string): T {
  const absPath = resolve(process.cwd(), relativePath);
  return JSON.parse(readFileSync(absPath, 'utf8')) as T;
}

async function main(): Promise<void> {
  const useFixture = process.argv.includes('--fixture') || process.env.FETCH_MODE === 'fixture';
  const outputPath = resolve(
    process.cwd(),
    process.env.SNAPSHOT_OUTPUT_PATH ?? 'public/data/snapshot.json',
  );
  const generatedAt = new Date().toISOString();

  let weather: WeatherSection;
  let fx: FxSection;
  let liveSuccessCount = 0;

  if (useFixture) {
    console.log('Running fetch-data in fixture mode (no external network requests).');
    const rawWeather = readFixtureJson<OpenMeteoRawResponse>('fixtures/open-meteo-sample.json');
    const rawFx = readFixtureJson<FrankfurterRawResponse>('fixtures/frankfurter-sample.json');
    weather = normalizeOpenMeteoResponse(rawWeather, generatedAt);
    fx = normalizeFrankfurterResponse(rawFx, generatedAt);
    liveSuccessCount = 2;
  } else {
    const previousSnapshot = await loadPreviousSnapshot(process.env.PREVIOUS_SNAPSHOT_URL);

    const [weatherResult, fxResult] = await Promise.allSettled([
      fetchJsonWithTimeout<OpenMeteoRawResponse>(OPEN_METEO_ENDPOINT, 'Open-Meteo'),
      fetchJsonWithTimeout<FrankfurterRawResponse>(FRANKFURTER_ENDPOINT, 'Frankfurter'),
    ]);

    if (weatherResult.status === 'fulfilled') {
      try {
        weather = normalizeOpenMeteoResponse(weatherResult.value, generatedAt);
        liveSuccessCount += 1;
        console.log('Weather snapshot fetched and normalized successfully.');
      } catch (error) {
        console.error(
          `Weather normalization failed: ${error instanceof Error ? error.message : String(error)}`,
        );
        weather = buildWeatherFallbackSection(
          previousSnapshot,
          'Showing the last saved forecast because the latest refresh was unavailable.',
        );
      }
    } else {
      console.error(
        `Weather fetch failed: ${weatherResult.reason instanceof Error ? weatherResult.reason.message : String(weatherResult.reason)}`,
      );
      weather = buildWeatherFallbackSection(
        previousSnapshot,
        'Showing the last saved forecast because the latest refresh was unavailable.',
      );
    }

    if (fxResult.status === 'fulfilled') {
      try {
        fx = normalizeFrankfurterResponse(fxResult.value, generatedAt);
        liveSuccessCount += 1;
        console.log('FX snapshot fetched and normalized successfully.');
      } catch (error) {
        console.error(
          `FX normalization failed: ${error instanceof Error ? error.message : String(error)}`,
        );
        fx = buildFxFallbackSection(
          previousSnapshot,
          'Showing the last saved reference rate because the latest refresh was unavailable.',
        );
      }
    } else {
      console.error(
        `FX fetch failed: ${fxResult.reason instanceof Error ? fxResult.reason.message : String(fxResult.reason)}`,
      );
      fx = buildFxFallbackSection(
        previousSnapshot,
        'Showing the last saved reference rate because the latest refresh was unavailable.',
      );
    }

    if (liveSuccessCount === 0) {
      console.error(
        'All live data sources failed. Exiting non-zero so GitHub Pages keeps the previous deployment live.',
      );
      process.exit(1);
    }
  }

  const snapshot = assembleSnapshot({
    weather,
    fx,
    generatedAt,
    mode: useFixture ? 'fixture' : 'live',
  });

  mkdirSync(dirname(outputPath), { recursive: true });
  writeFileSync(outputPath, `${JSON.stringify(snapshot, null, 2)}\n`, 'utf8');
  console.log(
    `Wrote snapshot (${snapshot.mode}, weather=${snapshot.weather.status}, fx=${snapshot.fx.status}) to ${outputPath}`,
  );
}

main().catch((error) => {
  console.error('Unhandled error in fetch-data:', error);
  process.exit(1);
});
