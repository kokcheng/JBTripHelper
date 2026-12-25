export const SG_MY_TIMEZONE = 'Asia/Singapore';

/**
 * Returns YYYY-MM-DD in Asia/Singapore (UTC+8, identical to Asia/Kuala_Lumpur).
 */
export function getTodaySgDate(now: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: SG_MY_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(now);
}

/**
 * Adds a whole number of calendar days to a YYYY-MM-DD date string safely.
 */
export function addDaysToSgDate(yyyyMmDd: string, days: number): string {
  const [y, m, d] = yyyyMmDd.split('-').map(Number);
  if (!y || !m || !d) return yyyyMmDd;
  const dt = new Date(Date.UTC(y, m - 1, d + days, 12, 0, 0));
  const year = dt.getUTCFullYear();
  const month = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const day = String(dt.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Returns minutes since midnight (0..1439) in Asia/Singapore (UTC+8).
 */
export function getCurrentSgMinutes(now: Date = new Date()): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: SG_MY_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);
  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
  return (hour % 24) * 60 + minute;
}

/**
 * Returns the current hour string in Asia/Singapore local ISO format, e.g. "2026-12-25T18:00".
 */
export function getCurrentSgIsoHour(now: Date = new Date()): string {
  const dateStr = getTodaySgDate(now);
  const hour = Math.floor(getCurrentSgMinutes(now) / 60);
  return `${dateStr}T${String(hour).padStart(2, '0')}:00`;
}

export function parseTimeToMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr ?? 0);
  const m = Number(mStr ?? 0);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return h * 60 + m;
}

export function minutesToHHMM(totalMinutes: number): string {
  const wrapped = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Formats minutes since midnight into 12-hour time with a non-breaking space
 * between digits and am/pm so times like "4:20 pm" never wrap awkwardly.
 */
export function formatMinutes12h(totalMinutes: number): string {
  const wrapped = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const h24 = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  const suffix = h24 >= 12 ? 'pm' : 'am';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')}\u00A0${suffix}`;
}

export function formatHHMM12h(hhmm: string): string {
  return formatMinutes12h(parseTimeToMinutes(hhmm));
}

export function formatDuration(minutes: number): string {
  const rounded = Math.max(0, Math.round(minutes));
  const h = Math.floor(rounded / 60);
  const m = rounded % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h} hr`;
  return `${h} hr ${m} min`;
}

export function formatSgTimestamp(isoOrLocal: string | null): string {
  if (!isoOrLocal) return 'Unavailable';
  // If date-only (YYYY-MM-DD)
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoOrLocal)) {
    const [y, m, d] = isoOrLocal.split('-').map(Number);
    const date = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, d ?? 1, 12));
    return new Intl.DateTimeFormat('en-SG', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(date);
  }
  // If local SG timestamp without offset (e.g. "2026-12-25T14:00")
  const parsed =
    isoOrLocal.endsWith('Z') || /[+-]\d{2}:\d{2}$/.test(isoOrLocal)
      ? new Date(isoOrLocal)
      : new Date(`${isoOrLocal}+08:00`);

  if (Number.isNaN(parsed.getTime())) return isoOrLocal;

  return `${new Intl.DateTimeFormat('en-SG', {
    timeZone: SG_MY_TIMEZONE,
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(parsed)} SGT`;
}

export function formatTripDateDisplay(yyyyMmDd: string): string {
  const [y, m, d] = yyyyMmDd.split('-').map(Number);
  if (!y || !m || !d) return yyyyMmDd;
  const date = new Date(Date.UTC(y, m - 1, d, 12));
  return new Intl.DateTimeFormat('en-SG', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

export function formatShortDayLabel(yyyyMmDd: string): string {
  const [y, m, d] = yyyyMmDd.split('-').map(Number);
  if (!y || !m || !d) return yyyyMmDd;
  const date = new Date(Date.UTC(y, m - 1, d, 12));
  return new Intl.DateTimeFormat('en-SG', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(date);
}

export function hoursSince(isoTimestamp: string | null, now: Date = new Date()): number | null {
  if (!isoTimestamp) return null;
  const parsed = new Date(isoTimestamp);
  if (Number.isNaN(parsed.getTime())) return null;
  return (now.getTime() - parsed.getTime()) / (1000 * 60 * 60);
}
