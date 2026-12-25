import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CalendarPlus,
  Check,
  Copy,
  MapPin,
  Plus,
  RotateCcw,
  Share2,
  TrainFront,
  Trash2,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { JB_AREAS, SG_START_AREAS } from '../data/areas';
import { CURATED_PLACES } from '../data/places';
import { getTypicalReturnPeakNote } from '../data/peakGuidance';
import { analyzeItinerary } from '../lib/itinerary';
import { formatMyr, formatSgd } from '../lib/money';
import { calculateOutboundPlan, calculateReturnPlan } from '../lib/planner';
import { formatTripAsPlainText, shareOrCopyText } from '../lib/share';
import { formatDuration, formatHHMM12h, getCurrentSgMinutes, getTodaySgDate } from '../lib/time';
import type { BufferPreset, TabId, TripPlanState } from '../types/trip';
import { StatusBadge } from './StatusBadge';

interface PlanViewProps {
  trip: TripPlanState;
  savedCopy: TripPlanState | null;
  effectiveRate: number | null;
  onUpdateTrip: (patch: Partial<TripPlanState>) => void;
  onAddStop: (placeId: string, durationMinutes?: number) => void;
  onRemoveStop: (stopId: string) => void;
  onMoveStop: (index: number, direction: -1 | 1) => void;
  onUpdateStopDuration: (stopId: string, durationMinutes: number) => void;
  onDuplicatePlan: () => void;
  onRestoreCopy: () => void;
  onClearPlan: () => void;
  onNavigate: (tab: TabId) => void;
}

interface ShareToastState {
  tone: 'ok' | 'warn';
  message: string;
}

export function PlanView({
  trip,
  savedCopy,
  effectiveRate,
  onUpdateTrip,
  onAddStop,
  onRemoveStop,
  onMoveStop,
  onUpdateStopDuration,
  onDuplicatePlan,
  onRestoreCopy,
  onClearPlan,
  onNavigate,
}: PlanViewProps) {
  const [quickPlaceId, setQuickPlaceId] = useState(CURATED_PLACES[0]?.id ?? '');
  const [shareToast, setShareToast] = useState<ShareToastState | null>(null);
  const [manualCopyText, setManualCopyText] = useState<string | null>(null);

  const now = useMemo(() => new Date(), []);
  const todaySgDate = getTodaySgDate(now);
  const currentSgMinutes = getCurrentSgMinutes(now);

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
        currentSgMinutes,
      }),
    [trip, todaySgDate, currentSgMinutes],
  );

  const returnPlan = useMemo(
    () =>
      calculateReturnPlan({
        crossing: trip.crossing,
        transportMode: trip.transportMode,
        startAreaId: trip.startAreaId,
        customSgTravelMinutes: trip.customSgTravelMinutes,
        targetBackInSg: trip.targetBackInSg,
        useLastKtmReturn: trip.useLastKtmReturn,
        bufferPreset: trip.bufferPreset,
        customBufferMinutes: trip.customBufferMinutes,
        tripDate: trip.tripDate,
        todaySgDate,
        currentSgMinutes,
      }),
    [trip, todaySgDate, currentSgMinutes],
  );

  const itinerary = useMemo(() => analyzeItinerary(trip.stops, CURATED_PLACES), [trip.stops]);
  const placeMap = useMemo(() => new Map(CURATED_PLACES.map((p) => [p.id, p])), []);

  const returnPeakNote = useMemo(
    () => getTypicalReturnPeakNote(trip.tripDate, outbound.crossing),
    [trip.tripDate, outbound.crossing],
  );

  const handleShare = async () => {
    const text = formatTripAsPlainText({
      trip,
      outbound,
      returnPlan,
      places: CURATED_PLACES,
    });
    const status = await shareOrCopyText(trip.planName || 'JB Day Trip', text);
    if (status === 'shared') {
      setManualCopyText(null);
      setShareToast({ tone: 'ok', message: 'Plan shared' });
    } else if (status === 'copied') {
      setManualCopyText(null);
      setShareToast({ tone: 'ok', message: 'Plan copied' });
    } else {
      setManualCopyText(text);
      setShareToast({
        tone: 'warn',
        message: 'Automatic copy unavailable — use the manual copy box below.',
      });
    }
    setTimeout(() => setShareToast(null), 4000);
  };

  const applyOutboundNext = () => {
    const next = outbound.nextFeasible;
    if (!next) return;
    if (next.kind === 'train' || next.kind === 'road') {
      onUpdateTrip({ targetArrivalJb: next.targetArrivalJb });
    } else {
      onUpdateTrip({ tripDate: next.tomorrowDate });
    }
  };

  const applyReturnNext = () => {
    const next = returnPlan.nextFeasible;
    if (!next) return;
    if (next.kind === 'train') {
      onUpdateTrip({ useLastKtmReturn: false, targetBackInSg: next.targetBackInSg });
    } else {
      onUpdateTrip({ tripDate: next.tomorrowDate });
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
          Departure & Day Itinerary Planner
        </h1>
        <p className="mt-0.5 text-sm" style={{ color: 'var(--muted)' }}>
          Work backwards from your target JB arrival and Singapore return times. Saved only on this
          device.
        </p>
      </div>

      {/* Outbound & Return Planners side-by-side on desktop */}
      <div className="grid gap-5 lg:grid-cols-2">
        {/* Outbound Planner */}
        <section className="app-card p-4 sm:p-5" aria-labelledby="outbound-heading">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 id="outbound-heading" className="text-base font-bold">
                1. Outbound to JB
              </h2>
              <p className="text-xs" style={{ color: 'var(--muted)' }}>
                {outbound.isEstimatedRange
                  ? 'Estimated range — not live checkpoint queue times'
                  : 'Snapped to KTMB Shuttle Tebrau timetable'}
              </p>
            </div>
            <StatusBadge
              tone={
                outbound.timeStatus === 'passed'
                  ? 'danger'
                  : outbound.timeStatus === 'tight' || outbound.isEstimatedRange
                    ? 'warn'
                    : 'ok'
              }
              label={
                outbound.timeStatus === 'passed'
                  ? 'Plan passed'
                  : outbound.timeStatus === 'tight'
                    ? 'Leave now'
                    : outbound.isEstimatedRange
                      ? 'Estimated range'
                      : 'Timetable snapped'
              }
            />
          </div>

          {/* Past / tight banner with one-tap next feasible option */}
          {outbound.timeStatus !== 'upcoming' && (
            <div
              role="status"
              className="mt-3 space-y-2 rounded-xl p-3 text-xs"
              style={{ backgroundColor: 'var(--warn-bg)', color: 'var(--warn-ink)' }}
            >
              <p className="font-bold">{outbound.statusHeadline}</p>
              {outbound.statusDetail && <p>{outbound.statusDetail}</p>}
              {outbound.nextFeasible && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="font-medium">{outbound.nextFeasible.summary}</span>
                  <button
                    type="button"
                    onClick={applyOutboundNext}
                    className="app-btn-primary text-xs"
                  >
                    {outbound.nextFeasible.kind === 'tomorrow' ? (
                      <>
                        <CalendarPlus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Plan for tomorrow</span>
                      </>
                    ) : outbound.nextFeasible.kind === 'train' ? (
                      <>
                        <TrainFront className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>
                          Use {outbound.nextFeasible.train.trainNumber} (
                          {formatHHMM12h(outbound.nextFeasible.train.departureTime)})
                        </span>
                      </>
                    ) : (
                      <span>Use next window</span>
                    )}
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="min-w-0">
              <label htmlFor="target-arrival-jb" className="mb-1 block text-xs font-semibold">
                Target arrival in JB
              </label>
              <input
                id="target-arrival-jb"
                type="time"
                value={trip.targetArrivalJb}
                onChange={(e) => e.target.value && onUpdateTrip({ targetArrivalJb: e.target.value })}
                className="app-input tabular-nums"
              />
            </div>

            <div className="min-w-0">
              <label htmlFor="sg-start-area" className="mb-1 block text-xs font-semibold">
                Start area in Singapore
              </label>
              <select
                id="sg-start-area"
                value={trip.startAreaId}
                onChange={(e) =>
                  onUpdateTrip({ startAreaId: e.target.value, customSgTravelMinutes: null })
                }
                className="app-input"
              >
                {SG_START_AREAS.map((area) => (
                  <option key={area.id} value={area.id}>
                    {area.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div className="min-w-0">
              <label htmlFor="custom-sg-mins" className="mb-1 block text-xs font-semibold">
                Or travel time to checkpoint (min)
              </label>
              <input
                id="custom-sg-mins"
                type="number"
                inputMode="numeric"
                min={5}
                max={180}
                placeholder={`Preset: ${outbound.sgTravelMinutes} min`}
                value={trip.customSgTravelMinutes ?? ''}
                onChange={(e) =>
                  onUpdateTrip({
                    customSgTravelMinutes: e.target.value ? Number(e.target.value) : null,
                  })
                }
                className="app-input tabular-nums"
              />
            </div>

            <div className="min-w-0">
              <span className="mb-1 block text-xs font-semibold">
                Clearance / gate buffer ({outbound.bufferMinutes} min)
              </span>
              <div className="grid grid-cols-3 gap-1" role="group" aria-label="Buffer preset">
                {(['tight', 'normal', 'relaxed'] as BufferPreset[]).map((preset) => {
                  const active = trip.customBufferMinutes === null && trip.bufferPreset === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        onUpdateTrip({ bufferPreset: preset, customBufferMinutes: null })
                      }
                      className="min-h-11 min-w-0 rounded-xl border px-1 text-xs font-semibold capitalize"
                      style={
                        active
                          ? {
                              backgroundColor: 'var(--brand)',
                              color: 'var(--brand-ink)',
                              borderColor: 'var(--brand)',
                            }
                          : { borderColor: 'var(--border)' }
                      }
                    >
                      {preset}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="mt-3">
            <label htmlFor="buffer-slider" className="mb-1 flex justify-between text-xs font-semibold">
              <span>Fine-tune buffer</span>
              <span className="tabular-nums" style={{ color: 'var(--brand)' }}>
                {outbound.bufferMinutes} min
              </span>
            </label>
            <input
              id="buffer-slider"
              type="range"
              min={5}
              max={90}
              step={5}
              value={outbound.bufferMinutes}
              onChange={(e) => onUpdateTrip({ customBufferMinutes: Number(e.target.value) })}
              className="w-full"
            />
          </div>

          {outbound.matchedKtmTrain && (
            <div
              className="mt-4 rounded-xl p-3 text-xs font-medium"
              style={{ backgroundColor: 'var(--brand-soft)', color: 'var(--brand)' }}
            >
              {outbound.matchedKtmTrain.note}
            </div>
          )}

          {/* Outbound Timeline */}
          <ol className="mt-4 space-y-3" style={{ opacity: outbound.timeStatus === 'passed' ? 0.7 : 1 }}>
            {outbound.steps.map((step) => (
              <li
                key={step.id}
                className="flex items-start justify-between gap-3 rounded-xl p-3"
                style={{
                  backgroundColor: step.highlight ? 'var(--brand-soft)' : 'var(--surface-subtle)',
                }}
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold">{step.label}</p>
                  <p className="mt-0.5 text-xs" style={{ color: 'var(--muted)' }}>
                    {step.detail}
                  </p>
                </div>
                <span className="tabular-nums shrink-0 whitespace-nowrap text-sm font-extrabold">
                  {step.timeDisplay}
                </span>
              </li>
            ))}
          </ol>

          <p className="mt-3 text-xs" style={{ color: 'var(--muted)' }}>
            {outbound.advisory}
          </p>
        </section>

        {/* Return Planner */}
        <section className="app-card p-4 sm:p-5" aria-labelledby="return-heading">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 id="return-heading" className="text-base font-bold">
                2. Return to Singapore
              </h2>
              <p className="text-xs" style={{ color: 'var(--muted)' }}>
                {returnPlan.mode === 'train'
                  ? 'Latest feasible KTM return train'
                  : 'Estimated return window (not live)'}
              </p>
            </div>
            <div className="shrink-0 text-right">
              <span className="block text-xs font-semibold" style={{ color: 'var(--muted)' }}>
                {returnPlan.timeStatus === 'passed' ? 'Return status' : 'Head back by'}
              </span>
              <span
                className="tabular-nums whitespace-nowrap text-lg font-extrabold"
                style={{
                  color: returnPlan.timeStatus === 'passed' ? 'var(--danger-ink)' : 'var(--brand)',
                }}
              >
                {returnPlan.timeStatus === 'passed'
                  ? 'Passed'
                  : returnPlan.timeStatus === 'tight'
                    ? 'Now'
                    : returnPlan.headBackByDisplay}
              </span>
            </div>
          </div>

          {/* Return past / tight banner */}
          {returnPlan.timeStatus !== 'upcoming' && (
            <div
              role="status"
              className="mt-3 space-y-2 rounded-xl p-3 text-xs"
              style={{
                backgroundColor:
                  returnPlan.timeStatus === 'passed' ? 'var(--danger-bg)' : 'var(--warn-bg)',
                color:
                  returnPlan.timeStatus === 'passed' ? 'var(--danger-ink)' : 'var(--warn-ink)',
              }}
            >
              <p className="font-bold">{returnPlan.statusHeadline}</p>
              {returnPlan.statusDetail && <p>{returnPlan.statusDetail}</p>}
              {returnPlan.nextFeasible && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="font-medium">{returnPlan.nextFeasible.summary}</span>
                  <button
                    type="button"
                    onClick={applyReturnNext}
                    className="app-btn-primary text-xs"
                  >
                    {returnPlan.nextFeasible.kind === 'train' ? (
                      <span>
                        Use {returnPlan.nextFeasible.train.trainNumber} (
                        {formatHHMM12h(returnPlan.nextFeasible.train.departureTime)})
                      </span>
                    ) : (
                      <span>Plan for tomorrow</span>
                    )}
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="min-w-0">
              <label htmlFor="target-back-sg" className="mb-1 block text-xs font-semibold">
                Desired back-in-SG time
              </label>
              <input
                id="target-back-sg"
                type="time"
                disabled={trip.transportMode === 'train' && trip.useLastKtmReturn}
                value={trip.targetBackInSg}
                onChange={(e) => e.target.value && onUpdateTrip({ targetBackInSg: e.target.value })}
                className="app-input tabular-nums disabled:opacity-50"
              />
            </div>

            {trip.transportMode === 'train' && (
              <div className="flex min-w-0 items-end">
                <label className="app-subtle-box flex min-h-11 w-full cursor-pointer items-center gap-2.5 px-3 py-2 text-xs font-semibold">
                  <input
                    type="checkbox"
                    checked={trip.useLastKtmReturn}
                    onChange={(e) => onUpdateTrip({ useLastKtmReturn: e.target.checked })}
                    className="h-4 w-4 shrink-0"
                  />
                  <span>Use last KTM train (10:45{'\u00A0'}pm ST95)</span>
                </label>
              </div>
            )}
          </div>

          {returnPlan.warning && returnPlan.timeStatus === 'upcoming' && (
            <div
              role="status"
              className="mt-3 flex items-start gap-2 rounded-xl p-3 text-xs font-semibold"
              style={{ backgroundColor: 'var(--warn-bg)', color: 'var(--warn-ink)' }}
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{returnPlan.warning}</span>
            </div>
          )}

          <ol
            className="mt-4 space-y-3"
            style={{ opacity: returnPlan.timeStatus === 'passed' ? 0.7 : 1 }}
          >
            {returnPlan.steps.map((step) => (
              <li
                key={step.id}
                className="flex items-start justify-between gap-3 rounded-xl p-3"
                style={{
                  backgroundColor: step.highlight ? 'var(--brand-soft)' : 'var(--surface-subtle)',
                }}
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold">{step.label}</p>
                  <p className="mt-0.5 text-xs" style={{ color: 'var(--muted)' }}>
                    {step.detail}
                  </p>
                </div>
                <span className="tabular-nums shrink-0 whitespace-nowrap text-sm font-extrabold">
                  {step.timeDisplay}
                </span>
              </li>
            ))}
          </ol>

          <p className="mt-3 text-xs" style={{ color: 'var(--muted)' }}>
            {returnPlan.assumptions}
          </p>
          <p className="mt-1.5 text-xs" style={{ color: 'var(--muted)' }}>
            {returnPeakNote}
          </p>
        </section>
      </div>

      {/* Day Itinerary Builder */}
      <section className="app-card p-4 sm:p-5" aria-labelledby="itinerary-heading">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1">
            <h2 id="itinerary-heading" className="text-base font-bold">
              3. Day Itinerary Builder
            </h2>
            <p className="text-xs" style={{ color: 'var(--muted)' }}>
              Group stops by JB area so you do not zig-zag across town.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={handleShare} className="app-btn-primary text-xs">
              <Share2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Share / Copy</span>
            </button>
            <button type="button" onClick={onDuplicatePlan} className="app-btn-secondary text-xs">
              <Copy className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Save copy</span>
            </button>
            {savedCopy && (
              <button type="button" onClick={onRestoreCopy} className="app-btn-secondary text-xs">
                <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Restore copy</span>
              </button>
            )}
            <button type="button" onClick={onClearPlan} className="app-btn-secondary text-xs">
              <Trash2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Clear</span>
            </button>
          </div>
        </div>

        {/* Manual copy fallback box if Web Share & Clipboard API are unavailable */}
        {manualCopyText && (
          <div className="app-subtle-box mt-3 space-y-2 p-3">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="manual-copy-plan" className="text-xs font-bold">
                Copy your plan text manually
              </label>
              <button
                type="button"
                onClick={() => setManualCopyText(null)}
                aria-label="Close manual copy box"
                className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg"
                style={{ color: 'var(--muted)' }}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <textarea
              id="manual-copy-plan"
              readOnly
              rows={5}
              value={manualCopyText}
              onFocus={(e) => e.currentTarget.select()}
              className="app-input text-xs"
            />
          </div>
        )}

        {/* Plan title + Summary stats */}
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div className="min-w-0">
            <label htmlFor="plan-name" className="mb-1 block text-xs font-semibold">
              Trip title
            </label>
            <input
              id="plan-name"
              type="text"
              value={trip.planName}
              onChange={(e) => onUpdateTrip({ planName: e.target.value })}
              placeholder="e.g. Saturday JB Cafe & Groceries"
              className="app-input"
            />
          </div>

          <div className="app-subtle-box p-3">
            <p className="text-xs font-semibold" style={{ color: 'var(--muted)' }}>
              Total time in JB (stops + rides)
            </p>
            <p className="tabular-nums mt-0.5 text-base font-bold">
              {trip.stops.length === 0
                ? '0 min'
                : `${formatDuration(itinerary.totalDayMinMinutes)} – ${formatDuration(itinerary.totalDayMaxMinutes)}`}
            </p>
            <p className="text-xs" style={{ color: 'var(--muted)' }}>
              Stops: {formatDuration(itinerary.totalStopMinutes)} · Rides est.{' '}
              {itinerary.estimatedTravelMinMinutes}–{itinerary.estimatedTravelMaxMinutes} min
            </p>
          </div>

          <div className="app-subtle-box p-3">
            <p className="text-xs font-semibold" style={{ color: 'var(--muted)' }}>
              Est. spend (priced stops only)
            </p>
            {itinerary.spendEstimateMyr ? (
              <>
                <p className="tabular-nums mt-0.5 text-base font-bold">
                  {formatMyr(itinerary.spendEstimateMyr.min)} –{' '}
                  {formatMyr(itinerary.spendEstimateMyr.max)}
                </p>
                {effectiveRate && (
                  <p className="tabular-nums text-xs" style={{ color: 'var(--muted)' }}>
                    ≈ {formatSgd(itinerary.spendEstimateMyr.min / effectiveRate)} –{' '}
                    {formatSgd(itinerary.spendEstimateMyr.max / effectiveRate)}
                  </p>
                )}
              </>
            ) : (
              <p className="mt-0.5 text-xs" style={{ color: 'var(--muted)' }}>
                Use the Money tab for full trip budgeting.
              </p>
            )}
          </div>
        </div>

        {/* Zig-zag / backtrack warnings */}
        {itinerary.warnings.length > 0 && (
          <div className="mt-4 space-y-2" role="status">
            {itinerary.warnings.map((warning, idx) => (
              <div
                key={`${warning.type}-${idx}`}
                className="flex items-start gap-2 rounded-xl p-3 text-xs font-semibold"
                style={{ backgroundColor: 'var(--warn-bg)', color: 'var(--warn-ink)' }}
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{warning.message}</span>
              </div>
            ))}
          </div>
        )}

        {/* Stops list — stacked cleanly on mobile so cards never squish */}
        {trip.stops.length === 0 ? (
          <div className="app-subtle-box mt-4 p-6 text-center">
            <p className="text-sm font-semibold">No stops in your itinerary yet</p>
            <p className="mt-1 text-xs" style={{ color: 'var(--muted)' }}>
              Pick a place below or browse the Places tab to add cafes, food, malls, massage, or
              groceries.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('places')}
              className="app-btn-primary mt-3 text-xs"
            >
              Browse JB Places
            </button>
          </div>
        ) : (
          <ol className="mt-4 space-y-2.5">
            {trip.stops.map((stop, idx) => {
              const place = placeMap.get(stop.placeId);
              if (!place) return null;
              const leg = itinerary.legEstimates.find((l) => l.fromStopId === stop.id);

              return (
                <li key={stop.id} className="space-y-2">
                  <div className="app-subtle-box flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold"
                          style={{ backgroundColor: 'var(--brand)', color: 'var(--brand-ink)' }}
                        >
                          {idx + 1}
                        </span>
                        <p className="text-sm font-bold leading-snug">{place.name}</p>
                        <span
                          className="rounded-full px-2 py-0.5 text-[11px] font-semibold"
                          style={{ backgroundColor: 'var(--surface)', color: 'var(--muted)' }}
                        >
                          {JB_AREAS[place.area].shortName}
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
                        {place.whyGo}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 border-t pt-2.5 sm:shrink-0 sm:border-t-0 sm:pt-0" style={{ borderColor: 'var(--border)' }}>
                      <div
                        className="inline-flex items-center rounded-xl border px-1"
                        style={{
                          backgroundColor: 'var(--surface)',
                          borderColor: 'var(--border)',
                        }}
                      >
                        <button
                          type="button"
                          aria-label={`Decrease duration for ${place.name}`}
                          onClick={() => onUpdateStopDuration(stop.id, stop.durationMinutes - 15)}
                          className="min-h-11 min-w-9 text-sm font-bold"
                        >
                          −
                        </button>
                        <span className="tabular-nums whitespace-nowrap px-1.5 text-xs font-semibold">
                          {formatDuration(stop.durationMinutes)}
                        </span>
                        <button
                          type="button"
                          aria-label={`Increase duration for ${place.name}`}
                          onClick={() => onUpdateStopDuration(stop.id, stop.durationMinutes + 15)}
                          className="min-h-11 min-w-9 text-sm font-bold"
                        >
                          +
                        </button>
                      </div>

                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => onMoveStop(idx, -1)}
                        aria-label={`Move ${place.name} up`}
                        className="app-btn-secondary min-w-11 px-2 disabled:opacity-40"
                      >
                        <ArrowUp className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === trip.stops.length - 1}
                        onClick={() => onMoveStop(idx, 1)}
                        aria-label={`Move ${place.name} down`}
                        className="app-btn-secondary min-w-11 px-2 disabled:opacity-40"
                      >
                        <ArrowDown className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveStop(stop.id)}
                        aria-label={`Remove ${place.name} from plan`}
                        className="app-btn-secondary min-w-11 px-2"
                        style={{ color: 'var(--danger-ink)' }}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {leg && (
                    <div
                      className="flex items-center gap-2 pl-3 text-xs"
                      style={{ color: leg.isLongHop ? 'var(--warn-ink)' : 'var(--muted)' }}
                    >
                      <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{leg.label}</span>
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        )}

        {/* Quick add place control */}
        <div
          className="mt-4 flex flex-col gap-2 border-t pt-4 sm:flex-row"
          style={{ borderColor: 'var(--border)' }}
        >
          <label htmlFor="quick-add-place" className="sr-only">
            Select a JB place to add to your itinerary
          </label>
          <select
            id="quick-add-place"
            value={quickPlaceId}
            onChange={(e) => setQuickPlaceId(e.target.value)}
            className="app-input min-w-0 flex-1"
          >
            {CURATED_PLACES.map((p) => (
              <option key={p.id} value={p.id}>
                [{JB_AREAS[p.area].shortName}] {p.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => quickPlaceId && onAddStop(quickPlaceId, 60)}
            className="app-btn-primary shrink-0 text-sm"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Add stop</span>
          </button>
        </div>
      </section>

      {/* Accessible fixed toast above mobile bottom nav */}
      {shareToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-x-4 bottom-20 z-50 mx-auto flex max-w-sm items-center justify-between gap-2 rounded-xl px-4 py-3 text-xs font-semibold shadow-lg md:bottom-6"
          style={
            shareToast.tone === 'ok'
              ? {
                  backgroundColor: 'var(--ok-bg)',
                  color: 'var(--ok-ink)',
                  border: '1px solid var(--ok-ink)',
                }
              : {
                  backgroundColor: 'var(--warn-bg)',
                  color: 'var(--warn-ink)',
                  border: '1px solid var(--warn-ink)',
                }
          }
        >
          <span className="inline-flex items-center gap-2">
            {shareToast.tone === 'ok' ? (
              <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span>{shareToast.message}</span>
          </span>
          <button
            type="button"
            onClick={() => setShareToast(null)}
            aria-label="Dismiss notification"
            className="inline-flex min-h-9 min-w-9 shrink-0 items-center justify-center rounded-lg"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
