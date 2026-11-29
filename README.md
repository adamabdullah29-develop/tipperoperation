# Harborline | Port Operations

A mobile-first, offline-capable PWA for tracking vessel discharge, stockpile balances and
truck deliveries at a port terminal. Built with vanilla HTML, CSS and JavaScript — no
framework, no build step, no backend.

> **Status: prototype.** Data lives in one browser's `localStorage`. Nothing syncs, nothing
> is verified server-side, and the login is a local convenience gate, not security.

---

## Contents

- [What it does](#what-it-does)
- [Screens](#screens)
- [Quick start](#quick-start)
- [Deploying](#deploying)
- [How the data works](#how-the-data-works)
- [Domain model](#domain-model)
- [Calculations](#calculations)
- [Reports and exports](#reports-and-exports)
- [Project structure](#project-structure)
- [Service worker and caching](#service-worker-and-caching)
- [Configuration](#configuration)
- [Known limitations](#known-limitations)
- [Roadmap](#roadmap)
- [License](#license)

---

## What it does

Harborline replaces the spreadsheet-plus-WhatsApp routine with a single field app:

| Capability | Detail |
|---|---|
| **Vessel tracking** | ATA, hatch count, first lift, last lift, ATD, and automatic discharge progress |
| **Discharge records** | Per-trip quantity against a vessel, assigned to a stockpile, truck, shift and timestamp |
| **Stockpile balances** | Live inbound vs. outbound per pile, with capacity percentages |
| **Delivery tracking** | Load quantity, weighbridge reading, vehicle, driver, plant and DO number |
| **Activity timeline** | Merged chronological feed of vessel, discharge and delivery events |
| **Reports** | Date-ranged exports to **PDF** or **CSV**, downloadable or shared to an email app |
| **Offline use** | Full app shell cached by a service worker; works with no signal after first load |
| **Install to home screen** | Installable PWA with per-platform install instructions built in |

All quantities are entered and stored in **kg**.

## Screens

The app has a single shell with five tabs, plus a login gate and a landing page.

| Tab | Key | Purpose |
|---|---|---|
| Overview | `home` | KPI cards, stock summary, dispatch progress, activity feed |
| Vessels | `kapal` | Vessel list, discharge records per vessel |
| Stockpiles | `stok` | Pile balances, capacity bars, inbound/outbound detail |
| Delivery | `hantar` | Delivery list with status, plant and weighbridge data |
| Reports | `laporan` | Date range → format → download or email |

Settings (trucks, drivers, plants, stockpiles, users) are reached from the Overview tab.

## Quick start

No install, no build. Serve the app folder over HTTP:

```bash
# any static server works
npx serve .
# or
python3 -m http.server 8080
```

Then open `http://localhost:8080/`.

### Mobile-only gate

The landing page deliberately blocks access on desktop — `index.html` calls `isMobileDevice()`
and, on a desktop browser, replaces the login with:

> "Harborline is made for mobile."

To work on it from a desktop, use Chrome DevTools **device toolbar** (Ctrl/Cmd+Shift+M) and
reload, or temporarily relax the check in `app.js` → `initializePwaGate()`.

### First login

On first run the app seeds demo data, but **`settings.users` starts empty** — there is no
default account to log in with. So:

1. Add an account via **Overview → Settings → Users** (email + password). The password is
   hashed with PBKDF2-SHA256, 150,000 iterations, random 16-byte salt, via Web Crypto.
2. Log in with that email and password.

Seeded demo content includes one vessel (`MV Ocean Star`, 30,000 t), two discharge records,
two deliveries, three stockpiles (`Pile A`/`B` 20,000 t, `Pile C` 15,000 t), three plants,
three trucks and two drivers.

## Deploying

The repo is configured for **Cloudflare Workers static assets** via `wrangler.jsonc`:

```jsonc
{
  "name": "harborline-ops",
  "compatibility_date": "2026-11-29",
  "assets": { "directory": "." }   // repo root is the web root
}
```

```bash
npx wrangler deploy
```

Because the asset directory is `.`, both the marketing page (`index.html`) and the app
(`tipper-operation/index.html`) are served from the same origin. `wrangler.jsonc`,
`.assetsignore` and `node_modules/` are excluded from upload via `.assetsignore`.

## How the data works

Everything persists to a single `localStorage` key:

| Key | Contents |
|---|---|
| `tipper_ops_v2` | The whole state object: `vessels`, `discharges`, `deliveries`, `settings` |
| `tipper_ops_v2_updated_at` | Monotonic timestamp bumped on every save — drives the update dot |
| `tipper_ops_v2_seen_update` | Timestamp of the last time the user viewed the changes |
| `tipper_ops_tab` (session) | Last active tab, restored on reload |
| `tipper_ops_logged_in` (session) | Login flag for the current tab session |

Saving is a full `JSON.stringify` of state — fine at this data volume, but it means no
partial updates and no history. `load()` falls back to `seed()` if the JSON is missing or
malformed, so a corrupt store self-heals at the cost of wiping user data.

`normalizeData()` runs on load and back-fills older records: it adds missing `driver` and
`directDelivery` fields, derives `firstLift` from the earliest discharge timestamp, and
translates legacy Malay labels (`Sampai` → `Arrived`, `Kilang 1` → `Plant 1`). **This is the
upgrade path — any schema change must be handled here or existing installs break.**

## Domain model

```js
// kg throughout. Times are ISO-ish local strings: "YYYY-MM-DDTHH:mm"
{
  vessels: [{
    id, name,          // e.g. "MV Ocean Star"
    qty,               // total cargo, kg
    ata, hatch,        // arrival datetime, hatch count
    firstLift, lastLift, atd   // discharge timeline; atd set = complete
  }],

  discharges: [{
    id, vesselId, pile,
    dt,                // datetime of the lift
    qty,               // billed quantity
    portQty, stockQty, // optional port vs. stockpile measurement (variance tracking)
    truck, shift,
    directDelivery,    // if set, bypasses the stockpile
    driver, ts
  }],

  deliveries: [{
    id, date, pile, plate, driver, kilang,
    qty,               // load quantity
    doNo,              // delivery order number
    status,            // 'Arrived' | 'In transit'
    ts
  }],

  settings: { trucks: [], drivers: [], stockpiles: [{ n, cap }], plants: [], users: [] }
}
```

Shifts are derived from the hour of `dt`, not stored by the user:

| Shift | Window |
|---|---|
| Day | 07:00 – 15:00 |
| Night | 15:00 – 23:00 |
| Early Morning | 23:00 – 07:00 |

## Calculations

```
vesselDone(id)  = Σ discharges[qty] where vesselId = id
vStatus(v)      = 'Complete'          if v.atd
                = 'Ready to complete' if vesselDone >= v.qty
                = 'Discharging'       otherwise

pileIn(p)       = Σ discharges[portQty ?? qty] where pile = p and NOT directDelivery
pileOut(p)      = Σ deliveries[qty]           where pile = p
pileStock(p)    = pileIn(p) - pileOut(p)
totalStock()    = Σ pileStock(p)

dischargeVariance(rec) = (stockQty ?? qty) - (portQty ?? qty)
```

Two invariants are enforced on input: a discharge cannot push a pile negative
(`goesNegative()`), and dispatch progress caps at 99% until stock actually reaches zero
(`dispatchedProgress()`), so "100% dispatched" only ever means genuinely empty.

## Reports and exports

Reports are generated entirely client-side — no server renders anything.

- **PDF** — hand-written PDF 1.4 document assembled as a string in `exportPdfBlob()`: Helvetica
  text objects, manual word wrapping, pagination and a header per page. No library.
- **CSV** — RFC 4180 quoting with a UTF-8 BOM so Excel opens accented characters correctly.
- **Delivery of the file** — Web Share API Level 2 (`navigator.share` with `files`) when
  available, so "Email with attachment" hands the file to the user's mail app. Falls back to
  an `<a download>` click, then to a toast if both fail.

Exportable datasets: **Activity**, **Discharges**, **Deliveries** — each filtered by a date range.

## Project structure

```
.
├── index.html                  # Company / marketing landing page
├── company.css                 # Styles for the marketing page
├── Founder.jpeg
├── poreia-logo.{png,webp}
├── wrangler.jsonc              # Cloudflare Workers static-assets config
├── .assetsignore               # Files excluded from the deployed bundle
└── tipper-operation/           # ← the actual application
    ├── index.html              # Landing + login + app shell (single page)
    ├── app.js                  # All logic, ~1,600 lines, one IIFE
    ├── style.css               # All app styles
    ├── manifest.json           # PWA manifest (standalone, portrait-agnostic)
    ├── service-worker.js       # App-shell cache, network-first navigation
    ├── harborline-icon.svg
    ├── icons/                  # 180 / 192 / 512 px PNG icons
    ├── Port & Cargo Ship Image.jpeg
    ├── Port Inventory Image.jpeg
    └── Stockpile Containers Image.jpeg
```

`app.js` is organised into labelled sections, in order: Configuration → Util → Data →
Kiraan (*calculations*) → UI Helpers → Forms → Views → Render → CSV → Events. Navigation
is hash-free; tabs swap `innerHTML` into a single `<main id="view">`.

## Service worker and caching

`service-worker.js` pre-caches the full app shell at install (cache name has a version
suffix, currently `harborline-shell-v30`).

- **Navigation requests** — network-first, falling back to cached `index.html` when offline.
- **Everything else same-origin** — cache-first with a background refetch (stale-while-revalidate).
- **Cross-origin and non-GET** — not intercepted.

**When you change CSS, JS or the shell, bump `CACHE_NAME`** — otherwise installed clients keep
serving the old files. The `activate` handler deletes every cache with the same prefix but a
different version.

## Configuration

Defaults that are hardcoded at the top of `app.js` and copied into `settings` on first run.
After seeding, users edit them in the Settings screen (they are no longer read from the
constants):

```js
const PILES = [
  { n: 'Pile A', cap: 20000 },
  { n: 'Pile B', cap: 20000 },
  { n: 'Pile C', cap: 15000 }
];
const DEFAULT_PLANTS  = ['Plant 1', 'Plant 2', 'Plant 3'];
const DEFAULT_TRUCKS  = ['WXY 1234', 'VAB 5678', 'BCD 9012'];
const DEFAULT_DRIVERS = ['Ahmad', 'Razak'];
const SHIFTS = [
  { n: 'Day',           from: 7,  to: 15 },
  { n: 'Night',         from: 15, to: 23 },
  { n: 'Early Morning', from: 23, to: 7  }
];
```

### Adding a stockpile

Add it in Settings rather than editing `PILES` — `PILES` only seeds a fresh install. Note
that `normalizeData()` coerces legacy string entries into `{ n, cap }` objects, so any
migration you write should preserve that shape.

## Known limitations

| Limitation | Impact |
|---|---|
| **Single device, single browser** | No sync. Clearing site data destroys all records. Two phones cannot share data. |
| **No real authentication** | Accounts are local and hashed, but the login is client-side only. Anyone with the device and devtools has the data. |
| **No backups** | No export-all, no import. CSV exports are report-shaped, not a restore format. |
| **`localStorage` size cap** | ~5 MB per origin. Ample for text records, but images cannot be stored. |
| **Desktop blocked by design** | The mobile gate prevents desktop use, including for testing. |
| **Monolithic `app.js`** | ~1,600 lines in one IIFE, views built by string concatenation — hard to test, easy to regress. |
| **Cache versioning is manual** | Forgetting to bump `CACHE_NAME` ships stale files to installed clients. |

## Roadmap

The gaps that matter most, roughly in order:

1. **Real persistence** — move to a backend (Cloudflare D1 + Workers fits the current deploy
   target) with authenticated, multi-device sync.
2. **Full backup/restore** — JSON snapshot export and import, independent of the report exporter.
3. **Test harness** — the calculation layer (`pileIn`, `pileOut`, `pileStock`, `vStatus`,
   `dispatchedProgress`) is pure and easy to unit test; extract it into its own module.
4. **Split `app.js`** — separate data store, calculations, views and event wiring into ES modules.
5. **Automatic cache versioning** — derive `CACHE_NAME` from a build hash instead of a manual bump.

## License

No license file is present. All rights reserved by the repository owner until one is added.
