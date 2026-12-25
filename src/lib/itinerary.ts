import { getAreaTravelEstimate, JB_AREAS } from '../data/areas';
import type { AreaId, ItineraryStop, Place } from '../types/trip';

export interface ItineraryWarning {
  type: 'long-hop' | 'backtrack';
  message: string;
}

export interface ItinerarySummary {
  totalStopMinutes: number;
  estimatedTravelMinMinutes: number;
  estimatedTravelMaxMinutes: number;
  totalDayMinMinutes: number;
  totalDayMaxMinutes: number;
  spendEstimateMyr: { min: number; max: number; pricedStopsCount: number } | null;
  areasVisited: AreaId[];
  warnings: ItineraryWarning[];
  legEstimates: Array<{
    fromStopId: string;
    toStopId: string;
    label: string;
    isLongHop: boolean;
  }>;
}

export function analyzeItinerary(stops: ItineraryStop[], places: Place[]): ItinerarySummary {
  const placeMap = new Map(places.map((p) => [p.id, p]));
  let totalStopMinutes = 0;
  let estimatedTravelMinMinutes = 0;
  let estimatedTravelMaxMinutes = 0;
  let minSpend = 0;
  let maxSpend = 0;
  let pricedStopsCount = 0;

  const areasVisited: AreaId[] = [];
  const seenAreas = new Set<AreaId>();
  const warnings: ItineraryWarning[] = [];
  const legEstimates: ItinerarySummary['legEstimates'] = [];

  let prevPlace: Place | null = null;
  let prevStopId: string | null = null;

  for (const stop of stops) {
    const place = placeMap.get(stop.placeId);
    if (!place) continue;

    totalStopMinutes += Math.max(0, stop.durationMinutes);

    if (place.priceBandMyr) {
      minSpend += place.priceBandMyr.min;
      maxSpend += place.priceBandMyr.max;
      pricedStopsCount += 1;
    }

    if (prevPlace && prevStopId) {
      const hop = getAreaTravelEstimate(prevPlace.area, place.area);
      estimatedTravelMinMinutes += hop.minMinutes;
      estimatedTravelMaxMinutes += hop.maxMinutes;
      legEstimates.push({
        fromStopId: prevStopId,
        toStopId: stop.id,
        label: hop.label,
        isLongHop: hop.isLongHop,
      });

      if (hop.isLongHop) {
        warnings.push({
          type: 'long-hop',
          message: `Long cross-JB hop: ${JB_AREAS[prevPlace.area].shortName} → ${JB_AREAS[place.area].shortName} (${hop.label}). Consider grouping nearby areas together.`,
        });
      }

      if (place.area !== prevPlace.area && seenAreas.has(place.area)) {
        warnings.push({
          type: 'backtrack',
          message: `Backtracking to ${JB_AREAS[place.area].shortName} after leaving it. Reordering stops can save ride time.`,
        });
      }
    }

    if (!seenAreas.has(place.area)) {
      seenAreas.add(place.area);
      areasVisited.push(place.area);
    }

    prevPlace = place;
    prevStopId = stop.id;
  }

  return {
    totalStopMinutes,
    estimatedTravelMinMinutes,
    estimatedTravelMaxMinutes,
    totalDayMinMinutes: totalStopMinutes + estimatedTravelMinMinutes,
    totalDayMaxMinutes: totalStopMinutes + estimatedTravelMaxMinutes,
    spendEstimateMyr:
      pricedStopsCount > 0 ? { min: minSpend, max: maxSpend, pricedStopsCount } : null,
    areasVisited,
    warnings,
    legEstimates,
  };
}
