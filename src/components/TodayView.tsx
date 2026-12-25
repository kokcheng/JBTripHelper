import {
  ArrowLeftRight,
  ArrowRight,
  Bus,
  CalendarPlus,
  Car,
  CloudRain,
  Clock,
  ExternalLink,
  RefreshCw,
  Sun,
  TrainFront,
  Umbrella,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { KTM_SHUTTLE_TEBRAU } from '../data/ktmTimetable';
import { getOfficialLinkById } from '../data/officialLinks';
import { getTypicalPeakGuidance } from '../data/peakGuidance';
import { getMdacGuidanceForDate } from '../lib/checklistLogic';
import {
  convertMyrToSgd,
  convertSgdToMyr,
  formatMyr,
  formatSgd,
  resolveEffectiveRate,
} from '../lib/money';
import { calculateOutboundPlan, getNextKtmDepartures } from '../lib/planner';
import {
  getEffectiveFxStatus,
  getEffectiveWeatherStatus,
  selectNextHours,
  summarizeRainWindow,
} from '../lib/snapshot';
import {
  formatHHMM12h,
  formatSgTimestamp,
  formatShortDayLabel,
  formatTripDateDisplay,
  getCurrentSgMinutes,
  getTodaySgDate,
  parseTimeToMinutes,
} from '../lib/time';
import type { AppSnapshot } from '../types/snapshot';
import type { CrossingId, MoneyState, TabId, TransportMode, TripPlanState } from '../types/trip';
import { AdSlotPlaceholder } from './AdSlotPlaceholder';
import { StatusBadge } from './StatusBadge';

interface TodayViewProps {
  trip: TripPlanState;
  money: MoneyState;
  snapshot: AppSnapshot | null;
  snapshotLoading: boolean;
  isOffline: boolean;
  onUpdateTrip: (patch: Partial<TripPlanState>) => void;
  onSetManualRate: (rate: number | null) => void;
  onSetConverter: (patch: {
    converterAmount?: string;
    converterDirection?: 'SGD_TO_MYR' | 'MYR_TO_SGD';
  }) => void;
  onRefreshSnapshot: () => void;
  onNavigate: (tab: TabId) => void;
}

export function TodayView({
  trip,
  money,
  snapshot,
  snapshotLoading,
  isOffline,
  onUpdateTrip,
  onSetManualRate,
  onSetConverter,
  onRefreshSnapshot,
  onNavigate,
}: TodayViewProps) {
  const [rateDraft, setRateDraft] = useState<string>(
    money.manualRateOverride ? String(money.manualRateOverride) : '',
  );

  const now = useMemo(() => new Date(), []);
  const nowSgMinutes = getCurrentSgMinutes(now);
  const todaySgDate = getTodaySgDate(now);
  const isTripToday = trip.tripDate === todaySgDate;

  const outbound = useMemo(
    () =>
      calculateOutboundPlan({
        crossing: trip.crossing,
        transportMode: trip.transportMode,
        startAreaId: trip.startAreaId,
        customSgTravelMinutes: trip.customSgTravelMinutes,
        targetArrivalJb: trip.targetArrivalJb,
        bufferPreset: trip.bufferPreset,
        customBufferMinutes: trip.customBufferMinutes,
        tripDate: trip.tripDate,
        todaySgDate,
        currentSgMinutes: nowSgMinutes,
      }),
    [trip, todaySgDate, nowSgMinutes],
  );

  const mdac = useMemo(() => getMdacGuidanceForDate(trip.tripDate), [trip.tripDate]);

  const peakAdvice = useMemo(
    () =>
      getTypicalPeakGuidance({
        tripDate: trip.tripDate,
        crossing: outbound.crossing,
        transportMode: trip.transportMode,
        targetArrivalHour: Math.floor(parseTimeToMinutes(trip.targetArrivalJb) / 60),
      }),
    [trip.tripDate, outbound.crossing, trip.transportMode, trip.targetArrivalJb],
  );

  const ktmSummary = useMemo(() => getNextKtmDepartures(nowSgMinutes, 3), [nowSgMinutes]);

  const isInitialLoading = snapshotLoading && !snapshot;
  const weatherStatus = snapshot ? getEffectiveWeatherStatus(snapshot, now) : 'unavailable';
  const fxStatus = snapshot ? getEffectiveFxStatus(snapshot, now) : 'unavailable';

  // Next 12 consecutive hours rolling into tomorrow — drives BOTH the hourly strip and rain narrative
  const nextHours = useMemo(
    () => selectNextHours(snapshot?.weather.data, now, 12),
    [snapshot, now],
  );

  const rainSummary = useMemo(
    () =>
      summarizeRainWindow(nextHours.points, {
        nowDate: todaySgDate,
        isHistoricalFallback: nextHours.isHistoricalFallback,
      }),
    [nextHours, todaySgDate],
  );

  const effectiveRate = resolveEffectiveRate(
    snapshot?.fx.data?.rate ?? null,
    money.manualRateOverride,
  );

  const numericConverterAmount = Number(money.converterAmount) || 0;
  const convertedResult =
    effectiveRate.rate && numericConverterAmount > 0
      ? money.converterDirection === 'SGD_TO_MYR'
        ? formatMyr(convertSgdToMyr(numericConverterAmount, effectiveRate.rate))
        : formatSgd(convertMyrToSgd(numericConverterAmount, effectiveRate.rate))
      : '—';

  const summarySentence = useMemo(() => {
    let leavePart: string;
    if (outbound.timeStatus === 'passed') {
      leavePart = outbound.nextFeasible
        ? `${outbound.statusHeadline ?? 'That plan has passed'}. ${outbound.nextFeasible.summary}`
        : `${outbound.statusHeadline ?? 'That plan has passed'}. Adjust your target time or switch to tomorrow.`;
    } else if (outbound.timeStatus === 'tight') {
      leavePart = `${outbound.statusHeadline ?? 'Leave now'}. ${outbound.statusDetail ?? ''}`;
    } else if (outbound.mode === 'train' && outbound.matchedKtmTrain) {
      leavePart = `Leave by ${outbound.leaveHomeDisplay} for the ${formatHHMM12h(outbound.matchedKtmTrain.train.departureTime)} KTM (${outbound.matchedKtmTrain.train.trainNumber}; gate closes ${outbound.matchedKtmTrain.gateClosesDisplay}).`;
    } else {
      leavePart = `Leave by ${outbound.leaveHomeDisplay} via ${outbound.crossing === 'woodlands' ? 'Woodlands' : 'Tuas'} to reach JB around ${outbound.arriveJbDisplay}.`;
    }

    const weatherPart = isInitialLoading
      ? 'Loading JB weather snapshot…'
      : snapshot?.weather.data
        ? rainSummary.summary
        : 'JB weather snapshot not loaded yet — pack a light umbrella just in case.';

    const fxPart = isInitialLoading
      ? ''
      : effectiveRate.rate
        ? `S$1 = RM${effectiveRate.rate.toFixed(2)} (${effectiveRate.source === 'manual' ? 'your rate' : 'reference'}).`
        : 'FX reference rate unavailable offline — set your own rate below.';

    return [leavePart, weatherPart, fxPart, mdac.shortSummary].filter(Boolean).join(' ');
  }, [outbound, isInitialLoading, snapshot, rainSummary, effectiveRate, mdac]);

  const ltaCamerasLink = getOfficialLinkById('lta-cameras');
  const icaLink = getOfficialLinkById('ica-checkpoints');

  const handleApplyManualRate = () => {
    const parsed = Number(rateDraft);
    if (Number.isFinite(parsed) && parsed > 0.5 && parsed < 20) {
      onSetManualRate(Math.round(parsed * 10000) / 10000);
    }
  };

  const handleApplyNextFeasible = () => {
    const next = outbound.nextFeasible;
    if (!next) return;
    if (next.kind === 'train' || next.kind === 'road') {
      onUpdateTrip({ targetArrivalJb: next.targetArrivalJb });
    } else if (next.kind === 'tomorrow') {
      onUpdateTrip({ tripDate: next.tomorrowDate });
    }
  };

  const heroBoxStyle =
    outbound.timeStatus === 'passed'
      ? { backgroundColor: 'var(--warn-bg)', borderColor: 'var(--warn-ink)' }
      : outbound.timeStatus === 'tight'
        ? { backgroundColor: 'var(--warn-bg)', borderColor: 'var(--warn-ink)' }
        : { backgroundColor: 'var(--brand-soft)', borderColor: 'var(--brand)' };

  return (
    <div className="space-y-5">
      {/* Page Title & Quick Trip Selector */}
      <section className="app-card p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
              Your JB Day-Trip Brief
            </h1>
            <p className="mt-0.5 text-sm" style={{ color: 'var(--muted)' }}>
              {formatTripDateDisplay(trip.tripDate)} · SGT / MYT (UTC+8)
            </p>
          </div>
          <button
            type="button"
            onClick={onRefreshSnapshot}
            disabled={isOffline || snapshotLoading}
            className="app-btn-secondary shrink-0 text-xs disabled:opacity-60"
            aria-label="Refresh weather and exchange rate snapshot"
          >
            <RefreshCw
              className={`h-4 w-4 ${snapshotLoading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>
              {isOffline
                ? 'Offline'
                : snapshotLoading
                  ? 'Loading…'
                  : 'Refresh snapshot'}
            </span>
          </button>
        </div>

        {/* Trip Date, Transport Mode, Crossing controls */}
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div className="min-w-0">
            <label htmlFor="today-trip-date" className="mb-1 block text-xs font-semibold">
              Trip date
            </label>
            <input
              id="today-trip-date"
              type="date"
              value={trip.tripDate}
              onChange={(e) => e.target.value && onUpdateTrip({ tripDate: e.target.value })}
              className="app-input"
            />
          </div>

          <div className="min-w-0">
            <span className="mb-1 block text-xs font-semibold">Transport mode</span>
            <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Transport mode">
              {(
                [
                  { id: 'train', label: 'Train', icon: TrainFront },
                  { id: 'bus', label: 'Bus', icon: Bus },
                  { id: 'car', label: 'Car', icon: Car },
                ] as Array<{ id: TransportMode; label: string; icon: typeof TrainFront }>
              ).map((mode) => {
                const Icon = mode.icon;
                const active = trip.transportMode === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onUpdateTrip({ transportMode: mode.id })}
                    className="flex min-h-11 min-w-0 items-center justify-center gap-1 rounded-xl border px-2 text-xs font-semibold transition-colors"
                    style={
                      active
                        ? {
                            backgroundColor: 'var(--brand)',
                            color: 'var(--brand-ink)',
                            borderColor: 'var(--brand)',
                          }
                        : {
                            backgroundColor: 'var(--surface)',
                            color: 'var(--ink)',
                            borderColor: 'var(--border)',
                          }
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{mode.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="min-w-0">
            <span className="mb-1 block text-xs font-semibold">Crossing</span>
            <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Border crossing">
              {(
                [
                  { id: 'woodlands', label: 'Woodlands' },
                  { id: 'tuas', label: 'Tuas 2nd Link' },
                ] as Array<{ id: CrossingId; label: string }>
              ).map((c) => {
                const disabled = trip.transportMode === 'train' && c.id === 'tuas';
                const active = outbound.crossing === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    disabled={disabled}
                    aria-pressed={active}
                    onClick={() => onUpdateTrip({ crossing: c.id })}
                    className="min-h-11 min-w-0 rounded-xl border px-2 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45"
                    style={
                      active
                        ? {
                            backgroundColor: 'var(--brand-soft)',
                            color: 'var(--brand)',
                            borderColor: 'var(--brand)',
                          }
                        : {
                            backgroundColor: 'var(--surface)',
                            color: 'var(--ink)',
                            borderColor: 'var(--border)',
                          }
                    }
                  >
                    <span className="truncate">{c.label}</span>
                  </button>
                );
              })}
            </div>
            {trip.transportMode === 'train' && (
              <p className="mt-1 text-[11px]" style={{ color: 'var(--muted)' }}>
                KTM Shuttle Tebrau runs via Woodlands only.
              </p>
            )}
          </div>
        </div>
      </section>

      {/* Plain-English Summary Hero Card */}
      <section
        aria-label="Plain-English trip summary"
        className="app-card p-4 sm:p-5"
        style={heroBoxStyle}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            {outbound.timeStatus === 'passed' ? (
              <>
                <StatusBadge tone="warn" label="Plan passed" />
                <p className="mt-2 text-xl font-extrabold tracking-tight sm:text-2xl">
                  {outbound.statusHeadline ?? 'That plan has passed'}
                </p>
                {outbound.statusDetail && (
                  <p className="mt-1 text-xs font-medium" style={{ color: 'var(--warn-ink)' }}>
                    {outbound.statusDetail}
                  </p>
                )}
              </>
            ) : outbound.timeStatus === 'tight' ? (
              <>
                <StatusBadge tone="warn" label="Tight window" />
                <p className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">
                  Leave now
                </p>
                <p className="mt-0.5 text-xs font-medium" style={{ color: 'var(--warn-ink)' }}>
                  Planned leave-by ({outbound.leaveHomeDisplay}) passed · {outbound.statusDetail}
                </p>
              </>
            ) : (
              <>
                <p
                  className="text-xs font-semibold uppercase tracking-wider"
                  style={{ color: 'var(--brand)' }}
                >
                  Recommended leave home time
                </p>
                <p className="tabular-nums mt-1 whitespace-nowrap text-3xl font-extrabold tracking-tight sm:text-4xl">
                  {outbound.leaveHomeDisplay}
                </p>
              </>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {outbound.nextFeasible && (
              <button
                type="button"
                onClick={handleApplyNextFeasible}
                className="app-btn-primary text-xs sm:text-sm"
              >
                {outbound.nextFeasible.kind === 'tomorrow' ? (
                  <>
                    <CalendarPlus className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Plan for tomorrow</span>
                  </>
                ) : outbound.nextFeasible.kind === 'train' ? (
                  <>
                    <TrainFront className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>
                      Next KTM ({outbound.nextFeasible.train.trainNumber} ·{' '}
                      {formatHHMM12h(outbound.nextFeasible.train.departureTime)})
                    </span>
                  </>
                ) : (
                  <>
                    <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Use next window</span>
                  </>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('plan')}
              className={outbound.nextFeasible ? 'app-btn-secondary text-xs sm:text-sm' : 'app-btn-primary text-xs sm:text-sm'}
            >
              <span>Adjust plan</span>
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('checklist')}
              className="app-btn-secondary text-xs sm:text-sm"
            >
              Checklist
            </button>
          </div>
        </div>
        <p className="mt-3 text-sm leading-relaxed sm:text-base">{summarySentence}</p>
      </section>

      {/* Two-column grid on desktop: Weather + FX */}
      <div className="grid gap-5 md:grid-cols-2">
        {/* JB Weather Snapshot Card */}
        <section className="app-card p-4 sm:p-5" aria-labelledby="weather-heading">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 id="weather-heading" className="text-base font-bold">
                Johor Bahru Weather
              </h2>
              <p className="text-xs" style={{ color: 'var(--muted)' }}>
                Forecast snapshot (not live)
              </p>
            </div>
            <StatusBadge
              tone={
                isInitialLoading
                  ? 'neutral'
                  : weatherStatus === 'ok'
                    ? 'ok'
                    : weatherStatus === 'stale'
                      ? 'warn'
                      : 'danger'
              }
              label={
                isInitialLoading
                  ? 'Loading snapshot…'
                  : weatherStatus === 'ok'
                    ? 'Fresh snapshot'
                    : weatherStatus === 'stale'
                      ? 'Stale snapshot'
                      : 'Unavailable'
              }
            />
          </div>

          {isInitialLoading ? (
            <div className="mt-4 space-y-2.5 animate-pulse" aria-busy="true">
              <div className="h-10 w-36 rounded-lg" style={{ backgroundColor: 'var(--surface-subtle)' }} />
              <div className="h-4 w-full rounded" style={{ backgroundColor: 'var(--surface-subtle)' }} />
              <div className="h-16 w-full rounded-xl" style={{ backgroundColor: 'var(--surface-subtle)' }} />
            </div>
          ) : snapshot?.weather.data ? (
            <div className="mt-4 space-y-4">
              <div className="flex items-end justify-between gap-3">
                <div className="flex items-center gap-3">
                  {rainSummary.rainLikely ? (
                    <CloudRain
                      className="h-9 w-9 shrink-0"
                      style={{ color: 'var(--brand)' }}
                      aria-hidden="true"
                    />
                  ) : (
                    <Sun
                      className="h-9 w-9 shrink-0"
                      style={{ color: 'var(--brand)' }}
                      aria-hidden="true"
                    />
                  )}
                  <div>
                    <p className="tabular-nums text-3xl font-extrabold leading-none">
                      {snapshot.weather.data.current
                        ? `${Math.round(snapshot.weather.data.current.temperatureC)}°C`
                        : `${Math.round(snapshot.weather.data.daily?.tempMaxC ?? 31)}°C`}
                    </p>
                    <p className="mt-1 text-sm font-medium">
                      {snapshot.weather.data.current?.conditionLabel ??
                        snapshot.weather.data.daily?.conditionLabel}
                    </p>
                  </div>
                </div>
                {snapshot.weather.data.daily && (
                  <div className="tabular-nums text-right text-xs" style={{ color: 'var(--muted)' }}>
                    <p className="font-semibold" style={{ color: 'var(--ink)' }}>
                      H {Math.round(snapshot.weather.data.daily.tempMaxC)}° · L{' '}
                      {Math.round(snapshot.weather.data.daily.tempMinC)}°
                    </p>
                    {snapshot.weather.data.daily.sunrise && snapshot.weather.data.daily.sunset && (
                      <p className="whitespace-nowrap">
                        Sun {formatHHMM12h(snapshot.weather.data.daily.sunrise.slice(11, 16))} –{' '}
                        {formatHHMM12h(snapshot.weather.data.daily.sunset.slice(11, 16))}
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div
                className="flex items-start gap-2 rounded-xl p-3 text-xs font-medium"
                style={{
                  backgroundColor: rainSummary.rainLikely ? 'var(--warn-bg)' : 'var(--ok-bg)',
                  color: rainSummary.rainLikely ? 'var(--warn-ink)' : 'var(--ok-ink)',
                }}
              >
                <Umbrella className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{rainSummary.summary}</span>
              </div>

              {/* Next 12 consecutive hours rolling into tomorrow */}
              {nextHours.points.length > 0 ? (
                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold" style={{ color: 'var(--muted)' }}>
                      {nextHours.isHistoricalFallback
                        ? 'Saved hourly forecast (older snapshot, SGT)'
                        : nextHours.rollsIntoTomorrow
                          ? 'Next 12 hours (rolls into tomorrow · SGT)'
                          : 'Next 12 hours (SGT)'}
                    </p>
                  </div>
                  <div
                    className="flex gap-2 overflow-x-auto pb-1.5"
                    aria-label="Hourly weather forecast for the next 12 hours"
                  >
                    {nextHours.points.map((pt, idx) => {
                      const ptDate = pt.time.slice(0, 10);
                      const prevDate = idx > 0 ? nextHours.points[idx - 1]!.time.slice(0, 10) : ptDate;
                      const showDayTag =
                        (idx === 0 && ptDate !== todaySgDate) || (idx > 0 && ptDate !== prevDate);
                      const shortHour = formatHHMM12h(pt.time.slice(11, 16)).replace(':00\u00A0', '\u00A0');

                      return (
                        <div
                          key={pt.time}
                          className="app-subtle-box tabular-nums flex min-w-[72px] shrink-0 flex-col items-center px-2 py-2 text-center text-xs"
                        >
                          {showDayTag && (
                            <span
                              className="mb-0.5 rounded px-1 text-[10px] font-bold"
                              style={{ backgroundColor: 'var(--brand-soft)', color: 'var(--brand)' }}
                            >
                              {formatShortDayLabel(ptDate)}
                            </span>
                          )}
                          <span className="whitespace-nowrap" style={{ color: 'var(--muted)' }}>
                            {shortHour}
                          </span>
                          <span className="mt-0.5 font-bold">{Math.round(pt.temperatureC)}°</span>
                          <span
                            className="mt-0.5 whitespace-nowrap text-[11px] font-semibold"
                            style={{
                              color:
                                pt.precipitationProbability >= 50
                                  ? 'var(--warn-ink)'
                                  : 'var(--muted)',
                            }}
                          >
                            {pt.precipitationProbability}% rain
                          </span>
                          {pt.precipitationMm > 0 && (
                            <span className="text-[10px]" style={{ color: 'var(--muted)' }}>
                              {pt.precipitationMm.toFixed(1)} mm
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <p className="text-xs" style={{ color: 'var(--muted)' }}>
                  Hourly rain details are unavailable in this snapshot (last updated{' '}
                  {formatSgTimestamp(snapshot.weather.fetchedAt)}).
                </p>
              )}

              <p className="text-xs" style={{ color: 'var(--muted)' }}>
                Last updated {formatSgTimestamp(snapshot.weather.fetchedAt)} ·{' '}
                {snapshot.weather.attribution}
              </p>
              {snapshot.weather.errorSummary && (
                <p className="text-xs font-medium" style={{ color: 'var(--warn-ink)' }}>
                  {snapshot.weather.errorSummary}
                </p>
              )}
            </div>
          ) : (
            <div className="app-subtle-box mt-4 p-4 text-sm">
              <p className="font-semibold">Weather snapshot unavailable</p>
              <p className="mt-1 text-xs" style={{ color: 'var(--muted)' }}>
                {snapshot?.weather.errorSummary ??
                  'Open the app once while online to download the latest Johor Bahru forecast.'}
              </p>
            </div>
          )}
        </section>

        {/* SGD -> MYR Exchange Rate Card */}
        <section className="app-card p-4 sm:p-5" aria-labelledby="fx-heading">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 id="fx-heading" className="text-base font-bold">
                SGD → MYR Rate
              </h2>
              <p className="text-xs" style={{ color: 'var(--muted)' }}>
                {effectiveRate.source === 'manual'
                  ? 'Active rate: your manual override (stored on-device)'
                  : 'ECB reference rate — money-changer/card rates differ'}
              </p>
            </div>
            <StatusBadge
              tone={
                effectiveRate.source === 'manual'
                  ? 'ok'
                  : isInitialLoading
                    ? 'neutral'
                    : fxStatus === 'ok'
                      ? 'ok'
                      : fxStatus === 'stale'
                        ? 'warn'
                        : 'danger'
              }
              label={
                effectiveRate.source === 'manual'
                  ? 'Custom rate active'
                  : isInitialLoading
                    ? 'Loading snapshot…'
                    : fxStatus === 'ok'
                      ? 'Reference snapshot'
                      : fxStatus === 'stale'
                        ? 'Stale snapshot'
                        : 'Unavailable'
              }
            />
          </div>

          <div className="mt-4 space-y-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="tabular-nums text-3xl font-extrabold tracking-tight">
                  {effectiveRate.rate
                    ? `S$1 = RM${effectiveRate.rate.toFixed(4)}`
                    : isInitialLoading
                      ? 'Loading…'
                      : 'Rate unavailable'}
                </p>
                {snapshot?.fx.data && effectiveRate.source !== 'manual' && (
                  <p className="text-xs" style={{ color: 'var(--muted)' }}>
                    Ref date: {formatSgTimestamp(snapshot.fx.data.rateDate)}
                  </p>
                )}
              </div>
              {effectiveRate.source === 'manual' && snapshot?.fx.data && (
                <p className="text-xs" style={{ color: 'var(--muted)' }}>
                  Snapshot reference only: S$1 = RM{snapshot.fx.data.rate.toFixed(4)} (
                  {formatSgTimestamp(snapshot.fx.data.rateDate)} — not active while custom rate is
                  set).
                </p>
              )}
            </div>

            {/* Quick inline converter */}
            <div className="app-subtle-box p-3">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="quick-conv-amount" className="text-xs font-semibold">
                  Quick convert ({money.converterDirection === 'MYR_TO_SGD' ? 'MYR → SGD' : 'SGD → MYR'})
                </label>
                <button
                  type="button"
                  onClick={() =>
                    onSetConverter({
                      converterDirection:
                        money.converterDirection === 'MYR_TO_SGD' ? 'SGD_TO_MYR' : 'MYR_TO_SGD',
                    })
                  }
                  className="inline-flex min-h-10 items-center gap-1 rounded-lg px-2 text-xs font-semibold"
                  style={{ color: 'var(--brand)' }}
                >
                  <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Flip</span>
                </button>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <input
                  id="quick-conv-amount"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="any"
                  value={money.converterAmount}
                  onChange={(e) => onSetConverter({ converterAmount: e.target.value })}
                  className="app-input tabular-nums max-w-[140px]"
                  aria-label="Amount to convert"
                />
                <span className="text-sm font-semibold" style={{ color: 'var(--muted)' }}>
                  =
                </span>
                <span className="tabular-nums text-xl font-bold" style={{ color: 'var(--brand)' }}>
                  {convertedResult}
                </span>
              </div>
            </div>

            {/* Manual rate override */}
            <div className="space-y-1.5">
              <label htmlFor="today-manual-rate" className="block text-xs font-semibold">
                Override with your money-changer / card rate (optional)
              </label>
              <div className="flex flex-wrap gap-2">
                <input
                  id="today-manual-rate"
                  type="number"
                  inputMode="decimal"
                  step="0.001"
                  min="0.5"
                  max="20"
                  placeholder={
                    snapshot?.fx.data ? `e.g. ${snapshot.fx.data.rate.toFixed(2)}` : 'e.g. 3.30'
                  }
                  value={rateDraft}
                  onChange={(e) => setRateDraft(e.target.value)}
                  className="app-input tabular-nums min-w-[120px] flex-1"
                />
                <button
                  type="button"
                  onClick={handleApplyManualRate}
                  className="app-btn-secondary shrink-0 text-xs"
                >
                  Apply
                </button>
                {money.manualRateOverride !== null && (
                  <button
                    type="button"
                    onClick={() => {
                      setRateDraft('');
                      onSetManualRate(null);
                    }}
                    className="app-btn-secondary shrink-0 text-xs"
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>

            <p className="text-xs" style={{ color: 'var(--muted)' }}>
              {effectiveRate.source === 'manual' ? 'Reference snapshot fetched ' : 'Snapshot fetched '}
              {formatSgTimestamp(snapshot?.fx.fetchedAt ?? null)} ·{' '}
              {snapshot?.fx.attribution ?? 'Frankfurter (ECB reference rates)'}
            </p>
          </div>
        </section>
      </div>

      {/* Next KTM Departures (when in Train mode) */}
      {trip.transportMode === 'train' && (
        <section className="app-card p-4 sm:p-5" aria-labelledby="ktm-heading">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 id="ktm-heading" className="text-base font-bold">
                KTM Shuttle Tebrau — Next Departures
              </h2>
              <p className="text-xs" style={{ color: 'var(--muted)' }}>
                Scheduled timetable (no live seat availability) · Last verified{' '}
                {KTM_SHUTTLE_TEBRAU.lastVerified}
              </p>
            </div>
            <a
              href={KTM_SHUTTLE_TEBRAU.bookingUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="app-btn-secondary shrink-0 text-xs"
            >
              <span>KTMB Booking</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>

          {/* Last train back warning */}
          {isTripToday && (ktmSummary.approachingLastTrainBack || ktmSummary.missedLastTrainBack) && (
            <div
              role="status"
              className="mt-3 rounded-xl p-3 text-xs font-semibold"
              style={{
                backgroundColor: ktmSummary.missedLastTrainBack
                  ? 'var(--danger-bg)'
                  : 'var(--warn-bg)',
                color: ktmSummary.missedLastTrainBack ? 'var(--danger-ink)' : 'var(--warn-ink)',
              }}
            >
              {ktmSummary.missedLastTrainBack
                ? `Last KTM back from JB Sentral (${ktmSummary.lastTrainBack.trainNumber} at ${formatHHMM12h(ktmSummary.lastTrainBack.departureTime)}) gate has closed (${formatHHMM12h(ktmSummary.lastTrainBackGateClose)}). Plan a Causeway bus return.`
                : `Last train back warning: ${ktmSummary.lastTrainBack.trainNumber} leaves JB Sentral at ${formatHHMM12h(ktmSummary.lastTrainBack.departureTime)} — boarding gate closes at ${formatHHMM12h(ktmSummary.lastTrainBackGateClose)}.`}
            </div>
          )}

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="app-subtle-box p-3.5">
              <p
                className="text-xs font-bold uppercase tracking-wide"
                style={{ color: 'var(--muted)' }}
              >
                Woodlands → JB Sentral
              </p>
              <p className="mt-0.5 text-xs" style={{ color: 'var(--muted)' }}>
                Gate closes 20 min before departure
              </p>
              <ul className="mt-2.5 space-y-2">
                {ktmSummary.nextToJb.length > 0 ? (
                  ktmSummary.nextToJb.map((dep) => (
                    <li key={dep.trainNumber} className="flex items-center justify-between gap-2 text-sm">
                      <span className="font-semibold">{dep.trainNumber}</span>
                      <span className="tabular-nums whitespace-nowrap font-bold">
                        {formatHHMM12h(dep.departureTime)} → {formatHHMM12h(dep.arrivalTime)}
                      </span>
                    </li>
                  ))
                ) : (
                  <li className="text-xs" style={{ color: 'var(--muted)' }}>
                    No remaining departures today. First train tomorrow is 8:30{'\u00A0'}am (ST72).
                  </li>
                )}
              </ul>
            </div>

            <div className="app-subtle-box p-3.5">
              <p
                className="text-xs font-bold uppercase tracking-wide"
                style={{ color: 'var(--muted)' }}
              >
                JB Sentral → Woodlands
              </p>
              <p className="mt-0.5 text-xs" style={{ color: 'var(--muted)' }}>
                Gate closes 10 min before · Last train 10:45{'\u00A0'}pm (ST95)
              </p>
              <ul className="mt-2.5 space-y-2">
                {ktmSummary.nextToSg.length > 0 ? (
                  ktmSummary.nextToSg.map((dep) => (
                    <li key={dep.trainNumber} className="flex items-center justify-between gap-2 text-sm">
                      <span className="font-semibold">{dep.trainNumber}</span>
                      <span className="tabular-nums whitespace-nowrap font-bold">
                        {formatHHMM12h(dep.departureTime)} → {formatHHMM12h(dep.arrivalTime)}
                      </span>
                    </li>
                  ))
                ) : (
                  <li className="text-xs" style={{ color: 'var(--muted)' }}>
                    No remaining departures today. First train tomorrow is 5:00{'\u00A0'}am (ST61).
                  </li>
                )}
              </ul>
            </div>
          </div>

          <p className="mt-3 text-xs" style={{ color: 'var(--muted)' }}>
            <strong>Fare tip:</strong> {KTM_SHUTTLE_TEBRAU.fareNotes.bookingTip}{' '}
            <span className="mt-1 block">{KTM_SHUTTLE_TEBRAU.rtsRetirementNotice}</span>
          </p>
        </section>
      )}

      {/* Peak-Period Guidance & Official Checkpoint Links */}
      <section className="app-card p-4 sm:p-5" aria-labelledby="peak-heading">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <Clock className="h-5 w-5 shrink-0" style={{ color: 'var(--brand)' }} aria-hidden="true" />
            <div>
              <h2 id="peak-heading" className="text-base font-bold">
                Typical Crossing Pattern
              </h2>
              <p className="text-xs" style={{ color: 'var(--muted)' }}>
                Typical pattern — not live traffic
              </p>
            </div>
          </div>
          <StatusBadge
            tone={
              peakAdvice.level === 'busy'
                ? 'danger'
                : peakAdvice.level === 'moderate'
                  ? 'warn'
                  : 'ok'
            }
            label={
              peakAdvice.level === 'busy'
                ? 'Usually busy'
                : peakAdvice.level === 'moderate'
                  ? 'Usually moderate'
                  : 'Usually calmer'
            }
          />
        </div>

        <p className="mt-3 text-sm font-semibold">{peakAdvice.headline}</p>
        <p className="mt-1 text-sm" style={{ color: 'var(--muted)' }}>
          {peakAdvice.detail}
        </p>

        <div className="mt-4 flex flex-wrap gap-2">
          {ltaCamerasLink && (
            <a
              href={ltaCamerasLink.url}
              target="_blank"
              rel="noopener noreferrer"
              className="app-btn-secondary text-xs"
            >
              <span>LTA Traffic Cameras</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          )}
          {icaLink && (
            <a
              href={icaLink.url}
              target="_blank"
              rel="noopener noreferrer"
              className="app-btn-secondary text-xs"
            >
              <span>ICA Checkpoint Info</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          )}
        </div>

        <p className="mt-3 text-xs" style={{ color: 'var(--muted)' }}>
          {peakAdvice.disclaimer} Last verified {peakAdvice.lastVerified}.
        </p>
      </section>

      <AdSlotPlaceholder slotId="today-bottom" />
    </div>
  );
}
