import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  assembleSnapshot,
  buildFxFallbackSection,
  buildWeatherFallbackSection,
  isValidSnapshot,
  normalizeFrankfurterResponse,
  normalizeOpenMeteoResponse,
  type FrankfurterRawResponse,
  type OpenMeteoRawResponse,
} from '../../scripts/normalize-snapshot';
import { buildBasePathUrl, getSampleSnapshotUrl, getSnapshotUrl } from '../../src/lib/baseUrl';
import { getEffectiveFxStatus, getEffectiveWeatherStatus, summarizeRainWindow } from '../../src/lib/snapshot';

function loadFixture<T>(name: string): T {
  const fullPath = resolve(process.cwd(), 'fixtures', name);
  return JSON.parse(readFileSync(fullPath, 'utf8')) as T;
}

describe('Snapshot normalization, fallback, and GitHub Pages base-path URLs', () => {
  it('normalizes Open-Meteo and Frankfurter fixture responses into valid schema v1 snapshot', () => {
    const rawWeather = loadFixture<OpenMeteoRawResponse>('open-meteo-sample.json');
    const rawFx = loadFixture<FrankfurterRawResponse>('frankfurter-sample.json');
    const fetchedAt = '2026-12-25T09:17:00.000Z';

    const weather = normalizeOpenMeteoResponse(rawWeather, fetchedAt);
    const fx = normalizeFrankfurterResponse(rawFx, fetchedAt);
    const snapshot = assembleSnapshot({ weather, fx, generatedAt: fetchedAt, mode: 'live' });

    expect(isValidSnapshot(snapshot)).toBe(true);
    expect(snapshot.weather.status).toBe('ok');
    expect(snapshot.weather.data?.daily?.tempMaxC).toBe(32.1);
    expect(snapshot.weather.data?.hourlyToday.length).toBeGreaterThan(10);
    expect(snapshot.fx.status).toBe('ok');
    expect(snapshot.fx.data?.rate).toBe(3.3145);

    const rain = summarizeRainWindow(snapshot.weather.data?.hourlyToday ?? []);
    expect(rain.rainLikely).toBe(true);
    expect(rain.peakChance).toBe(80);
  });

  it('falls back to stale previous section when one source fails, or unavailable if none exists', () => {
    const previous = assembleSnapshot({
      weather: normalizeOpenMeteoResponse(
        loadFixture<OpenMeteoRawResponse>('open-meteo-sample.json'),
        '2026-12-25T06:00:00.000Z',
      ),
      fx: normalizeFrankfurterResponse(
        loadFixture<FrankfurterRawResponse>('frankfurter-sample.json'),
        '2026-12-25T06:00:00.000Z',
      ),
      generatedAt: '2026-12-25T06:00:00.000Z',
      mode: 'live',
    });

    const staleWeather = buildWeatherFallbackSection(previous);
    expect(staleWeather.status).toBe('stale');
    expect(staleWeather.data?.daily?.tempMaxC).toBe(32.1);

    const unavailableFx = buildFxFallbackSection(null);
    expect(unavailableFx.status).toBe('unavailable');
    expect(unavailableFx.data).toBeNull();
    // Ensure friendly wording without raw HTTP error codes
    expect(unavailableFx.errorSummary).not.toMatch(/HTTP|500|404|ECONN/i);
  });

  it('marks old snapshots stale based on age thresholds', () => {
    const snapshot = assembleSnapshot({
      weather: normalizeOpenMeteoResponse(
        loadFixture<OpenMeteoRawResponse>('open-meteo-sample.json'),
        '2026-12-25T01:00:00.000Z',
      ),
      fx: normalizeFrankfurterResponse(
        loadFixture<FrankfurterRawResponse>('frankfurter-sample.json'),
        '2026-12-25T01:00:00.000Z',
      ),
      generatedAt: '2026-12-25T01:00:00.000Z',
      mode: 'live',
    });

    const fiveHoursLater = new Date('2026-12-25T06:00:00.000Z');
    expect(getEffectiveWeatherStatus(snapshot, fiveHoursLater)).toBe('stale');
    expect(getEffectiveFxStatus(snapshot, fiveHoursLater)).toBe('ok');

    const twoDaysLater = new Date('2026-12-27T02:00:00.000Z');
    expect(getEffectiveFxStatus(snapshot, twoDaysLater)).toBe('stale');
  });

  it('constructs snapshot URLs respecting GitHub Pages repository subpaths', () => {
    expect(getSnapshotUrl('/')).toBe('/data/snapshot.json');
    expect(getSnapshotUrl('/JBTripHelper/')).toBe('/JBTripHelper/data/snapshot.json');
    expect(getSnapshotUrl('/jb-trip-helper')).toBe('/jb-trip-helper/data/snapshot.json');
    expect(getSampleSnapshotUrl('/jb-trip-helper/')).toBe('/jb-trip-helper/data/snapshot.sample.json');
    expect(buildBasePathUrl('/icons/icon-192.png', '/jb-trip-helper/')).toBe(
      '/jb-trip-helper/icons/icon-192.png',
    );
  });
});
