import { ExternalLink, RotateCcw, ShieldCheck } from 'lucide-react';
import { useMemo } from 'react';
import { getOfficialLinkById } from '../data/officialLinks';
import { getGroupedChecklistForTrip } from '../lib/checklistLogic';
import { formatTripDateDisplay } from '../lib/time';
import type { TransportMode } from '../types/trip';
import { StatusBadge } from './StatusBadge';

interface ChecklistViewProps {
  tripDate: string;
  transportMode: TransportMode;
  checkedMap: Record<string, boolean>;
  onToggleItem: (itemId: string) => void;
  onResetForDate: () => void;
}

export function ChecklistView({
  tripDate,
  transportMode,
  checkedMap,
  onToggleItem,
  onResetForDate,
}: ChecklistViewProps) {
  const groups = useMemo(
    () => getGroupedChecklistForTrip(transportMode, tripDate),
    [transportMode, tripDate],
  );

  const totalItems = useMemo(
    () => groups.reduce((acc, g) => acc + g.items.length, 0),
    [groups],
  );
  const completedCount = useMemo(
    () =>
      groups.reduce(
        (acc, g) => acc + g.items.filter((item) => Boolean(checkedMap[item.id])).length,
        0,
      ),
    [groups, checkedMap],
  );

  const modeLabel =
    transportMode === 'train'
      ? 'KTM Train'
      : transportMode === 'bus'
        ? 'Cross-border Bus'
        : 'Driving (Car)';

  const progressPct = totalItems > 0 ? Math.round((completedCount / totalItems) * 100) : 0;

  return (
    <div className="space-y-5">
      <section className="app-card p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
              Pre-Trip & Return Checklist
            </h1>
            <p className="mt-0.5 text-sm" style={{ color: 'var(--muted)' }}>
              Tailored for <strong>{modeLabel}</strong> on {formatTripDateDisplay(tripDate)}.
              {transportMode !== 'car' && ' Driving-only rules (VEP, 3/4-tank) are hidden.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onResetForDate}
            disabled={completedCount === 0}
            className="app-btn-secondary text-xs disabled:opacity-45"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>Reset for this date</span>
          </button>
        </div>

        <div className="mt-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span>
              {completedCount} of {totalItems} completed
            </span>
            <span className="tabular-nums" style={{ color: 'var(--brand)' }}>
              {progressPct}%
            </span>
          </div>
          <div
            className="h-2.5 w-full overflow-hidden rounded-full"
            style={{ backgroundColor: 'var(--surface-subtle)' }}
            role="progressbar"
            aria-valuenow={completedCount}
            aria-valuemin={0}
            aria-valuemax={totalItems}
            aria-label="Checklist completion progress"
          >
            <div
              className="h-full rounded-full transition-all"
              style={{ width: `${progressPct}%`, backgroundColor: 'var(--brand)' }}
            />
          </div>
        </div>
      </section>

      {/* Grouped checklist sections */}
      <div className="space-y-4">
        {groups.map((group) => (
          <section
            key={group.id}
            className="app-card p-4 sm:p-5"
            aria-labelledby={`chk-group-${group.id}`}
          >
            <div className="mb-3">
              <h2 id={`chk-group-${group.id}`} className="text-base font-bold">
                {group.title}
              </h2>
              <p className="text-xs" style={{ color: 'var(--muted)' }}>
                {group.subtitle}
              </p>
            </div>

            <div className="space-y-2.5">
              {group.items.map((item) => {
                const checked = Boolean(checkedMap[item.id]);
                const primaryLink = item.officialLinkId
                  ? getOfficialLinkById(item.officialLinkId)
                  : undefined;
                const secondaryLink = item.secondaryLinkId
                  ? getOfficialLinkById(item.secondaryLinkId)
                  : undefined;

                return (
                  <div
                    key={item.id}
                    className="app-subtle-box p-3.5 transition-opacity"
                    style={{ opacity: checked ? 0.72 : 1 }}
                  >
                    <label className="flex cursor-pointer items-start gap-3">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => onToggleItem(item.id)}
                        className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer rounded"
                      />
                      <span className="min-w-0 flex-1 space-y-1">
                        <span className="flex flex-wrap items-center gap-2">
                          <span
                            className={`text-sm font-bold leading-snug ${checked ? 'line-through' : ''}`}
                          >
                            {item.title}
                          </span>
                          {item.badge && (
                            <StatusBadge
                              tone={item.id === 'mdac-submission' ? 'warn' : 'ok'}
                              label={item.badge}
                              icon="none"
                            />
                          )}
                        </span>
                        <span className="block text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
                          {item.detail}
                        </span>
                      </span>
                    </label>

                    {(primaryLink || secondaryLink) && (
                      <div className="mt-2.5 flex flex-wrap gap-2 pl-8">
                        {primaryLink && (
                          <a
                            href={primaryLink.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold"
                            style={{
                              borderColor: 'var(--border)',
                              backgroundColor: 'var(--surface)',
                              color: 'var(--brand)',
                            }}
                          >
                            <span>{primaryLink.title}</span>
                            <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          </a>
                        )}
                        {secondaryLink && (
                          <a
                            href={secondaryLink.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold"
                            style={{
                              borderColor: 'var(--border)',
                              backgroundColor: 'var(--surface)',
                              color: 'var(--ink)',
                            }}
                          >
                            <span>{secondaryLink.title}</span>
                            <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          </a>
                        )}
                      </div>
                    )}

                    <p className="mt-2 pl-8 text-[11px]" style={{ color: 'var(--muted)' }}>
                      Last verified {item.lastVerified} · Check official source before you travel.
                    </p>
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>

      {/* Privacy Notice */}
      <section className="app-card p-4 sm:p-5" aria-labelledby="privacy-heading">
        <div className="flex items-start gap-3">
          <ShieldCheck
            className="mt-0.5 h-5 w-5 shrink-0"
            style={{ color: 'var(--brand)' }}
            aria-hidden="true"
          />
          <div className="space-y-1">
            <h2 id="privacy-heading" className="text-sm font-bold">
              On-Device Privacy
            </h2>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
              JB Trip Helper has no login, no backend server, no analytics, and no ads. Your trip
              dates, checklist ticks, itinerary, favourites, budget, expenses, and manual exchange
              rate are stored locally in your browser (<code>localStorage</code>) and never leave
              this device.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
