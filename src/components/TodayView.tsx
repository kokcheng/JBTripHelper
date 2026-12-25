import {
  ArrowLeftRight,
  ArrowRight,
  Bus,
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
import { convertMyrToSgd, convertSgdToMyr, formatMyr, formatSgd, resolveEffectiveRate } from '../lib/money';
import { calculateOutboundPlan, getNextKtmDepartures } from '../lib/planner';
import {
  getEffectiveFxStatus,
  getEffectiveWeatherStatus,
  summarizeRainWindow,
} from '../lib/snapshot';
import {
  formatHHMM12h,
  formatSgTimestamp,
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

  const nowSgMinutes = getCurrentSgMinutes();
  const todaySgDate = getTodaySgDate();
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
      }),
    [trip],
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

  const weatherStatus = snapshot ? getEffectiveWeatherStatus(snapshot) : 'unavailable';
  const fxStatus = snapshot ? getEffectiveFxStatus(snapshot) : 'unavailable';
  const rainSummary = useMemo(
    () => summarizeRainWindow(snapshot?.weather.data?.hourlyToday ?? []),
    [snapshot],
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
    const leavePart =
      outbound.mode === 'train' && outbound.matchedKtmTrain
        ? `Leave by ${outbound.leaveHomeDisplay} for the ${formatHHMM12h(outbound.matchedKtmTrain.train.departureTime)} KTM (${outbound.matchedKtmTrain.train.trainNumber}; gate closes ${outbound.matchedKtmTrain.gateClosesDisplay}).`
        : `Leave by ${outbound.leaveHomeDisplay} via ${outbound.crossing === 'woodlands' ? 'Woodlands' : 'Tuas'} to reach JB around ${outbound.arriveJbDisplay}.`;

    const weatherPart =
      snapshot?.weather.data
        ? rainSummary.summary
        : 'JB weather snapshot not loaded yet — pack a light umbrella just in case.';

    const fxPart = effectiveRate.rate
      ? `S$1 = RM${effectiveRate.rate.toFixed(2)} (${effectiveRate.source === 'manual' ? 'your rate' : 'reference'}).`
      : 'FX reference rate unavailable offline — set your own rate below.';

    return `${leavePart} ${weatherPart} ${fxPart} ${mdac.shortSummary}`;
  }, [outbound, snapshot, rainSummary, effectiveRate, mdac]);

  const ltaCamerasLink = getOfficialLinkById('lta-cameras');
  const icaLink = getOfficialLinkById('ica-checkpoints');

  const handleApplyManualRate = () => {
    const parsed = Number(rateDraft);
    if (Number.isFinite(parsed) && parsed > 0.5 && parsed < 20) {
      onSetManualRate(Math.round(parsed * 10000) / 10000);
    }
  };

  return (
    <div className="space-y-5">
      {/* Page Title & Quick Trip Selector */}
      <section className="app-card p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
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
            className="app-btn-secondary text-xs disabled:opacity-50"
            aria-label="Refresh weather and exchange rate snapshot"
          >
            <RefreshCw
              className={`h-4 w-4 ${snapshotLoading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{isOffline ? 'Offline' : 'Refresh snapshot'}</span>
          </button>
        </div>

        {/* Trip Date, Transport Mode, Crossing controls */}
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div>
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

          <div>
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
                    className="flex min-h-11 items-center justify-center gap-1 rounded-xl border px-2 text-xs font-semibold transition-colors"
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
                    <span>{mode.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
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
                    className="min-h-11 rounded-xl border px-2 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45"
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
                    {c.label}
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
        className="app-card p-5"
        style={{ backgroundColor: 'var(--brand-soft)', borderColor: 'var(--brand)' }}
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--brand)' }}>
              Recommended leave home time
            </p>
            <p className="tabular-nums mt-1 text-3xl font-extrabold tracking-tight sm:text-4xl">
              {outbound.leaveHomeDisplay}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onNavigate('plan')}
              className="app-btn-primary text-sm"
            >
              <span>Adjust plan</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('checklist')}
              className="app-btn-secondary text-sm"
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
            <div>
              <h2 id="weather-heading" className="text-base font-bold">
                Johor Bahru Weather
              </h2>
              <p className="text-xs" style={{ color: 'var(--muted)' }}>
                Forecast snapshot (not live)
              </p>
            </div>
            <StatusBadge
              tone={weatherStatus === 'ok' ? 'ok' : weatherStatus === 'stale' ? 'warn' : 'danger'}
              label={
                weatherStatus === 'ok'
                  ? 'Fresh snapshot'
                  : weatherStatus === 'stale'
                    ? 'Stale snapshot'
                    : 'Unavailable'
              }
            />
          </div>

          {snapshotLoading && !snapshot ? (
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
                    <CloudRain className="h-9 w-9 shrink-0" style={{ color: 'var(--brand)' }} aria-hidden="true" />
                  ) : (
                    <Sun className="h-9 w-9 shrink-0" style={{ color: 'var(--brand)' }} aria-hidden="true" />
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
                      <p>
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

              {/* Hourly rain strip */}
              {snapshot.weather.data.hourlyToday.length > 0 && (
                <div>
                  <p className="mb-1.5 text-xs font-semibold" style={{ color: 'var(--muted)' }}>
                    Hourly rain chance today (SGT)
                  </p>
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {snapshot.weather.data.hourlyToday
                      .filter((_, idx) => idx % 2 === 0)
                      .slice(0, 8)
                      .map((pt) => (
                        <div
                          key={pt.time}
                          className="app-subtle-box tabular-nums flex min-w-[66px] shrink-0 flex-col items-center px-2 py-2 text-center text-xs"
                        >
                          <span style={{ color: 'var(--muted)' }}>
                            {formatHHMM12h(pt.time.slice(11, 16)).replace(':00 ', '')}
                          </span>
                          <span className="mt-0.5 font-bold">{Math.round(pt.temperatureC)}°</span>
                          <span
                            className="mt-0.5 text-[11px] font-semibold"
                            style={{
                              color:
                                pt.precipitationProbability >= 50
                                  ? 'var(--warn-ink)'
                                  : 'var(--muted)',
                            }}
                          >
                            {pt.precipitationProbability}% rain
                          </span>
                        </div>
                      ))}
                  </div>
                </div>
              )}

              <p className="text-[11px]" style={{ color: 'var(--muted)' }}>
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
            <div>
              <h2 id="fx-heading" className="text-base font-bold">
                SGD → MYR Rate
              </h2>
              <p className="text-xs" style={{ color: 'var(--muted)' }}>
                {effectiveRate.source === 'manual'
                  ? 'Using your manual override'
                  : 'ECB reference rate — money-changer/card rates differ'}
              </p>
            </div>
            <StatusBadge
              tone={
                effectiveRate.source === 'manual'
                  ? 'ok'
                  : fxStatus === 'ok'
                    ? 'ok'
                    : fxStatus === 'stale'
                      ? 'warn'
                      : 'danger'
              }
              label={
                effectiveRate.source === 'manual'
                  ? 'Custom rate'
                  : fxStatus === 'ok'
                    ? 'Reference snapshot'
                    : fxStatus === 'stale'
                      ? 'Stale snapshot'
                      : 'Unavailable'
              }
            />
          </div>

          <div className="mt-4 space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="tabular-nums text-3xl font-extrabold tracking-tight">
                {effectiveRate.rate ? `S$1 = RM${effectiveRate.rate.toFixed(4)}` : 'Rate unavailable'}
              </p>
              {snapshot?.fx.data && (
                <p className="text-xs" style={{ color: 'var(--muted)' }}>
                  Ref date: {formatSgTimestamp(snapshot.fx.data.rateDate)}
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
                  className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-xs font-semibold"
                  style={{ color: 'var(--brand)' }}
                >
                  <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Flip</span>
                </button>
              </div>
              <div className="mt-2 flex items-center gap-2">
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
              <div className="flex gap-2">
                <input
                  id="today-manual-rate"
                  type="number"
                  inputMode="decimal"
                  step="0.001"
                  min="0.5"
                  max="20"
                  placeholder={snapshot?.fx.data ? `e.g. ${snapshot.fx.data.rate.toFixed(2)}` : 'e.g. 3.30'}
                  value={rateDraft}
                  onChange={(e) => setRateDraft(e.target.value)}
                  className="app-input tabular-nums"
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

            <p className="text-[11px]" style={{ color: 'var(--muted)' }}>
              Snapshot fetched {formatSgTimestamp(snapshot?.fx.fetchedAt ?? null)} ·{' '}
              {snapshot?.fx.attribution ?? 'Frankfurter (ECB reference rates)'}
            </p>
          </div>
        </section>
      </div>

      {/* Next KTM Departures (when in Train mode) */}
      {trip.transportMode === 'train' && (
        <section className="app-card p-4 sm:p-5" aria-labelledby="ktm-heading">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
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
              className="app-btn-secondary text-xs"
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
                backgroundColor: ktmSummary.missedLastTrainBack ? 'var(--danger-bg)' : 'var(--warn-bg)',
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
              <p className="text-xs font-bold uppercase tracking-wide" style={{ color: 'var(--muted)' }}>
                Woodlands → JB Sentral
              </p>
              <p className="mt-0.5 text-[11px]" style={{ color: 'var(--muted)' }}>
                Gate closes 20 min before departure
              </p>
              <ul className="mt-2.5 space-y-2">
                {ktmSummary.nextToJb.length > 0 ? (
                  ktmSummary.nextToJb.map((dep) => (
                    <li key={dep.trainNumber} className="flex items-center justify-between text-sm">
                      <span className="font-semibold">{dep.trainNumber}</span>
                      <span className="tabular-nums font-bold">
                        {formatHHMM12h(dep.departureTime)} → {formatHHMM12h(dep.arrivalTime)}
                      </span>
                    </li>
                  ))
                ) : (
                  <li className="text-xs" style={{ color: 'var(--muted)' }}>
                    No remaining departures today. First train tomorrow is 8:30 am (ST72).
                  </li>
                )}
              </ul>
            </div>

            <div className="app-subtle-box p-3.5">
              <p className="text-xs font-bold uppercase tracking-wide" style={{ color: 'var(--muted)' }}>
                JB Sentral → Woodlands
              </p>
              <p className="mt-0.5 text-[11px]" style={{ color: 'var(--muted)' }}>
                Gate closes 10 min before · Last train 10:45 pm (ST95)
              </p>
              <ul className="mt-2.5 space-y-2">
                {ktmSummary.nextToSg.length > 0 ? (
                  ktmSummary.nextToSg.map((dep) => (
                    <li key={dep.trainNumber} className="flex items-center justify-between text-sm">
                      <span className="font-semibold">{dep.trainNumber}</span>
                      <span className="tabular-nums font-bold">
                        {formatHHMM12h(dep.departureTime)} → {formatHHMM12h(dep.arrivalTime)}
                      </span>
                    </li>
                  ))
                ) : (
                  <li className="text-xs" style={{ color: 'var(--muted)' }}>
                    No remaining departures today. First train tomorrow is 5:00 am (ST61).
                  </li>
                )}
              </ul>
            </div>
          </div>

          <p className="mt-3 text-xs" style={{ color: 'var(--muted)' }}>
            <strong>Fare tip:</strong> {KTM_SHUTTLE_TEBRAU.fareNotes.bookingTip}{' '}
            <span className="block mt-1">{KTM_SHUTTLE_TEBRAU.rtsRetirementNotice}</span>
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

        <p className="mt-3 text-[11px]" style={{ color: 'var(--muted)' }}>
          {peakAdvice.disclaimer} Last verified {peakAdvice.lastVerified}.
        </p>
      </section>

      <AdSlotPlaceholder slotId="today-bottom" />
    </div>
  );
}
