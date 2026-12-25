import type { CrossingId, TransportMode } from '../types/trip';

export type CongestionLevel = 'lighter' | 'moderate' | 'busy';

export interface PeakPatternAdvice {
  level: CongestionLevel;
  headline: string;
  detail: string;
  disclaimer: string;
  lastVerified: string;
}

export const PEAK_GUIDANCE_LAST_VERIFIED = '2026-12-25';
export const PEAK_DISCLAIMER =
  'Typical pattern only — not live traffic or queue times. Check LTA OneMotoring cameras and ICA advisories before leaving.';

/**
 * Static typical-pattern guidance based on recurring ICA land-checkpoint advisories
 * and day-tripper patterns. Never presented as live queue data.
 */
export function getTypicalPeakGuidance(params: {
  tripDate: string; // YYYY-MM-DD
  crossing: CrossingId;
  transportMode: TransportMode;
  targetArrivalHour: number;
}): PeakPatternAdvice {
  const { tripDate, crossing, transportMode, targetArrivalHour } = params;
  const parts = tripDate.split('-').map(Number);
  const year = parts[0] ?? 2026;
  const month = parts[1] ?? 12;
  const day = parts[2] ?? 25;
  // Use UTC noon to safely get day-of-week for the calendar date without timezone shift
  const dow = new Date(Date.UTC(year, month - 1, day, 12, 0, 0)).getUTCDay(); // 0=Sun..6=Sat

  const crossingLabel = crossing === 'woodlands' ? 'Woodlands / Causeway' : 'Tuas / Second Link';

  if (transportMode === 'train') {
    const isWeekend = dow === 0 || dow === 5 || dow === 6;
    return {
      level: isWeekend ? 'moderate' : 'lighter',
      headline: isWeekend
        ? 'Train bypasses road jams, but tickets & station queues peak on Fri–Sun'
        : 'Train bypasses road jams; clear boarding gate 20 min before departure',
      detail:
        'KTM Shuttle Tebrau takes ~5 min across the Causeway regardless of road traffic, though Woodlands Train Checkpoint security and immigration still need 30–45 min lead time.',
      disclaimer: PEAK_DISCLAIMER,
      lastVerified: PEAK_GUIDANCE_LAST_VERIFIED,
    };
  }

  // Saturday morning or Friday evening into JB are classically the heaviest northbound periods
  if (dow === 6 && targetArrivalHour >= 7 && targetArrivalHour <= 13) {
    return {
      level: 'busy',
      headline: `Saturday morning into JB is typically heaviest at ${crossingLabel}`,
      detail:
        'Northbound queues often build from 7:00 am through early afternoon. Consider crossing before 7:30 am, after 1:30 pm, or adding a relaxed clearance buffer.',
      disclaimer: PEAK_DISCLAIMER,
      lastVerified: PEAK_GUIDANCE_LAST_VERIFIED,
    };
  }

  if (dow === 5 && targetArrivalHour >= 16) {
    return {
      level: 'busy',
      headline: `Friday evening into JB is typically very busy at ${crossingLabel}`,
      detail:
        'After-work commuters and weekend travellers converge from late afternoon into the night. Add extra clearance buffer and check official traffic cameras first.',
      disclaimer: PEAK_DISCLAIMER,
      lastVerified: PEAK_GUIDANCE_LAST_VERIFIED,
    };
  }

  if (dow === 0 && targetArrivalHour >= 9 && targetArrivalHour <= 13) {
    return {
      level: 'moderate',
      headline: `Sunday morning into JB is usually moderate; plan carefully for Sunday evening return`,
      detail:
        'Entry into JB on Sunday morning is often steadier than Saturday, while the return wave back to Singapore typically peaks from 4:00 pm to 10:00 pm.',
      disclaimer: PEAK_DISCLAIMER,
      lastVerified: PEAK_GUIDANCE_LAST_VERIFIED,
    };
  }

  if (dow >= 1 && dow <= 4 && targetArrivalHour >= 10 && targetArrivalHour <= 15) {
    return {
      level: 'lighter',
      headline: `Midday weekdays (Mon–Thu) are typically calmer at ${crossingLabel}`,
      detail:
        'Outside commuter waves and school/public holidays, midday weekday crossings are usually smoother. Note that festive periods and school holidays can still be heavy.',
      disclaimer: PEAK_DISCLAIMER,
      lastVerified: PEAK_GUIDANCE_LAST_VERIFIED,
    };
  }

  return {
    level: 'moderate',
    headline: `Expect typical commuter/weekend build-up around ${crossingLabel}`,
    detail:
      crossing === 'tuas'
        ? 'Second Link often flows faster for west-side JB trips (Eco Botanic / Paradigm), but still backs up during Friday evenings, Saturday mornings, and Sunday nights.'
        : 'Woodlands Causeway handles high daily volume, especially weekday evening return commutes (4:30–8:30 pm) and weekend waves.',
    disclaimer: PEAK_DISCLAIMER,
    lastVerified: PEAK_GUIDANCE_LAST_VERIFIED,
  };
}

export function getTypicalReturnPeakNote(tripDate: string, crossing: CrossingId): string {
  const parts = tripDate.split('-').map(Number);
  const dow = new Date(Date.UTC(parts[0] ?? 2026, (parts[1] ?? 12) - 1, parts[2] ?? 25, 12)).getUTCDay();
  const label = crossing === 'woodlands' ? 'Causeway' : 'Second Link';
  if (dow === 0) {
    return `Typical pattern (not live): Sunday 4:00 pm – 10:00 pm back to Singapore via ${label} is usually the busiest return window.`;
  }
  if (dow === 6) {
    return `Typical pattern (not live): Saturday evenings (6:00 pm – 10:30 pm) back to Singapore via ${label} can see heavy queues.`;
  }
  return `Typical pattern (not live): Weekday early morning (5:00–8:30 am) and evening dinner hours can tighten queues back into Singapore.`;
}
