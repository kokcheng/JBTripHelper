import { describe, expect, it } from 'vitest';
import { CURATED_PLACES } from '../../src/data/places';
import { analyzeItinerary } from '../../src/lib/itinerary';

describe('Itinerary duration totals and area zig-zag warnings', () => {
  it('stays warning-free when stops are grouped in the same area', () => {
    const summary = analyzeItinerary(
      [
        { id: '1', placeId: 'hiap-joo-bakery', durationMinutes: 30 },
        { id: '2', placeId: 'flowers-in-the-window', durationMinutes: 60 },
        { id: '3', placeId: 'jb-city-square', durationMinutes: 90 },
      ],
      CURATED_PLACES,
    );

    expect(summary.totalStopMinutes).toBe(180);
    expect(summary.areasVisited).toEqual(['jb-sentral']);
    expect(summary.warnings).toHaveLength(0);
    expect(summary.spendEstimateMyr).toEqual({
      min: 35,
      max: 85,
      pricedStopsCount: 2,
    });
  });

  it('warns on long cross-JB hops and backtracking between areas', () => {
    const summary = analyzeItinerary(
      [
        { id: '1', placeId: 'seven-oaks-eco-botanic', durationMinutes: 60 }, // eco-botanic (west)
        { id: '2', placeId: 'the-toast-mount-austin', durationMinutes: 45 }, // mount-austin (northeast) -> long hop!
        { id: '3', placeId: 'jaya-grocer-eco-galleria', durationMinutes: 45 }, // back to eco-botanic -> long hop + backtrack!
      ],
      CURATED_PLACES,
    );

    expect(summary.totalStopMinutes).toBe(150);
    expect(summary.estimatedTravelMinMinutes).toBeGreaterThanOrEqual(70);
    expect(summary.warnings.some((w) => w.type === 'long-hop')).toBe(true);
    expect(summary.warnings.some((w) => w.type === 'backtrack')).toBe(true);
  });
});
