import { JB_AREAS } from '../data/areas';
import type { Place, TripPlanState } from '../types/trip';
import { formatDuration, formatTripDateDisplay } from './time';
import type { OutboundPlanResult, ReturnPlanResult } from './planner';

export function formatTripAsPlainText(params: {
  trip: TripPlanState;
  outbound: OutboundPlanResult;
  returnPlan: ReturnPlanResult;
  places: Place[];
}): string {
  const { trip, outbound, returnPlan, places } = params;
  const placeMap = new Map(places.map((p) => [p.id, p]));
  const modeLabel =
    trip.transportMode === 'train'
      ? 'KTM Shuttle Tebrau'
      : trip.transportMode === 'bus'
        ? 'Cross-border bus'
        : 'Car';
  const crossingLabel =
    outbound.crossing === 'woodlands' ? 'Woodlands / Causeway' : 'Tuas / Second Link';

  const lines: string[] = [
    `${trip.planName || 'JB Day Trip'} — ${formatTripDateDisplay(trip.tripDate)}`,
    `Mode: ${modeLabel} via ${crossingLabel}`,
    `Leave SG by: ${outbound.leaveHomeDisplay} → Arrive JB: ${outbound.arriveJbDisplay}`,
    `Head back by: ${returnPlan.headBackByDisplay} → Back in SG: ${returnPlan.expectedBackSgDisplay}`,
  ];

  if (outbound.matchedKtmTrain) {
    lines.push(
      `Outbound KTM: ${outbound.matchedKtmTrain.train.trainNumber} (${outbound.matchedKtmTrain.train.departureTime}, gate closes ${outbound.matchedKtmTrain.gateClosesDisplay})`,
    );
  }
  if (returnPlan.matchedKtmTrain) {
    lines.push(
      `Return KTM: ${returnPlan.matchedKtmTrain.train.trainNumber} (${returnPlan.matchedKtmTrain.train.departureTime}, gate closes ${returnPlan.matchedKtmTrain.gateClosesDisplay})`,
    );
  }

  if (trip.stops.length > 0) {
    lines.push('', 'Itinerary:');
    trip.stops.forEach((stop, idx) => {
      const place = placeMap.get(stop.placeId);
      if (!place) return;
      lines.push(
        `${idx + 1}. ${place.name} (${JB_AREAS[place.area].shortName}) — ${formatDuration(stop.durationMinutes)}`,
      );
    });
  }

  lines.push('', 'Planned offline with JB Trip Helper (times in SGT/MYT UTC+8).');
  return lines.join('\n');
}

export async function shareOrCopyText(
  title: string,
  text: string,
): Promise<'shared' | 'copied' | 'failed'> {
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text });
      return 'shared';
    } catch (error) {
      // User cancelled share sheet -> treat gracefully without falling back unnecessarily
      if (error instanceof DOMException && error.name === 'AbortError') {
        return 'failed';
      }
    }
  }

  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return 'copied';
    } catch {
      return 'failed';
    }
  }

  return 'failed';
}
