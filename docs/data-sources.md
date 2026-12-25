# Data Sources & Snapshot Pipeline

JB Trip Helper runs strictly on **GitHub Pages** (static hosting, no backend server, no runtime API keys). Dynamic external data is fetched by GitHub Actions into static normalized JSON (`public/data/snapshot.json`) and deployed with the built PWA.

## 1. Snapshot APIs (Key-Free Public Sources)

| Dataset | Provider | Endpoint Used | Auth / Key | Refresh Rate | Licence & Terms | Last Verified |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Johor Bahru Weather Forecast** | [Open-Meteo](https://open-meteo.com/) | `https://api.open-meteo.com/v1/forecast?latitude=1.4628&longitude=103.7634&current=...&hourly=...&daily=...&timezone=Asia%2FSingapore&forecast_days=2` | None | Hourly via GitHub Actions (`17 * * * *` UTC) | Free for **non-commercial use** (<10,000 calls/day). Data licensed under **CC BY 4.0** — attribution required: *"Weather data by Open-Meteo.com"*. Commercial deployments (e.g., if ads/monetisation are added in v2) require a paid Open-Meteo commercial plan. | 2026-12-25 |
| **SGD → MYR Reference Exchange Rate** | [Frankfurter](https://frankfurter.dev/) | `https://api.frankfurter.dev/v1/latest?base=SGD&symbols=MYR` | None | Hourly workflow fetch (underlying ECB reference rate updates once per European business day around 16:00 CET) | Frankfurter software is **MIT-licensed**; rates are public reference data published by the **European Central Bank (ECB)** provided *as-is* without warranty. Retail money-changer and card rates differ. | 2026-12-25 |

### Important Honesty & Freshness Rules

- **Not live data:** Both weather and FX are **static snapshots** generated during the hourly GitHub Actions build. The UI always labels weather as a *forecast snapshot* and FX as a *reference rate* with explicit fetch timestamps and stale badges.
- **Independent fetch & fallback:** `scripts/fetch-data.ts` fetches Open-Meteo and Frankfurter in parallel (`Promise.allSettled`). If one fails, that section falls back to the previous deployed snapshot at `PREVIOUS_SNAPSHOT_URL` and is marked `status: "stale"`. If no previous snapshot exists, it is marked `status: "unavailable"`.
- **Fail-safe deploy:** The GitHub Actions job exits non-zero **only if both sources fail**, leaving the previous GitHub Pages deployment intact and live.
- **No raw errors in UI:** Technical error details (HTTP status codes, timeouts) are logged only in GitHub Actions logs; the snapshot stores only friendly fallback copy for end users.
- **Zero secrets:** No API keys, tokens, or `VITE_*` secrets exist anywhere in the frontend, snapshot JSON, or git history.

## 2. Snapshot Schema (`public/data/snapshot.json`)

```json
{
  "schemaVersion": 1,
  "generatedAt": "2026-12-25T09:17:00.000Z",
  "mode": "live",
  "weather": {
    "status": "ok | stale | unavailable",
    "source": "Open-Meteo Forecast API (Johor Bahru)",
    "sourceUrl": "https://open-meteo.com/",
    "attribution": "Weather data by Open-Meteo.com (CC BY 4.0)",
    "sourceUpdatedAt": "2026-12-25T17:00",
    "fetchedAt": "2026-12-25T09:17:00.000Z",
    "errorSummary": null,
    "data": { "...": "..." }
  },
  "fx": {
    "status": "ok | stale | unavailable",
    "source": "Frankfurter (ECB reference rates)",
    "sourceUrl": "https://frankfurter.dev/",
    "attribution": "Reference exchange rate via Frankfurter (European Central Bank daily reference rates)",
    "sourceUpdatedAt": "2026-12-24",
    "fetchedAt": "2026-12-25T09:17:00.000Z",
    "errorSummary": null,
    "data": { "base": "SGD", "quote": "MYR", "rate": 3.3145, "rateDate": "2026-12-24", "note": "..." }
  }
}
```

## 3. Intentionally Excluded in v1

- **Live Causeway / Second Link traffic & checkpoint wait times:** No official key-free public JSON API exists for queue durations; scraping third-party sites is explicitly prohibited. Instead, the app provides static typical peak patterns clearly marked as non-live guidance and direct links to official LTA OneMotoring traffic cameras and ICA advisories.
- **Live KTM Shuttle Tebrau seat availability:** KTMB does not offer a public unauthenticated seat-availability API. The app displays the curated timetable and links to KTMB's official KITS booking portal.
