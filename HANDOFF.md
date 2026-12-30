# HANDOFF — دکل من (Dakal-e Man)

> Last updated: `2026-12-30`  
> Purpose: Complete onboarding guide so any agent or developer can immediately work on **دکل من** without reading the entire repository.

---

## 1. Quick Identity & Live Resources

| Item | Value |
|---|---|
| **Project Path** | `D:\project\dakal-man` (moved from `C:\Users\sajjad.ka21\.gemini\antigravity\scratch\dakal-man`) |
| **GitHub Repo** | `https://github.com/sajjadka21/dakal-man` (`public`, branch `master`) |
| **Live URL (Cloudflare Workers)** | `https://dakal-man.tangi.workers.dev` |
| **Cloudflare Account Subdomain** | `tangi.workers.dev` (renamed from `sajjad-kazemi-edu`) |
| **Cloudflare Worker Name** | `dakal-man` |
| **Cloudflare D1 Database** | Name: `dakal-man-db` / ID: `ee00857f-0878-4a52-b9be-31018b26d2c0` / Binding: `DB` / Region: `APAC` |
| **Daily Sync Task (Windows)** | Task Scheduler name: `DakalMan-DailySync` (runs daily at `09:00` via `scripts/register-daily-task.ps1`) |
| **Latest Verified Dataset** | `10,306` towers (`10,000` OpenCelliD `MCC 432` + `306` OSM Iran) as of `2026-12-30T07:18:56Z` |

---

## 2. Architecture Overview

**Production Stack (Active):**
- **Frontend:** React 18 + TypeScript + Vite 6 + Tailwind CSS 3 + Leaflet + `leaflet.markercluster` + Lucide React.
- **Language / Direction:** Persian RTL (`lang="fa" dir="rtl"`), `Vazirmatn` font, tabular numerals.
- **PWA:** `public/manifest.webmanifest`, `public/sw.js` (`dakal-man-shell-v3`), `public/icons/icon.svg`, and `PwaInstallBanner.tsx` (supports `beforeinstallprompt` + iOS Safari hint).
- **Hosting & API:** **Cloudflare Workers + Static Assets (`./dist`) + D1 Database (`DB`)**, configured in `wrangler.jsonc` and implemented in `worker/index.js`.
- **Daily Data Pipeline:** Windows Task Scheduler executes `scripts/daily-sync-github.ps1` → runs `scripts/export-static-data.mjs` → updates `public/data/towers.json` & `public/data/meta.json` → auto-commits & pushes to GitHub (`origin/master`).
- **Legacy / Optional Alternative:** `server/` (`index.js`, `db.js`, `sync.js`, `validation.js`), `Dockerfile`, `docker-compose.yml` exist for self-hosted Node 24 + `node:sqlite` (e.g., ArvanCloud PaaS). **Not** the active deployment target right now.

### Data Merge Priority (in `src/App.tsx`)
1. `/data/towers.json` (static CDN snapshot, loads instantly on startup)
2. Live Overpass API fetches when user clicks «دریافت دکل‌های این محدوده» or jumps to a city/location
3. `/api/towers` (Cloudflare D1 community submissions — pending & verified)

All three layers are deduplicated in memory by `tower.id`.

---

## 3. Repository File Map

```
dakal-man/
├─ wrangler.jsonc                   # Cloudflare Workers + Assets + D1 binding (DB)
├─ migrations/0001_init.sql         # D1 schema: towers, tower_confirmations
├─ worker/index.js                  # Active Cloudflare Worker API + static fallback
├─ public/
│  ├─ data/towers.json              # Daily synced static snapshot (10,306 towers; tracked in Git!)
│  ├─ data/meta.json                # Sync timestamp + counts metadata (tracked in Git!)
│  ├─ icons/icon.svg                # PWA icon
│  ├─ manifest.webmanifest          # PWA manifest (fa, rtl)
│  └─ sw.js                         # Service worker (skips /api/*, cache: dakal-man-shell-v3)
├─ scripts/
│  ├─ export-static-data.mjs        # Fetches OSM (Overpass) + OpenCelliD MCC 432 -> public/data/
│  ├─ daily-sync-github.ps1         # Runs export + git add/commit/push public/data -> logs/daily-sync.log
│  └─ register-daily-task.ps1       # Registers Windows Task Scheduler job 'DakalMan-DailySync'
├─ src/
│  ├─ App.tsx                       # Root state, data merge, GPS flow, modals, filters
│  ├─ index.css                     # Tailwind, glass panels, OSM light/dark CSS filters, radar GPS dot
│  ├─ types/tower.ts                # Shared TS interfaces (TowerRecord, GeocodingResult, FilterState)
│  ├─ constants/
│  │  ├─ operators.ts               # MCI/Irancell/Rightel/Shatel/TCI/Other/Unknown colors & MNCs
│  │  ├─ cities.ts                  # Quick city list + IRAN_BOUNDS
│  │  └─ provinces.ts               # All 31 Iranian provinces with capital & zoom
│  ├─ hooks/
│  │  ├─ useTheme.ts                # Light/dark theme synced to localStorage
│  │  └─ useTowers.ts               # Live Overpass area fetching & cache state
│  ├─ services/
│  │  ├─ overpass.ts                # Client Overpass API (3 mirrors, localStorage cache, AbortController)
│  │  ├─ geocoding.ts               # Nominatim search (addressdetails=1, province/county/suburb/road) + reverse geocode + Haversine
│  │  └─ communityApi.ts            # Client for /api/towers, /submit, /:id/confirm (anonymous reporterId in localStorage)
│  ├─ utils/classifyTower.ts        # Persian/English operator & 2G/3G/4G/5G tag classifier
│  └─ components/
│     ├─ TowerMap/TowerMap.tsx      # Leaflet map, markercluster, OSM light/dark & Esri satellite, coverage circles, pick mode
│     ├─ SearchBar/SearchBar.tsx    # Hierarchical search + 31-province quick grid + direct GPS button + theme/filter toggles
│     ├─ FilterPanel/FilterPanel.tsx# Operator/tech chips, mobile-only/pending/coverage toggles, quick cities, preview list
│     ├─ TowerDetailCard/TowerDetailCard.tsx # Coords copy, distance from GPS, 10-vote progress/confirm button, Neshan/Balad/GMaps links, raw tags
│     ├─ SubmitTowerModal/SubmitTowerModal.tsx # Crowdsourced tower form + pick-on-map / GPS
│     ├─ CoverageModal/CoverageModal.tsx       # Official MCI/Irancell/Rightel coverage links + nPerf/CellMapper + estimated ring toggle
│     ├─ MapControls/MapControls.tsx           # Layer switcher, refresh, locate, zoom +/-
│     └─ PwaInstallBanner/PwaInstallBanner.tsx # beforeinstallprompt + iOS Safari install hint
├─ server/                          # Optional legacy self-hosted Node 24 + node:sqlite backend
├─ Dockerfile / docker-compose.yml  # Optional ArvanCloud / VPS deployment
├─ .env.example                     # Env var template (real secrets stay in gitignored .env!)
└─ HANDOFF.md                       # This file
```

---

## 4. Key Domain Logic & Decisions

1. **10-User Consensus Verification (`worker/index.js` & `server/db.js`)**
   - `VERIFICATION_THRESHOLD = 10`, `MATCH_RADIUS_METERS = 75` (env vars in `wrangler.jsonc`).
   - Submitting a tower checks existing community records with the same `operator_id` within `75m` (Haversine).
   - If matched → adds a vote in `tower_confirmations` (enforcing `UNIQUE(tower_id, reporter_id)` so one device/user can only vote once) and merges missing metadata.
   - At `confirmations_count >= 10`, `status` automatically promotes from `'pending'` to `'verified'`.
   - Pending pins render on the map with a dashed amber border and numeric count badge (`۱`..`۹`).
2. **Map Tiles (No API Key / No Watermark)**
   - CARTO basemaps started showing `API KEY REQUIRED` watermarks and were **removed**.
   - Active tile layers in `TowerMap.tsx`:
     - `light`: `https://tile.openstreetmap.org/{z}/{x}/{y}.png` + `.dakal-tiles-light` CSS filter
     - `osm`: standard OpenStreetMap
     - `dark`: `https://tile.openstreetmap.org/{z}/{x}/{y}.png` + `.dakal-tiles-dark` CSS invert/hue-rotate filter
     - `satellite`: Esri `World_Imagery`
3. **Iran Operator MNC Mapping (`MCC = 432`)**
   - `11` → همراه اول (`mci`, `#008B9A`)
   - `35` → ایرانسل (`irancell`, `#F5A623`)
   - `20` → رایتل (`rightel`, `#8E2462`)
   - `08` → شاتل موبایل (`shatel`, `#1D4ED8`)
   - `19` / others → سایر (`other`, `#EA580C`)
   - `tci` (مخابرات ایران, `#0F766E`), `unknown` (`#64748B`)
4. **No Operator Scraping**
   - Do **not** scrape/hotlink internal coverage tiles from `mci.ir`, `irancell.ir`, or `rightel.ir`. They are proprietary and protected/fragile. Use official external links in `CoverageModal.tsx` and open data (`OpenCelliD` + `OSM` + community) for on-map layers.

---

## 5. Secrets & Local Environment (`.env`)

A **gitignored** `.env` file lives in the project root with:
- `OPENCELLID_TOKEN` (real token — **never commit this**, repo is public!)
- `OPENCELLID_FILE=432.csv.gz`
- `OPENCELLID_MAX_IMPORT=10000`

`scripts/export-static-data.mjs` loads `.env` automatically and strips any UTF-8 BOM added by PowerShell 5.1.

---

## 6. Common Commands (Windows PowerShell 5.1)

```powershell
# Frontend dev (proxied /api -> localhost:8080 if local backend runs)
npm run dev

# Type-check + production build
npm run build

# Manual data sync (OSM + OpenCelliD MCC 432 -> public/data/)
npm run sync:static

# Apply D1 migrations (local / remote)
npm run cf:migrate:local
npm run cf:migrate:remote

# Deploy to Cloudflare Workers (remember system proxy if behind VPN!)
$env:HTTP_PROXY="http://127.0.0.1:20808"
$env:HTTPS_PROXY="http://127.0.0.1:20808"
$env:NO_PROXY="localhost,127.0.0.1"
npm run cf:deploy

# Run / inspect daily scheduled task
Start-ScheduledTask -TaskName 'DakalMan-DailySync'
Get-Content logs\daily-sync.log -Tail 40
```

---

## 7. Known Gotchas (Read Before Debugging!)

1. **System Proxy for Wrangler (`fetch failed` during asset upload):**
   - The user's VPN runs as a Windows **System Proxy** (`127.0.0.1:20808`), NOT always exported in PowerShell. If `npm run cf:deploy` fails with `Asset upload failed` / `fetch failed`, set `HTTP_PROXY` / `HTTPS_PROXY` to the system proxy (`Get-ItemProperty "HKCU:\Software\Microsoft\Windows\CurrentVersion\Internet Settings" | Select ProxyServer`).
2. **Overpass API Mirrors in Iran:**
   - `overpass-api.de` frequently fails with `fetch failed`. `scripts/export-static-data.mjs` prioritizes `maps.mail.ru` → `overpass.kumi.systems` → `overpass-api.de`, skips unreachable mirrors for the rest of the run, uses a 5s cooldown, and **preserves previously synced towers** if a city returns `504`/`429`.
3. **`.gitignore` Anchor:**
   - Keep `/data` (leading slash!), **NOT** `data`. Without the slash, Git ignores `public/data/` and breaks daily GitHub sync!
4. **PowerShell 5.1:**
   - Use `;` instead of `&&`. `Set-Content -Encoding UTF8` adds a BOM (already handled by `loadLocalEnv()`). Keep `export-static-data.mjs` console logs in English slugs (`tehran`, `mashhad`, ...) to avoid garbled UTF-8 output.
5. **Tailwind CSS v3:**
   - Arbitrary values like `h-4.5` or `backdrop-blur-xs` do NOT exist in Tailwind v3.4. Use `h-[18px]` and `backdrop-blur-sm`.
6. **PWA Cache Busting:**
   - Whenever changing frontend assets/tiles significantly, bump `CACHE_NAME` in `public/sw.js` (currently `dakal-man-shell-v3`).

---

## 8. Suggested Next Features

- **In-map Coverage Heatmap (OpenCelliD-powered):** Canvas/WebGL heatmap layer computed from the `10,306` real towers (`operatorId` + `technologies` + `rangeMeters`), filterable by operator & `2G/3G/4G/5G`.
- **Cloudflare Git Integration:** Connect `sajjadka21/dakal-man` in Cloudflare Workers dashboard so every daily push from `DakalMan-DailySync` auto-deploys without needing `npm run cf:deploy` manually.
- **CSV Import UI:** Allow users to import NetMonster / CellMapper CSV exports locally or into D1.
- **Rotate OpenCelliD Token:** The original token was pasted in chat during setup — good practice to regenerate it inside OpenCelliD and update local `.env`.
- **Custom Domain (optional later):** Connect a domain in Cloudflare Workers → Settings → Domains & Routes and set `"workers_dev": false` in `wrangler.jsonc`.
- **Increase `OPENCELLID_MAX_IMPORT` cautiously:** Keep `public/data/towers.json` well under Cloudflare's 25 MB single-asset limit (or split per operator/province or move OpenCelliD rows into D1/R2).
