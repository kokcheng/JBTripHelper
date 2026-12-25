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
import {
  getEffectiveFxStatus,
  getEffectiveWeatherStatus,
  selectNextHours,
  summarizeRainWindow,
} from '../../src/lib/snapshot';

function loadFixture<T>(name: string): T {
  const fullPath = resolve(process.cwd(), 'fixtures', name);
  return JSON.parse(readFileSync(fullPath, 'utf8')) as T;
}

describe('Snapshot normalization, 12h weather rollover, fallback, and base-path URLs', () => {
  it('normalizes Open-Meteo 48h hourly and Frankfurter fixture responses into valid schema v1 snapshot', () => {
    const rawWeather = loadFixture<OpenMeteoRawResponse>('open-meteo-sample.json');
    const rawFx = loadFixture<FrankfurterRawResponse>('frankfurter-sample.json');
    const fetchedAt = '2026-12-25T10:17:00.000Z';

    const weather = normalizeOpenMeteoResponse(rawWeather, fetchedAt);
    const fx = normalizeFrankfurterResponse(rawFx, fetchedAt);
    const snapshot = assembleSnapshot({ weather, fx, generatedAt: fetchedAt, mode: 'live' });

    expect(isValidSnapshot(snapshot)).toBe(true);
    expect(snapshot.weather.status).toBe('ok');
    expect(snapshot.weather.data?.daily?.tempMaxC).toBe(32.1);
    expect(snapshot.weather.data?.hourlyToday.length).toBe(24);
    expect(snapshot.weather.data?.hourly?.length).toBe(48);
    expect(snapshot.fx.status).toBe('ok');
    expect(snapshot.fx.data?.rate).toBe(3.3145);
  });

  it('selects next 12 hours in the evening rolling into tomorrow and matches rain narrative', () => {
    const rawWeather = loadFixture<OpenMeteoRawResponse>('open-meteo-sample.json');
    const weather = normalizeOpenMeteoResponse(rawWeather, '2026-12-25T10:30:00.000Z');

    // Mock 6:31 pm SGT on 25 Dec 2026 (10:31 UTC)
    const eveningNow = new Date('2026-12-25T10:31:00.000Z');
    const next12 = selectNextHours(weather.data, eveningNow, 12);

    expect(next12.points).toHaveLength(12);
    expect(next12.points[0]?.time).toBe('2026-12-25T18:00');
    expect(next12.points[11]?.time).toBe('2026-12-26T05:00');
    expect(next12.rollsIntoTomorrow).toBe(true);
    expect(next12.isHistoricalFallback).toBe(false);

    // Rain summary computed from the exact 12-hour window must match 18:00..21:00 rain (not afternoon 1:00 pm!)
    const rain = summarizeRainWindow(next12.points, {
      nowDate: '2026-12-25',
      isHistoricalFallback: next12.isHistoricalFallback,
    });
    expect(rain.rainLikely).toBe(true);
    expect(rain.peakChance).toBe(70);
    expect(rain.summary).toContain('this evening');
    expect(rain.summary.replace(/\u00A0/g, ' ')).toContain('6:00 pm – 9:00 pm');
    expect(rain.summary).not.toContain('1:00');
  });

  it('handles overnight rain spanning into tomorrow and dry 12-hour windows', () => {
    const overnightPoints = [
      { time: '2026-12-25T22:00', temperatureC: 26, precipitationProbability: 60, precipitationMm: 1.4, weatherCode: 80, conditionLabel: 'Slight rain showers' },
      { time: '2026-12-25T23:00', temperatureC: 26, precipitationProbability: 65, precipitationMm: 1.8, weatherCode: 80, conditionLabel: 'Slight rain showers' },
      { time: '2026-12-26T00:00', temperatureC: 25, precipitationProbability: 55, precipitationMm: 1.0, weatherCode: 80, conditionLabel: 'Slight rain showers' },
      { time: '2026-12-26T01:00', temperatureC: 25, precipitationProbability: 20, precipitationMm: 0, weatherCode: 2, conditionLabel: 'Partly cloudy' },
    ];
    const overnightSummary = summarizeRainWindow(overnightPoints, { nowDate: '2026-12-25' });
    expect(overnightSummary.rainLikely).toBe(true);
    expect(overnightSummary.summary).toContain('tonight into tomorrow');
    expect(overnightSummary.summary).toContain('26 Dec');

    const dryPoints = [
      { time: '2026-12-25T18:00', temperatureC: 28, precipitationProbability: 15, precipitationMm: 0, weatherCode: 2, conditionLabel: 'Partly cloudy' },
      { time: '2026-12-25T19:00', temperatureC: 27, precipitationProbability: 20, precipitationMm: 0, weatherCode: 2, conditionLabel: 'Partly cloudy' },
    ];
    const drySummary = summarizeRainWindow(dryPoints, { nowDate: '2026-12-25' });
    expect(drySummary.rainLikely).toBe(false);
    expect(drySummary.summary).toContain('Low rain chance');
  });

  it('falls back to historical snapshot hours gracefully when snapshot is older than current time', () => {
    const rawWeather = loadFixture<OpenMeteoRawResponse>('open-meteo-sample.json');
    const weather = normalizeOpenMeteoResponse(rawWeather, '2026-12-25T10:30:00.000Z');
    const daysLater = new Date('2026-12-29T10:00:00.000Z');
    const selection = selectNextHours(weather.data, daysLater, 12);

    expect(selection.isHistoricalFallback).toBe(true);
    expect(selection.points).toHaveLength(12);
    expect(selection.points[11]?.time).toBe('2026-12-26T23:00');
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
    expect(getSampleSnapshotUrl('/JBTripHelper/')).toBe('/JBTripHelper/data/snapshot.sample.json');
    expect(buildBasePathUrl('/icons/icon-192.png', '/JBTripHelper/')).toBe(
      '/JBTripHelper/icons/icon-192.png',
    );
  });
});
