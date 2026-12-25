import { Check, ExternalLink, Heart, MapPin, Navigation, Plus, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { JB_AREA_LIST, JB_AREAS } from '../data/areas';
import {
  buildGoogleMapsUrl,
  buildWazeUrl,
  CURATED_PLACES,
  PLACE_CATEGORY_LABELS,
} from '../data/places';
import type { AreaId, PlaceCategory } from '../types/trip';

interface PlacesViewProps {
  favorites: string[];
  plannedPlaceIds: string[];
  onToggleFavorite: (placeId: string) => void;
  onAddToPlan: (placeId: string) => void;
}

const CATEGORIES: PlaceCategory[] = ['cafe', 'food', 'mall', 'massage', 'grocery', 'attraction'];

export function PlacesView({
  favorites,
  plannedPlaceIds,
  onToggleFavorite,
  onAddToPlan,
}: PlacesViewProps) {
  const [query, setQuery] = useState('');
  const [selectedArea, setSelectedArea] = useState<AreaId | 'all'>('all');
  const [selectedCategory, setSelectedCategory] = useState<PlaceCategory | 'all'>('all');
  const [nearJbSentralOnly, setNearJbSentralOnly] = useState(false);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [recentlyAddedId, setRecentlyAddedId] = useState<string | null>(null);

  const filteredPlaces = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CURATED_PLACES.filter((place) => {
      if (selectedArea !== 'all' && place.area !== selectedArea) return false;
      if (selectedCategory !== 'all' && place.category !== selectedCategory) return false;
      if (nearJbSentralOnly && !place.nearJbSentral) return false;
      if (favoritesOnly && !favorites.includes(place.id)) return false;
      if (q) {
        const haystack =
          `${place.name} ${place.whyGo} ${place.address} ${place.landmark} ${JB_AREAS[place.area].name} ${PLACE_CATEGORY_LABELS[place.category]}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [query, selectedArea, selectedCategory, nearJbSentralOnly, favoritesOnly, favorites]);

  const groupedByArea = useMemo(() => {
    return JB_AREA_LIST.map((area) => ({
      area,
      places: filteredPlaces.filter((p) => p.area === area.id),
    })).filter((group) => group.places.length > 0);
  }, [filteredPlaces]);

  const handleAdd = (placeId: string) => {
    onAddToPlan(placeId);
    setRecentlyAddedId(placeId);
    setTimeout(() => setRecentlyAddedId((prev) => (prev === placeId ? null : prev)), 2000);
  };

  const resetFilters = () => {
    setQuery('');
    setSelectedArea('all');
    setSelectedCategory('all');
    setNearJbSentralOnly(false);
    setFavoritesOnly(false);
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold tracking-tight sm:text-2xl">Curated JB Places</h1>
        <p className="mt-0.5 text-sm" style={{ color: 'var(--muted)' }}>
          Grouped by area to avoid zig-zagging across JB. Opening hours may change — check before
          going.
        </p>
      </div>

      {/* Search & Filters */}
      <section className="app-card space-y-3 p-4" aria-label="Filter places">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2"
            style={{ color: 'var(--muted)' }}
            aria-hidden="true"
          />
          <label htmlFor="places-search" className="sr-only">
            Search places by name, food, mall, or area
          </label>
          <input
            id="places-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search banana cake, massage, Mid Valley, Eco Botanic…"
            className="app-input pl-10"
          />
        </div>

        {/* Quick toggles */}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            aria-pressed={nearJbSentralOnly}
            onClick={() => setNearJbSentralOnly((v) => !v)}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold"
            style={
              nearJbSentralOnly
                ? {
                    backgroundColor: 'var(--brand)',
                    color: 'var(--brand-ink)',
                    borderColor: 'var(--brand)',
                  }
                : { borderColor: 'var(--border)' }
            }
          >
            <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Near JB Sentral (walkable / short ride)</span>
          </button>

          <button
            type="button"
            aria-pressed={favoritesOnly}
            onClick={() => setFavoritesOnly((v) => !v)}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold"
            style={
              favoritesOnly
                ? {
                    backgroundColor: 'var(--brand)',
                    color: 'var(--brand-ink)',
                    borderColor: 'var(--brand)',
                  }
                : { borderColor: 'var(--border)' }
            }
          >
            <Heart className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Favourites ({favorites.length})</span>
          </button>
        </div>

        {/* Area chips */}
        <div>
          <span className="mb-1.5 block text-xs font-semibold" style={{ color: 'var(--muted)' }}>
            Area
          </span>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by area">
            <button
              type="button"
              aria-pressed={selectedArea === 'all'}
              onClick={() => setSelectedArea('all')}
              className="min-h-10 rounded-full border px-3 text-xs font-semibold"
              style={
                selectedArea === 'all'
                  ? {
                      backgroundColor: 'var(--brand-soft)',
                      color: 'var(--brand)',
                      borderColor: 'var(--brand)',
                    }
                  : { borderColor: 'var(--border)' }
              }
            >
              All areas
            </button>
            {JB_AREA_LIST.map((area) => {
              const active = selectedArea === area.id;
              return (
                <button
                  key={area.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedArea(area.id)}
                  className="min-h-10 rounded-full border px-3 text-xs font-semibold"
                  style={
                    active
                      ? {
                          backgroundColor: 'var(--brand-soft)',
                          color: 'var(--brand)',
                          borderColor: 'var(--brand)',
                        }
                      : { borderColor: 'var(--border)' }
                  }
                >
                  {area.shortName}
                </button>
              );
            })}
          </div>
        </div>

        {/* Category chips */}
        <div>
          <span className="mb-1.5 block text-xs font-semibold" style={{ color: 'var(--muted)' }}>
            Category
          </span>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by category">
            <button
              type="button"
              aria-pressed={selectedCategory === 'all'}
              onClick={() => setSelectedCategory('all')}
              className="min-h-10 rounded-full border px-3 text-xs font-semibold"
              style={
                selectedCategory === 'all'
                  ? {
                      backgroundColor: 'var(--brand-soft)',
                      color: 'var(--brand)',
                      borderColor: 'var(--brand)',
                    }
                  : { borderColor: 'var(--border)' }
              }
            >
              All categories
            </button>
            {CATEGORIES.map((cat) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedCategory(cat)}
                  className="min-h-10 rounded-full border px-3 text-xs font-semibold"
                  style={
                    active
                      ? {
                          backgroundColor: 'var(--brand-soft)',
                          color: 'var(--brand)',
                          borderColor: 'var(--brand)',
                        }
                      : { borderColor: 'var(--border)' }
                  }
                >
                  {PLACE_CATEGORY_LABELS[cat]}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Results grouped by area */}
      {groupedByArea.length === 0 ? (
        <section className="app-card p-8 text-center">
          <p className="text-base font-bold">No matching JB places</p>
          <p className="mt-1 text-sm" style={{ color: 'var(--muted)' }}>
            Try clearing one of your filters or searching a broader term.
          </p>
          <button type="button" onClick={resetFilters} className="app-btn-primary mt-4 text-sm">
            Reset all filters
          </button>
        </section>
      ) : (
        <div className="space-y-6">
          {groupedByArea.map(({ area, places }) => (
            <section key={area.id} aria-labelledby={`area-heading-${area.id}`} className="space-y-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h2 id={`area-heading-${area.id}`} className="text-base font-bold">
                    {area.name}
                  </h2>
                  <p className="text-xs" style={{ color: 'var(--muted)' }}>
                    From Causeway: {area.fromCausewayEstimate} · From 2nd Link:{' '}
                    {area.fromSecondLinkEstimate} (est.)
                  </p>
                </div>
                <span className="text-xs font-semibold" style={{ color: 'var(--muted)' }}>
                  {places.length} {places.length === 1 ? 'place' : 'places'}
                </span>
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                {places.map((place) => {
                  const isFav = favorites.includes(place.id);
                  const inPlan = plannedPlaceIds.includes(place.id);
                  const justAdded = recentlyAddedId === place.id;

                  return (
                    <article
                      key={place.id}
                      className="app-card flex flex-col justify-between gap-3 p-4"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className="rounded-full px-2 py-0.5 text-[11px] font-semibold"
                                style={{
                                  backgroundColor: 'var(--brand-soft)',
                                  color: 'var(--brand)',
                                }}
                              >
                                {PLACE_CATEGORY_LABELS[place.category]}
                              </span>
                              {place.priceBandMyr && (
                                <span
                                  className="tabular-nums rounded-full px-2 py-0.5 text-[11px] font-semibold"
                                  style={{
                                    backgroundColor: 'var(--surface-subtle)',
                                    color: 'var(--ink)',
                                  }}
                                >
                                  {place.priceBandMyr.label}
                                </span>
                              )}
                            </div>
                            <h3 className="mt-1.5 text-base font-bold leading-snug">{place.name}</h3>
                          </div>

                          <button
                            type="button"
                            aria-label={
                              isFav
                                ? `Remove ${place.name} from favourites`
                                : `Save ${place.name} to favourites`
                            }
                            aria-pressed={isFav}
                            onClick={() => onToggleFavorite(place.id)}
                            className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl border"
                            style={{
                              borderColor: 'var(--border)',
                              color: isFav ? 'var(--danger-ink)' : 'var(--muted)',
                            }}
                          >
                            <Heart
                              className="h-4 w-4"
                              fill={isFav ? 'currentColor' : 'none'}
                              aria-hidden="true"
                            />
                          </button>
                        </div>

                        <p className="text-sm">{place.whyGo}</p>
                        <p className="text-xs" style={{ color: 'var(--muted)' }}>
                          {place.landmark} · {place.address}
                        </p>
                        <p className="text-xs" style={{ color: 'var(--muted)' }}>
                          <strong>Hours:</strong> {place.hoursNote}
                        </p>
                      </div>

                      <div className="space-y-2 border-t pt-3" style={{ borderColor: 'var(--border)' }}>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => handleAdd(place.id)}
                            className="app-btn-primary flex-1 text-xs"
                          >
                            {justAdded ? (
                              <>
                                <Check className="h-4 w-4" aria-hidden="true" />
                                <span>Added to plan</span>
                              </>
                            ) : (
                              <>
                                <Plus className="h-4 w-4" aria-hidden="true" />
                                <span>{inPlan ? 'Add again' : 'Add to plan'}</span>
                              </>
                            )}
                          </button>
                          <a
                            href={buildGoogleMapsUrl(place)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="app-btn-secondary text-xs"
                          >
                            <span>Maps</span>
                            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                          </a>
                          <a
                            href={buildWazeUrl(place)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="app-btn-secondary text-xs"
                          >
                            <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Waze</span>
                          </a>
                        </div>
                        <p className="text-[11px]" style={{ color: 'var(--muted)' }}>
                          Last verified {place.lastVerified} · Hours may change — check before going.
                        </p>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
