# JB Trip Helper

A mobile-first, offline-first Progressive Web App (PWA) for Singapore residents planning day trips to Johor Bahru (JB), Malaysia — hosted strictly on **GitHub Pages** with zero backend servers, zero databases, zero accounts, and zero API keys.

## Architecture

```text
GitHub Actions (push to main, manual workflow_dispatch, hourly cron 17 * * * * UTC)
  ├── runs npm ci, typecheck, lint, and Vitest unit tests
  ├── scripts/fetch-data.ts calls key-free public APIs:
  │     • Open-Meteo (JB weather forecast)
  │     • Frankfurter (ECB SGD -> MYR reference rate)
  ├── normalizes into static public/data/snapshot.json
  │     (independent per-source fallback to previous deployed snapshot if one fails)
  ├── Vite builds the PWA + precaches app shell, curated data & sample snapshot
  │     (copies dist/index.html -> dist/404.html for SPA fallback)
  └── deploys dist/ via actions/upload-pages-artifact + actions/deploy-pages
        │
        ▼
GitHub Pages (static HTTPS hosting at /<repo-name>/)
        │
        ▼
User's phone / browser (works offline in JB after first load)
  ├── Service worker precaches app shell + curated places, KTM times, checklists
  ├── NetworkFirst runtime cache serves last weather/FX snapshot offline
  └── Trip plan, itinerary, checklist ticks, favourites, budget, expenses &
      manual FX rate stay strictly on-device in localStorage
```

### Why GitHub Pages-Only?

- **Zero operational cost and zero backend maintenance:** Static hosting removes servers, databases, secrets, and uptime headaches.
- **Offline-first by design:** Because all curated rules, KTM timetables, JB places, and planning math ship inside the precached PWA bundle, opening the app in JB without roaming data works reliably.
- **Privacy by default:** No accounts, no tracking, no analytics, and no server storage.

### Honest Limitations in v1

- **No live checkpoint traffic or queue times:** V1 does not scrape third-party traffic sites. Instead, it shows clearly labelled typical peak patterns (*"Typical pattern — not live traffic"*) and direct links to official LTA OneMotoring traffic cameras and ICA checkpoint advisories.
- **No live KTM Shuttle Tebrau seat availability:** Displays the curated KTMB timetable with gate-close calculations and links directly to KTMB KITS booking.
- **Snapshot weather & FX (not live):** Weather and SGD/MYR rates refresh hourly via GitHub Actions and display fetch timestamps and stale badges when old or offline.
- **iOS Safari PWA notes:** On iOS Safari, users install the PWA via **Share → Add to Home Screen**. Safari may evict cached data if the PWA is unused for weeks, and background sync/push notifications are not used in v1. Always open the app once on Wi-Fi before crossing.

---

## Tech Stack & Choices

- **Frontend:** Vite + React 19 + TypeScript (strict mode) + Tailwind CSS v4
- **PWA / Offline:** `vite-plugin-pwa` (Workbox) with `registerType: 'prompt'` update toast, precached app shell + sample snapshot, and `NetworkFirst` runtime caching for `data/snapshot.json`
- **Snapshot script:** TypeScript executed via `tsx` (`scripts/fetch-data.ts`). **Why `tsx` over plain `.mjs`?** The fetch/normalization script imports the exact same `AppSnapshot` TypeScript interfaces from `src/types/snapshot.ts`, so any schema drift between the generator and the frontend is caught immediately during `npm run typecheck` and Vitest runs.
- **Routing & GitHub Pages SPA fallback:** Uses **hash routing** (`#/today`, `#/plan`, `#/places`, `#/money`, `#/checklist`) so all views, browser back/forward, bookmarks, and offline reloads work cleanly under any GitHub Pages subpath. As a belt-and-suspenders fallback for direct path deep links, `scripts/postbuild-pages.mjs` also copies `dist/index.html` to `dist/404.html`.
- **Tests:** Vitest for unit tests (planner/KTM snapping, MDAC date logic, mode filtering, money/split/expenses, itinerary zig-zag warnings, snapshot normalization/fallback, base-path URLs).

---

## Local Development

### Prerequisites

- Node.js 22+ and npm

### Commands

```bash
# 1. Install dependencies
npm install

# 2. Generate a local snapshot from offline fixtures (no internet required)
npm run fetch-data:fixture

# 3. Start local dev server at http://localhost:5173/
npm run dev
```

Other scripts:

```bash
npm run fetch-data         # Fetch live Open-Meteo + Frankfurter snapshots into public/data/snapshot.json
npm run fetch-data:fixture # Generate public/data/snapshot.json from fixtures/ (works offline)
npm run typecheck          # Strict TypeScript check (tsc --noEmit)
npm run lint               # ESLint (forbids explicit `any`)
npm test                   # Run all Vitest unit tests
npm run build              # Typecheck + Vite build + copy dist/index.html -> dist/404.html
```

To test a production build under a simulated GitHub Pages subpath locally:

```bash
VITE_BASE_PATH=/JBTripHelper/ npm run build
```

---

## GitHub Pages Deployment

### 1. Required GitHub Repository Settings (One-Time Setup)

1. Go to your GitHub repository → **Settings → Pages**.
2. Under **Build and deployment → Source**, choose **GitHub Actions** (not "Deploy from a branch").
3. Push to `main`, or trigger the workflow manually:
   - Go to **Actions → Refresh snapshots & deploy GitHub Pages → Run workflow → main**.
4. Once the workflow completes, open the deployed URL shown in the `deploy` job output:
   - Project site URL: `https://<your-username>.github.io/<repository-name>/` (e.g., `https://kokcheng.github.io/JBTripHelper/`).

### 2. Configuring Vite Base Path (`VITE_BASE_PATH`)

- **Project site (`https://<user>.github.io/<repo>/`):** Handled automatically in `.github/workflows/deploy-pages.yml` via `VITE_BASE_PATH: /${{ github.event.repository.name }}/`.
- **User/Organization site (`https://<user>.github.io/`) or Custom Domain:** Change `VITE_BASE_PATH` in `.github/workflows/deploy-pages.yml` to `/`.
- All manifest `start_url`, `scope`, icon links, service worker precache paths, and snapshot fetches (`import.meta.env.BASE_URL`) adapt automatically.

### 3. Scheduled Refresh & 60-Day GitHub Actions Note

- `.github/workflows/deploy-pages.yml` runs hourly at minute 17 (`17 * * * *` UTC), on every push to `main`, and on manual `workflow_dispatch`.
- **Failure & fallback behaviour:**
  - Open-Meteo and Frankfurter are fetched independently (`Promise.allSettled`).
  - If one fails, `scripts/fetch-data.ts` fetches the currently live snapshot from `PREVIOUS_SNAPSHOT_URL` and reuses that section marked `status: "stale"`. If no previous snapshot exists yet, that section is marked `status: "unavailable"`.
  - If **both** sources fail, the workflow exits non-zero so GitHub Pages keeps the previous working deployment live.
- **Public repository 60-day inactivity limit:** GitHub automatically disables scheduled workflows in public repositories after 60 days with no repository activity. To re-enable: open **Actions → Refresh snapshots & deploy GitHub Pages → Enable workflow** (or run it manually / push a content verification update).

---

## Updating Curated Content

All curated data lives under `src/data/` and is documented in [`docs/content-verification.md`](docs/content-verification.md):

| What changed | File(s) to edit | Verification checklist |
| :--- | :--- | :--- |
| **KTM Shuttle Tebrau times, fares, or RTS Link retirement** | `src/data/ktmTimetable.ts` | Check [KTMB Shuttle Tebrau](https://www.ktmb.com.my/shuttle-tebrau/) & [KITS FAQ](https://online.ktmb.com.my/Home/ShuttleFAQ); update `effectiveDate` and `lastVerified`; run `npm test`. To retire Shuttle Tebrau when RTS Link opens, replace or swap the timetable module. |
| **MDAC, VEP, 3/4-tank, toll or Customs rules** | `src/data/checklist.ts`, `src/lib/checklistLogic.ts`, `src/data/officialLinks.ts` | Verify against [JIM](https://www.imi.gov.my/), [MFA Malaysia](https://www.mfa.gov.sg/travelling-overseas/travel-advisories-notices-and-visa-information/malaysia/), [JPJ VEP](https://vep.jpj.gov.my/), [LTA OneMotoring](https://onemotoring.lta.gov.sg/content/onemotoring/home/driving/entering_and_exiting_singapore/vehicles-registered-in-singapore.html), and [Singapore Customs](https://www.customs.gov.sg/at-customs/arriving-in-singapore/duty-free-concession-gst-relief/). Update `lastVerified` and `docs/content-verification.md`. |
| **Curated JB places or areas** | `src/data/places.ts`, `src/data/areas.ts` | Confirm venue is still open and address is accurate; never add unverified hours, ratings, or "best" claims; update `lastVerified`. |
| **Snapshot APIs** | `scripts/fetch-data.ts`, `scripts/normalize-snapshot.ts` | Update `docs/data-sources.md`, refresh `fixtures/`, and run `npm test`. |

---

## Data-Source Attribution & Licences

See [`docs/data-sources.md`](docs/data-sources.md) for full details.

- **Weather:** Weather data by [Open-Meteo.com](https://open-meteo.com/), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) (free for non-commercial use; commercial use in a future monetised v2 requires an Open-Meteo commercial plan).
- **Exchange Rate:** Reference rates via [Frankfurter](https://frankfurter.dev/) (MIT-licensed open-source API serving European Central Bank daily reference rates, provided as-is).

---

## Privacy

- No user accounts, no backend database, no third-party analytics, no cookies, and no ads in v1.
- All user data (trip date, crossing, transport mode, itinerary stops, checklist ticks, favourites, budget, expenses, manual FX rate, theme preference) is stored exclusively on-device in `localStorage`.
- No precise home address is collected — Singapore starting areas are broad region presets or user-entered travel minutes.

---

## Extension Points & v2 Ideas

- **Future live-data provider (`SnapshotProvider` in `src/types/snapshot.ts`):** Swap or augment `staticSnapshotProvider` if an official key-free checkpoint/RTS Link API becomes available.
- **Future ad slot (`src/components/AdSlotPlaceholder.tsx`):** Dormant placeholder rendering `null` in v1 (remember to upgrade Open-Meteo to a commercial licence if monetising).
- **Future v2 features:** RTS Link timetable integration once live, local notification reminders before KTM gate close, and multi-trip history export/import JSON.
