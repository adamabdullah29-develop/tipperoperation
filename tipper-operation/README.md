# Harborline page structure

Each screen has its own HTML entry point and page-specific JavaScript and CSS:

| Screen | HTML | JavaScript | CSS |
|---|---|---|---|
| Overview | `index.html` | `pages/overview.js` | `pages/overview.css` |
| Vessels | `vessels.html` | `pages/vessels.js` | `pages/vessels.css` |
| Stockpiles | `stockpiles.html` | `pages/stockpiles.js` | `pages/stockpiles.css` |
| Delivery | `delivery.html` | `pages/delivery.js` | `pages/delivery.css` |
| Reports | `reports.html` | `pages/reports.js` | `pages/reports.css` |
| Settings | `settings.html` | `pages/settings.js` | `pages/settings.css` |

`shell.html` contains the shared PWA landing, login, navigation, and overlays. `bootstrap.js` loads that shell and then the shared controller (`app-core.js` and `app.js`) with only the requested page controller. `style.css` contains shared styles; `styles/operations.css` and `styles/responsive.css` provide shared operation and responsive rules.

Operational data remains in the same browser `localStorage`; no data migration is needed. The local demo login marker and selected page are also kept there so app navigation does not depend on `sessionStorage` surviving a standalone-app document navigation. Log out to clear the local demo login marker; this is not server authentication. The service worker precaches all page entry points and their assets for Home Screen/offline use.
