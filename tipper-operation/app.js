(function () {
  'use strict';

  /* ========= CONFIGURATION ========= */
  const KEY = 'tipper_ops_v2';
  const UPDATE_KEY = KEY + '_updated_at';
  const SEEN_UPDATE_KEY = KEY + '_seen_update';
  const PILES = [
    { n: 'Pile A', cap: 20000 },
    { n: 'Pile B', cap: 20000 },
    { n: 'Pile C', cap: 15000 }
  ];
  const DEFAULT_PLANTS = ['Plant 1', 'Plant 2', 'Plant 3'];
  const DEFAULT_TRUCKS = ['WXY 1234', 'VAB 5678', 'BCD 9012'];
  const DEFAULT_DRIVERS = ['Ahmad', 'Razak'];
  const SHIFTS = [
    { n: 'Day', from: 7, to: 15 },
    { n: 'Night', from: 15, to: 23 },
    { n: 'Early Morning', from: 23, to: 7 }
  ];

  /* ========= UTIL ========= */
  const $ = (s) => document.querySelector(s);
  const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  const isMobileDevice = () => /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  let deferredInstallPrompt = null;
  let connectionCheckInProgress = false;
  let pwaGateInitialized = false;
  let waitingServiceWorker = null;
  let updateReloadPending = false;
  function showUpdateAvailable(worker) {
    waitingServiceWorker = worker;
    const button = $('#notificationIcon');
    button.classList.add('has-update');
    button.disabled = false;
    button.setAttribute('aria-label', 'New update available. Refresh now.');
    button.title = 'New update available';
  }
  function watchServiceWorkerUpdates(registration) {
    const checkForUpdate = () => {
      if (document.visibilityState !== 'visible') return;
      registration.update().catch((error) => {
        console.warn('Harborline update check failed:', error);
      });
    };
    if (registration.waiting && navigator.serviceWorker.controller) showUpdateAvailable(registration.waiting);
    registration.addEventListener('updatefound', () => {
      const installing = registration.installing;
      if (!installing) return;
      installing.addEventListener('statechange', () => {
        if (installing.state === 'installed' && navigator.serviceWorker.controller) {
          showUpdateAvailable(registration.waiting || installing);
        }
      });
    });
    window.addEventListener('focus', checkForUpdate);
    document.addEventListener('visibilitychange', checkForUpdate);
    window.setInterval(checkForUpdate, 60 * 60 * 1000);
    checkForUpdate();
  }
  function showInstallInstructions() {
    const guideTitle = $('#installGuideTitle'), steps = $('#installSteps');
    const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (isIOS) {
      guideTitle.textContent = 'Install on iPhone or iPad';
      steps.innerHTML = '<li>Open this page in Safari.</li><li>Tap the Share button.</li><li>Choose <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.</li><li>Open Harborline from its new Home Screen icon.</li>';
    } else {
      guideTitle.textContent = isMobileDevice() ? 'Install on Android' : 'Install on your phone or tablet';
      steps.innerHTML = '<li>Open this page in Chrome on your phone or tablet.</li><li>Tap <strong>Install app</strong> or <strong>Add to Home Screen</strong> in the browser menu.</li><li>Confirm the installation.</li><li>Open Harborline from its new Home Screen icon to go straight to login.</li>';
    }
  }
  function initializePwaGate() {
    const landing = $('#pwaLanding');
    const login = $('#login');
    const app = $('#app');
    const installButton = $('#installNow');
    const challengeToggle = $('#challengeToggle');
    const challenges = Array.from(document.querySelectorAll('.problem-solution'));
    const feedback = $('#installFeedback');
    showInstallInstructions();

    challengeToggle.addEventListener('click', () => {
      const expanded = challengeToggle.getAttribute('aria-expanded') === 'true';
      challengeToggle.setAttribute('aria-expanded', String(!expanded));
      challenges.slice(3).forEach((challenge) => {
        challenge.hidden = expanded;
      });
      challengeToggle.innerHTML = expanded
        ? 'Show all 10 common challenges <span aria-hidden="true">↓</span>'
        : 'Show fewer challenges <span aria-hidden="true">↑</span>';
    });

    if (!isMobileDevice()) {
      login.hidden = true;
      app.hidden = true;
      landing.hidden = false;
      $('#landingTitle').textContent = 'Harborline is made for mobile.';
      $('#landingFootnote').textContent = 'Harborline is designed for mobile devices and opens in its installed app mode.';
    } else if (isStandalone()) {
      landing.hidden = true;
      if (loggedIn()) showApp();
      else login.hidden = false;
    } else {
      login.hidden = true;
      app.hidden = true;
      landing.hidden = false;
    }

    installButton.addEventListener('click', async () => {
      if (!isMobileDevice()) {
        feedback.textContent = 'Open this page on a mobile phone or tablet to install Harborline.';
        return;
      }
      if (isStandalone()) {
        feedback.textContent = 'Harborline is already open in app mode. Reload the app to go to login.';
        return;
      }
      if (deferredInstallPrompt) {
        try {
          await deferredInstallPrompt.prompt();
          const choice = await deferredInstallPrompt.userChoice;
          deferredInstallPrompt = null;
          if (choice.outcome === 'accepted') {
            feedback.textContent = 'Harborline is installing. When it finishes, open it from your Home Screen to go straight to login.';
            return;
          }
          feedback.textContent = 'Installation was not completed. Follow the steps here to add Harborline to your Home Screen.';
        } catch (error) {
          console.error('Harborline install prompt failed:', error);
          feedback.textContent = 'The install prompt could not be opened. Follow the installation steps here instead.';
        }
        return;
      }
      feedback.textContent = 'Follow the steps here to add Harborline to your Home Screen. When installation is complete, open it from its icon to go straight to login.';
    });

    if ('serviceWorker' in navigator && window.isSecureContext) {
      navigator.serviceWorker.register('./service-worker.js')
        .then(watchServiceWorkerUpdates)
        .catch((error) => {
          console.error('Harborline service worker registration failed:', error);
          feedback.textContent = 'Could not set up installation support. Please check the secure HTTPS deployment.';
        });
    } else if (location.protocol === 'file:') {
      feedback.textContent = 'PWA installation is not available from a file preview. Deploy Harborline to Cloudflare over HTTPS.';
    } else {
      feedback.textContent = 'PWA installation requires a secure HTTPS connection.';
    }
  }
  function initializeOnlineGate() {
    const gate = $('#connectionGate');
    const appSurfaces = [$('#pwaLanding'), $('#login'), $('#app')];
    const setConnectionGate = (visible) => {
      gate.hidden = !visible;
      appSurfaces.forEach((surface) => { surface.inert = visible; });
    };
    const checkConnection = async () => {
      if (connectionCheckInProgress || document.visibilityState === 'hidden') return;
      connectionCheckInProgress = true;
      let timeout;
      try {
        if (!navigator.onLine) throw new Error('Browser reports no network connection.');
        const localDevelopmentHost = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
        if (location.protocol !== 'https:' && !localDevelopmentHost) {
          throw new Error('Harborline must be hosted over HTTPS.');
        }
        const controller = new AbortController();
        timeout = window.setTimeout(() => controller.abort(), 8000);
        const response = await fetch('./service-worker.js?online-check=' + Date.now(), {
          cache: 'no-store',
          credentials: 'same-origin',
          signal: controller.signal
        });
        if (!response.ok || new URL(response.url).origin !== location.origin) {
          throw new Error('Harborline could not reach its server.');
        }
        setConnectionGate(false);
        if (!pwaGateInitialized) {
          pwaGateInitialized = true;
          initializePwaGate();
        }
      } catch {
        setConnectionGate(true);
      } finally {
        window.clearTimeout(timeout);
        connectionCheckInProgress = false;
      }
    };
    $('#retryConnection').addEventListener('click', checkConnection);
    window.addEventListener('online', checkConnection);
    window.addEventListener('offline', () => { setConnectionGate(true); });
    window.addEventListener('focus', checkConnection);
    document.addEventListener('visibilitychange', checkConnection);
    window.setInterval(checkConnection, 20000);
    checkConnection();
  }
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const pad = (n) => String(n).padStart(2, '0');
  const dayStr = (offset) => new Date(Date.now() + (offset || 0) * 864e5 - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const today = () => dayStr(0);
  const num = (x) => { const n = parseFloat(String(x == null ? '' : x).replace(/,/g, '')); return isNaN(n) ? 0 : n; };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fKg = (kg) => (kg || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });
  const fM = (kg) => ((kg || 0) / 1000).toLocaleString('en-US', { maximumFractionDigits: 0 });
  const fVarianceMT = (kg) => ((kg || 0) / 1000).toLocaleString('en-US', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
  const km = (kg) => fKg(kg) + ' kg / ' + fM(kg) + ' MT';
  const fdate = (d) => { const p = String(d).split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : d; };
  function dueDateStatus(value) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || '');
    if (!match) return 'unset';
    const year = Number(match[1]), month = Number(match[2]) - 1, day = Number(match[3]);
    const due = new Date(year, month, day);
    if (due.getFullYear() !== year || due.getMonth() !== month || due.getDate() !== day) return 'unset';
    const now = new Date();
    const currentDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (due <= currentDay) return 'overdue';
    const daysInNextMonth = new Date(now.getFullYear(), now.getMonth() + 2, 0).getDate();
    const oneMonthFromNow = new Date(now.getFullYear(), now.getMonth() + 1, Math.min(now.getDate(), daysInNextMonth));
    return due < oneMonthFromNow ? 'soon' : 'valid';
  }
  const dueDateMarkup = (label, value) => {
    const status = dueDateStatus(value);
    return '<span class="settings-due-item">' + label + ' <b class="settings-due settings-due-' + status + '">' +
      (value ? esc(fdate(value)) : 'Not set') + '</b></span>';
  };
  function complianceCardMarkup() {
    const compliance = [
      { key: 'puspakom', label: 'Puspakom', near: 0, due: 0 },
      { key: 'insurance', label: 'Insurance', near: 0, due: 0 },
      { key: 'permit', label: 'Permit', near: 0, due: 0 },
      { key: 'roadtax', label: 'Roadtax', near: 0, due: 0 },
      { key: 'gdl', label: 'GDL', near: 0, due: 0 },
      { key: 'license', label: 'License', near: 0, due: 0 }
    ];
    trucks().forEach((truck) => {
      const details = S.settings.vehicleDetails[truck] || {};
      const records = [details];
      if (details.trailer && details.trailer.enabled) records.push(details.trailer);
      records.forEach((record) => compliance.forEach((item) => {
        const due = record[item.key] && record[item.key].due;
        const status = dueDateStatus(due);
        if (status === 'soon') item.near++;
        else if (status === 'overdue') item.due++;
      }));
    });
    drivers().forEach((driver) => {
      const details = S.settings.driverDetails[driver] || {};
      compliance.filter((item) => item.key === 'gdl' || item.key === 'license').forEach((item) => {
        const due = details[item.key] && details[item.key].due;
        const status = dueDateStatus(due);
        if (status === 'soon') item.near++;
        else if (status === 'overdue') item.due++;
      });
    });
    return '<section class="settings-data-section settings-compliance-card"><h2>Fleet &amp; Driver Compliance</h2>' +
      '<p class="settings-compliance-note">Near: due within one month · Due: due today or overdue</p><div class="settings-compliance-grid">' +
      compliance.map((item) => '<div class="settings-compliance-item"><strong>' + item.label + '</strong><span><b class="settings-compliance-count' + (item.near ? ' is-alert' : '') + '">' + item.near +
        '</b> Near <i>/</i> <b class="settings-compliance-count' + (item.due ? ' is-alert' : '') + '">' + item.due + '</b> Due</span></div>').join('') + '</div></section>';
  }
  function fdt(s) {
    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(s || '');
    return m ? m[3] + '/' + m[2] + '/' + m[1] + ' · ' + m[4] + ':' + m[5] : '-';
  }
  function addOpsDisruption(vesselId) {
    const vessel = S.vessels.find((v) => v.id === vesselId);
    if (!vessel) return;
    sheet('Ops disruptions', [
      { k: 'vessel', label: 'Vessel', type: 'static', value: vessel.id, text: vessel.name },
      { k: 'start', label: 'Start date & time', type: 'dt' },
      { k: 'end', label: 'End date & time', type: 'dt' },
      { k: 'duration', label: 'Total stoppage duration', type: 'duration', from: 'start', to: 'end' },
      { k: 'note', label: 'Note', type: 'textarea', ph: 'Describe the operational disruption' }
    ], (data) => {
      const start = dtFrom(data, 'start'), end = dtFrom(data, 'end');
      if (!start) return 'Select when the stoppage started.';
      if (!end) return 'Select when the stoppage ended.';
      const durationMinutes = Math.round((new Date(end).getTime() - new Date(start).getTime()) / 60000);
      if (!Number.isFinite(durationMinutes) || durationMinutes <= 0) return 'The end date and time must be after the start.';
      if (!data.note) return 'Enter a note for the disruption.';
      if (!Array.isArray(vessel.disruptions)) vessel.disruptions = [];
      vessel.disruptions.unshift({ id: uid(), dt: start, end: end, durationMinutes: durationMinutes, note: data.note });
      toast('Ops disruption recorded');
    });
  }
  function dtFrom(d, k) { return d[k + '_d'] && d[k + '_h'] && d[k + '_m'] ? d[k + '_d'] + 'T' + d[k + '_h'] + ':' + d[k + '_m'] : ''; }
  function shiftOf(s) {
    const h = parseInt(String(s).slice(11, 13), 10);
    if (isNaN(h)) return '-';
    const f = SHIFTS.find((x) => x.from < x.to ? (h >= x.from && h < x.to) : (h >= x.from || h < x.to));
    return f ? f.n : '-';
  }
  const ph = (label, arr) => [{ v: '', t: label }].concat(arr);
  const monthStart = (date) => {
    const d = new Date(date + 'T00:00:00');
    d.setMonth(d.getMonth() - 1);
    return dayStrFor(d);
  };
  const dayStrFor = (date) => {
    const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 10);
  };
  async function passwordHash(password) {
    if (!window.crypto || !window.crypto.subtle || !window.crypto.getRandomValues) throw new Error('Secure password hashing is unavailable in this browser.');
    const salt = window.crypto.getRandomValues(new Uint8Array(16));
    const key = await window.crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await window.crypto.subtle.deriveBits({ name: 'PBKDF2', salt: salt, iterations: 150000, hash: 'SHA-256' }, key, 256);
    return {
      salt: Array.from(salt).map((byte) => byte.toString(16).padStart(2, '0')).join(''),
      passwordHash: Array.from(new Uint8Array(bits)).map((byte) => byte.toString(16).padStart(2, '0')).join('')
    };
  }
  async function verifyPassword(password, account) {
    if (!account.salt || !window.crypto || !window.crypto.subtle) return false;
    const salt = new Uint8Array(account.salt.match(/.{2}/g).map((byte) => parseInt(byte, 16)));
    const key = await window.crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await window.crypto.subtle.deriveBits({ name: 'PBKDF2', salt: salt, iterations: 150000, hash: 'SHA-256' }, key, 256);
    const hash = Array.from(new Uint8Array(bits)).map((byte) => byte.toString(16).padStart(2, '0')).join('');
    return hash === account.passwordHash;
  }

  /* ========= DATA (all quantities are stored in kg) ========= */
  let S;
  function seed() {
    const y = dayStr(-1), t = today(), v1 = uid();
    const d1 = y + 'T11:00', d2 = y + 'T23:30';
    return {
      vessels: [{ id: v1, name: 'MV Ocean Star', qty: 30000000, ata: y + 'T08:00', hatch: 5, firstLift: y + 'T10:30', lastLift: '', atd: '' }],
      discharges: [
        { id: uid(), vesselId: v1, pile: 'Pile A', dt: d1, qty: 6000000, truck: 'WXY 1234', shift: shiftOf(d1), ts: Date.now() - 9e7 },
        { id: uid(), vesselId: v1, pile: 'Pile B', dt: d2, qty: 4500000, truck: 'VAB 5678', shift: shiftOf(d2), ts: Date.now() - 4e7 }
      ],
      deliveries: [
        { id: uid(), date: t, pile: 'Pile A', plate: 'WXY 1234', driver: 'Ahmad', kilang: 'Plant 1', qty: 32000, doNo: 'DO-0001', ts: Date.now() - 2e7 },
        { id: uid(), date: t, pile: 'Pile B', plate: 'VAB 5678', driver: 'Razak', kilang: 'Plant 2', qty: 30000, doNo: 'DO-0002', ts: Date.now() - 1e7 }
      ],
      settings: {
        trucks: DEFAULT_TRUCKS.slice(),
        drivers: DEFAULT_DRIVERS.slice(),
        stockpiles: PILES.map((pile) => ({ n: pile.n, cap: pile.cap })),
        plants: DEFAULT_PLANTS.slice(),
        vehicleDetails: {},
        driverDetails: {}
      }
    };
  }
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) { const d = JSON.parse(raw); if (d && d.vessels && d.discharges && d.deliveries) return d; }
    } catch (e) { /* Keep the app available when stored data is malformed. */ }
    return seed();
  }
  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(S));
      try {
        const previousUpdate = Number(localStorage.getItem(UPDATE_KEY)) || 0;
        localStorage.setItem(UPDATE_KEY, String(Math.max(Date.now(), previousUpdate + 1)));
      } catch (error) {
        toast('Data saved, but the update indicator could not be refreshed.');
      }
      return true;
    }
    catch (e) { toast('Could not save data. Check browser storage.'); return false; }
  }
  function normalizeData() {
    if (!S.settings || typeof S.settings !== 'object') S.settings = {};
    S.settings.trucks = Array.isArray(S.settings.trucks) ? S.settings.trucks : DEFAULT_TRUCKS.slice();
    S.settings.drivers = Array.isArray(S.settings.drivers) ? S.settings.drivers : DEFAULT_DRIVERS.slice();
    S.settings.stockpiles = Array.isArray(S.settings.stockpiles) ? S.settings.stockpiles : PILES.map((pile) => ({ n: pile.n, cap: pile.cap }));
    S.settings.plants = Array.isArray(S.settings.plants) ? S.settings.plants : DEFAULT_PLANTS.slice();
    S.settings.users = Array.isArray(S.settings.users) ? S.settings.users : [];
    S.settings.vehicleDetails = S.settings.vehicleDetails && typeof S.settings.vehicleDetails === 'object' ? S.settings.vehicleDetails : {};
    S.settings.driverDetails = S.settings.driverDetails && typeof S.settings.driverDetails === 'object' ? S.settings.driverDetails : {};
    S.settings.stockpiles = S.settings.stockpiles.map((pile) => typeof pile === 'string' ? { n: pile, cap: 20000 } : pile);
    S.discharges.forEach((d) => {
      if (d.directDelivery == null) d.directDelivery = '';
      if (d.driver == null) d.driver = '';
    });
    S.vessels.forEach((v) => {
      if (!v.firstLift) {
        const firstRecord = S.discharges.filter((d) => d.vesselId === v.id && d.dt).sort((a, b) => a.dt.localeCompare(b.dt))[0];
        if (firstRecord) v.firstLift = firstRecord.dt;
      }
    });
    S.deliveries.forEach((d) => {
      if (d.kilang === 'Kilang 1') d.kilang = 'Plant 1';
      if (d.kilang === 'Kilang 2') d.kilang = 'Plant 2';
      if (d.kilang === 'Kilang 3') d.kilang = 'Plant 3';
    });
    S.discharges.forEach((d) => {
      if (d.directDelivery === 'Kilang 1') d.directDelivery = 'Plant 1';
      if (d.directDelivery === 'Kilang 2') d.directDelivery = 'Plant 2';
      if (d.directDelivery === 'Kilang 3') d.directDelivery = 'Plant 3';
    });
  }
  const trucks = () => S.settings.trucks;
  const drivers = () => S.settings.drivers;
  const stockpiles = () => S.settings.stockpiles;
  const plants = () => S.settings.plants;
  const dischargeQty = (record) => record.stockQty == null ? record.qty : record.stockQty;
  const dischargeVariance = (record) => (record.stockQty == null ? record.qty : record.stockQty) - (record.portQty == null ? record.qty : record.portQty);

  /* ========= KIRAAN ========= */
  const vesselDone = (id) => S.discharges.filter((d) => d.vesselId === id).reduce((a, d) => a + d.qty, 0);
  function vStatus(v) {
    if (v.atd) return 'Complete';
    return vesselDone(v.id) >= v.qty ? 'Ready to complete' : 'Discharging';
  }
  const pileIn = (p) => S.discharges.filter((d) => d.pile === p && !d.directDelivery).reduce((a, d) => a + (d.portQty == null ? d.qty : d.portQty), 0);
  const pileOut = (p) => S.deliveries.filter((d) => d.pile === p).reduce((a, d) => a + d.qty, 0);
  const pileStock = (p) => pileIn(p) - pileOut(p);
  const totalStock = () => stockpiles().reduce((a, p) => a + pileStock(p.n), 0);
  const sumQty = (arr) => arr.reduce((a, d) => a + d.qty, 0);
  function dispatchedProgress() {
    const quantity = sumQty(S.deliveries);
    const stock = totalStock();
    return {
      quantity,
      percent: Math.round(pct(stock, quantity + stock) * 10) / 10
    };
  }
  function goesNegative(removed) {
    return stockpiles().some((p) => pileStock(p.n) - removed.filter((d) => d.pile === p.n && !d.directDelivery).reduce((a, d) => a + dischargeQty(d), 0) < 0);
  }

  /* ========= UI HELPERS ========= */
  const VALID_TABS = new Set(['home', 'kapal', 'stok', 'hantar', 'laporan']);
  const savedTab = sessionStorage.getItem('tipper_ops_tab');
  let tab = VALID_TABS.has(savedTab) ? savedTab : 'home';
  const TITLES = { home: 'Overview', kapal: 'Vessels', stok: 'Stockpiles', hantar: 'Delivery', laporan: 'Reports' };
  const hiddenVesselDetails = new Set();
  let activityHidden = false;
  let dischargeRecordsHidden = false;
  let overviewMetric = 'stock';
  let settingsPage = null;
  let updateStorageWarningShown = false;
  const hasUnreadUpdate = () => {
    try { return (Number(localStorage.getItem(UPDATE_KEY)) || 0) > (Number(localStorage.getItem(SEEN_UPDATE_KEY)) || 0); }
    catch (error) {
      if (!updateStorageWarningShown) {
        updateStorageWarningShown = true;
        toast('Could not check for new updates. Check browser storage.');
      }
      return false;
    }
  };
  function markUpdatesSeen() {
    try {
      localStorage.setItem(SEEN_UPDATE_KEY, localStorage.getItem(UPDATE_KEY) || '0');
    } catch (error) {
      toast('Could not clear the update indicator. Check browser storage.');
    }
  }
  const loggedIn = () => sessionStorage.getItem('tipper_ops_logged_in') === 'true';
  function showApp() {
    $('#login').hidden = true;
    $('#app').hidden = false;
    render();
  }

  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), 2400);
  }
  function empty(title, text) { return '<div class="empty"><strong>' + title + '</strong>' + text + '</div>'; }
  function pct(a, b) { return b > 0 ? Math.max(0, Math.min(100, (a / b) * 100)) : 0; }
  function readForm(form) { const d = {}; new FormData(form).forEach((v, k) => { d[k] = String(v).trim(); }); return d; }
  function durationText(start, end) {
    const minutes = Math.floor((new Date(end).getTime() - new Date(start).getTime()) / 60000);
    if (!Number.isFinite(minutes) || minutes <= 0) return '';
    const days = Math.floor(minutes / 1440), hours = Math.floor((minutes % 1440) / 60), remainingMinutes = minutes % 60;
    return days + 'd ' + hours + 'h ' + remainingMinutes + 'm · ' + Math.floor(minutes / 60) + 'h ' + remainingMinutes + 'm total';
  }

  function dateTimeHTML(key, value, minDate) {
    let hours = '<option value="">Hour</option>', minutes = '<option value="">Minute</option>';
    for (let i = 0; i < 24; i++) hours += '<option value="' + pad(i) + '"' + (value && value.slice(11, 13) === pad(i) ? ' selected' : '') + '>' + pad(i) + '</option>';
    for (let i = 0; i < 60; i++) minutes += '<option value="' + pad(i) + '"' + (value && value.slice(14, 16) === pad(i) ? ' selected' : '') + '>' + pad(i) + '</option>';
    return '<div class="dt"><input type="date" name="' + key + '_d" aria-label="Date" value="' + (value ? value.slice(0, 10) : '') + '"' +
      (minDate ? ' min="' + esc(minDate) + '"' : '') + '>' +
      '<select name="' + key + '_h" aria-label="Hour">' + hours + '</select><span>:</span>' +
      '<select name="' + key + '_m" aria-label="Minute">' + minutes + '</select></div>' +
      '<div class="prev" data-dt="' + key + '"></div>';
  }

  function fieldHTML(f) {
    const v = f.value == null ? '' : f.value;
    let ctl = '';
    if (f.type === 'static') {
      ctl = '<div class="static">' + esc(f.text) + '</div><input type="hidden" name="' + f.k + '" value="' + esc(v) + '">';
    } else if (f.type === 'shift') {
      ctl = '<div class="static" data-shift="' + f.k + '"></div>';
    } else if (f.type === 'firstLift') {
      const body = f.value ? '<div class="first-lift-value">' + esc(fdt(f.value)) + '</div>' : dateTimeHTML(f.k, '', f.minDate);
      return '<div class="f first-lift-field' + (f.value ? ' has-record' : '') + '" data-first-lift-field><label>' + esc(f.label) + '</label><div data-first-lift-body>' + body + '</div></div>';
    } else if (f.type === 'destination') {
      ctl = '<div class="destination-picker" data-destination-picker>' +
        '<div class="destination-toggle" role="group" aria-label="Destination type">' +
        '<button type="button" class="destination-choice" data-destination-kind="stockpile" aria-pressed="false">Stockpile</button>' +
        '<button type="button" class="destination-choice" data-destination-kind="direct" aria-pressed="false">Direct delivery</button></div>' +
        '<input type="hidden" name="destinationType" value="">' +
        '<div class="destination-select-wrap" hidden><label class="sr-only" for="destinationSelect">Destination</label>' +
        '<select id="destinationSelect" name="destination" disabled><option value="">Choose a destination</option></select></div></div>';
    } else if (f.type === 'variance') {
      ctl = '<div class="variance-preview" data-variance></div>';
    } else if (f.type === 'duration') {
      ctl = '<div class="duration-preview" data-duration="' + esc(f.k) + '" aria-live="polite">Choose a start and end time to calculate the stoppage length. Durations include full 24-hour days.</div>';
    } else if (f.type === 'dt') {
      ctl = dateTimeHTML(f.k, f.value || '', f.minDate);
      if (f.hideWhenFirstLiftMissing) {
        return '<div class="f" data-discharge-datetime' + (f.hidden ? ' hidden' : '') + '><label>' + esc(f.label) + '</label>' + ctl + '</div>';
      }
    } else if (f.type === 'kg') {
      ctl = '<input class="kg-input" name="' + f.k + '" type="text" inputmode="decimal" placeholder="kg" autocomplete="off"><div class="prev" data-kg="' + f.k + '">Enter quantity in kg</div>';
    } else if (f.type === 'textarea') {
      ctl = '<textarea name="' + f.k + '" rows="4" placeholder="' + esc(f.ph || '') + '"></textarea>';
    } else if (f.options) {
      ctl = '<select name="' + f.k + '">' + f.options.map((o) => {
        const val = typeof o === 'object' ? o.v : o, txt = typeof o === 'object' ? o.t : o;
        return '<option value="' + esc(val) + '"' + (String(val) === String(v) ? ' selected' : '') + '>' + esc(txt) + '</option>';
      }).join('') + '</select>';
    } else {
      ctl = '<input name="' + f.k + '" type="' + (f.type || 'text') + '" value="' + esc(v) + '"' +
        (f.type === 'number' ? ' inputmode="decimal" step="any" min="0"' : '') +
        (f.ph ? ' placeholder="' + esc(f.ph) + '"' : '') + ' autocomplete="off">';
    }
    const labelAttrs = f.k === 'stockQty' ? ' data-stock-qty-label' : '';
    return '<div class="f"><label' + labelAttrs + '>' + esc(f.label) + '</label>' + ctl + '</div>';
  }
  function formatKgInput(input) {
    const before = input.value.slice(0, input.selectionStart || 0);
    const cleanBefore = before.replace(/,/g, '');
    const clean = input.value.replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1');
    const parts = clean.split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    const formatted = parts.join('.');
    const rawCaret = cleanBefore.length;
    let caret = 0, seen = 0;
    while (caret < formatted.length && seen < rawCaret) {
      if (formatted[caret] !== ',') seen++;
      caret++;
    }
    input.value = formatted;
    input.setSelectionRange(caret, caret);
  }
  function refresh(form, fields) {
    const data = readForm(form);
    fields.forEach((f) => {
      if (f.type === 'dt' || f.type === 'firstLift') {
        const v = dtFrom(data, f.k);
        const preview = form.querySelector('[data-dt="' + f.k + '"]');
        if (preview) preview.textContent = v ? fdt(v) : '';
      } else if (f.type === 'kg') {
        const q = num(data[f.k]);
        form.querySelector('[data-kg="' + f.k + '"]').textContent = q > 0 ? fKg(q) + ' kg / ' + fM(q) + ' MT' : 'Enter quantity in kg';
      } else if (f.type === 'shift') {
        const v = dtFrom(data, f.of) || (f.of === 'dt' ? dtFrom(data, 'first') : '');
        const target = form.querySelector('[data-shift="' + f.k + '"]');
        const wrapper = target.closest('.f');
        target.textContent = v ? shiftOf(v) : '';
        wrapper.hidden = !v;
      } else if (f.type === 'variance') {
        const isDelivery = f.formula === 'plant-minus-stockpile';
        const port = num(isDelivery ? data.stockQty : data.portQty);
        const stock = num(isDelivery ? data.plantQty : data.stockQty);
        const target = form.querySelector('[data-variance]');
        const firstValue = isDelivery ? data.stockQty : data.portQty;
        const secondValue = isDelivery ? data.plantQty : data.stockQty;
        if (firstValue !== '' && secondValue !== '') {
          const variance = stock - port;
          const percent = port === 0 ? 0 : (variance / port) * 100;
          const percentText = Number(percent.toFixed(4)).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
          target.innerHTML = '<span class="variance-measure">' + fKg(variance) + ' kg / ' + fVarianceMT(variance) + ' MT</span><span class="variance-percent">' + percentText + '% average</span>';
          target.classList.toggle('negative', variance < 0);
          target.classList.toggle('positive', variance > 0);
          target.closest('.f').hidden = false;
        } else {
          target.textContent = '';
          target.classList.remove('negative', 'positive');
          target.closest('.f').hidden = true;
        }
      } else if (f.type === 'duration') {
        const start = dtFrom(data, f.from), end = dtFrom(data, f.to);
        const target = form.querySelector('[data-duration="' + f.k + '"]');
        const text = start && end ? durationText(start, end) : '';
        target.textContent = text || 'Choose a start and end time to calculate the stoppage length. Durations include full 24-hour days.';
        target.classList.toggle('is-invalid', Boolean(start && end && !text));
      }
    });
  }
  function renderFirstLiftField(form, vessel) {
    const wrapper = form.querySelector('[data-first-lift-field]');
    if (!wrapper) return;
    const dischargeTime = form.querySelector('[data-discharge-datetime]');
    if (dischargeTime) dischargeTime.hidden = !vessel || !vessel.firstLift;
    const firstLiftDate = vessel && vessel.firstLift ? vessel.firstLift.slice(0, 10) : '';
    const earliestDate = firstLiftDate || (vessel && vessel.ata ? vessel.ata.slice(0, 10) : '');
    const firstLiftDateInput = wrapper.querySelector('input[type="date"]');
    const dischargeDateInput = dischargeTime && dischargeTime.querySelector('input[type="date"]');
    if (firstLiftDateInput) firstLiftDateInput.min = vessel && vessel.ata ? vessel.ata.slice(0, 10) : '';
    if (dischargeDateInput) dischargeDateInput.min = earliestDate;
    const body = wrapper.querySelector('[data-first-lift-body]');
    if (vessel && vessel.firstLift) {
      wrapper.classList.add('has-record');
      wrapper.querySelector('label').hidden = false;
      body.innerHTML = '<div class="first-lift-value">' + esc(fdt(vessel.firstLift)) + '</div>';
    } else {
      wrapper.classList.remove('has-record');
      wrapper.querySelector('label').hidden = false;
      body.innerHTML = dateTimeHTML('first', '', vessel && vessel.ata ? vessel.ata.slice(0, 10) : '');
    }
  }
  function setDestinationOptions(form, type) {
    const picker = form.querySelector('[data-destination-picker]');
    const selectWrap = picker.querySelector('.destination-select-wrap');
    const select = picker.querySelector('select[name="destination"]');
    const list = type === 'stockpile' ? stockpiles().map((p) => p.n) : plants();
    const prompt = type === 'stockpile' ? '-- Select stockpile --' : '-- Select plant / manufacturer --';
    select.innerHTML = '<option value="">' + prompt + '</option>' + list.map((name) => '<option value="' + esc(name) + '">' + esc(name) + '</option>').join('');
    select.disabled = false;
    selectWrap.hidden = false;
  }
  function closeSheet() {
    $('#sheet').classList.remove('open');
    const addBtn = $('#addBtn');
    if (addBtn) addBtn.classList.remove('is-open');
  }
  function sheet(title, fields, onSave, options) {
    options = options || {};
    const el = $('#sheet'), addBtn = $('#addBtn');
    el.innerHTML = '<div class="sheet-box"><div class="grab"></div><h3>' + title + '</h3><form novalidate>' +
      fields.map(fieldHTML).join('') +
      '<div class="err" id="err"></div><div class="sheet-actions"><button class="btn primary" type="submit">' + esc(options.saveLabel || 'Save') + '</button>' +
      '<button class="btn ghost" type="button" id="cancel">Cancel</button></div></form></div>';
    const form = el.querySelector('form');
    requestAnimationFrame(() => requestAnimationFrame(() => {
      el.classList.add('open');
      if (addBtn && !addBtn.hidden) addBtn.classList.add('is-open');
    }));
    $('#cancel').onclick = closeSheet;
    el.onclick = (e) => { if (e.target === el) closeSheet(); };
    const upd = (e) => {
      if (e && e.target.matches('.kg-input')) formatKgInput(e.target);
      refresh(form, fields);
    };
    form.addEventListener('input', upd);
    form.addEventListener('click', (e) => {
      const choice = e.target.closest('[data-destination-kind]');
      if (!choice) return;
      const type = choice.dataset.destinationKind;
      const previousType = form.elements.namedItem('destinationType').value;
      if (previousType && previousType !== type) {
        form.elements.namedItem('stockQty').value = '';
      }
      form.elements.namedItem('destinationType').value = type;
      form.querySelectorAll('[data-destination-kind]').forEach((button) => {
        button.classList.toggle('selected', button === choice);
        button.setAttribute('aria-pressed', button === choice ? 'true' : 'false');
      });
      setDestinationOptions(form, type);
      form.querySelector('[data-stock-qty-label]').textContent = type === 'direct' ? 'Plant Weighbridge (kg)' : 'Stockpile Weighbridge (kg)';
      refresh(form, fields);
    });
    form.addEventListener('change', (e) => {
      if (e.target.name === 'vesselId') {
        const vessel = S.vessels.find((v) => v.id === e.target.value);
        renderFirstLiftField(form, vessel);
      }
      upd();
    });
    upd();
    form.onsubmit = (e) => {
      e.preventDefault();
      const err = onSave(readForm(form));
      if (err) { $('#err').textContent = err; return; }
      save(); closeSheet(); render();
    };
  }

  /* ========= FORMS ========= */
  function addVessel() {
    sheet('New vessel', [
      { k: 'name', label: 'Vessel name', ph: 'e.g. MV Ocean Star' },
      { k: 'qty', label: 'Volume B/L (kg) / auto MT', type: 'kg' },
      { k: 'ata', label: 'ATA', type: 'dt' },
      { k: 'hatch', label: 'Total hatches', type: 'number', ph: 'e.g. 5' }
    ], (d) => {
      const q = num(d.qty), h = Math.floor(num(d.hatch));
      const ata = dtFrom(d, 'ata');
      if (!d.name) return 'Enter a vessel name.';
      if (q <= 0) return 'B/L volume must be greater than 0 kg.';
      if (!ata) return 'Select the ATA date and time.';
      if (h < 1) return 'Total hatches must be at least 1.';
      S.vessels.unshift({ id: uid(), name: d.name, qty: q, ata: ata, hatch: h, firstLift: '', lastLift: '', atd: '' });
      toast('Vessel added');
    });
  }
  function completeVessel(id) {
    const v = S.vessels.find((x) => x.id === id);
    if (!v) return;
    sheet('Complete vessel', [
      { k: 'vesselId', label: 'Vessel name', type: 'static', value: v.id, text: v.name },
      { k: 'last', label: 'Last lift', type: 'dt' },
      { k: 'atd', label: 'ATD', type: 'dt' }
    ], (d) => {
      const last = dtFrom(d, 'last'), atd = dtFrom(d, 'atd');
      if (!last) return 'Select the last lift date and time.';
      if (!atd) return 'Select the ATD date and time.';
      if (v.firstLift && last < v.firstLift) return 'Last lift cannot be before the first lift (' + fdt(v.firstLift) + ').';
      if (atd < last) return 'ATD cannot be before the last lift.';
      v.lastLift = last; v.atd = atd;
      toast('Vessel completed');
    });
  }
  function addDischarge(vesselId) {
    const open = S.vessels.filter((v) => vStatus(v) === 'Discharging');
    if (!open.length) { toast('No vessel is currently discharging.'); return; }
    const pick = open.find((v) => v.id === vesselId) || (open.length === 1 ? open[0] : null);
    const vf = pick
      ? { k: 'vesselId', label: 'Vessel name', type: 'static', value: pick.id, text: pick.name }
      : { k: 'vesselId', label: 'Vessel name', options: ph('-- Select vessel --', open.map((v) => ({ v: v.id, t: v.name }))) };
    const first = pick && pick.firstLift ? pick.firstLift : '';
    sheet('Record discharging', [
      vf,
      { k: 'first', label: '1st lift', type: 'firstLift', value: first, minDate: pick && pick.ata ? pick.ata.slice(0, 10) : '' },
      { k: 'destination', label: 'Stockpile & Direct', type: 'destination' },
      { k: 'dt', label: 'Date & time', type: 'dt', hideWhenFirstLiftMissing: true, hidden: !first, minDate: first ? first.slice(0, 10) : (pick && pick.ata ? pick.ata.slice(0, 10) : '') },
      { k: 'portQty', label: 'Port Weighbridge (kg)', type: 'kg' },
      { k: 'stockQty', label: 'Stockpile Weighbridge (kg)', type: 'kg' },
      { k: 'variance', label: 'Variance (kg / MT / Average)', type: 'variance' },
      { k: 'truck', label: 'Truck number', options: ph('-- Select vehicle --', trucks().map((t) => ({ v: t, t: t }))) },
      { k: 'driver', label: 'Driver name', options: ph('-- Select driver --', drivers().map((t) => ({ v: t, t: t }))) },
      { k: 'shift', label: 'Shift', type: 'shift', of: 'dt' }
    ], (d) => {
      const v = S.vessels.find((x) => x.id === d.vesselId);
      const selectedStockpile = d.destinationType === 'stockpile' ? stockpiles().find((x) => x.n === d.destination) : null;
      const selectedPlant = d.destinationType === 'direct' ? plants().find((x) => x === d.destination) : null;
      const firstLift = v && v.firstLift ? v.firstLift : dtFrom(d, 'first');
      const dt = dtFrom(d, 'dt') || (!v || !v.firstLift ? firstLift : '');
      const portQty = num(d.portQty), stockQty = num(d.stockQty);
      if (!v) return 'Select a vessel.';
      if (!firstLift) return 'Select the first lift date and time.';
      if (d.destinationType !== 'stockpile' && d.destinationType !== 'direct') return 'Choose Stockpile or Direct delivery.';
      if (d.destinationType === 'stockpile' && !selectedStockpile) return stockpiles().length ? 'Select a stockpile.' : 'Add a stockpile location in Settings first.';
      if (d.destinationType === 'direct' && !selectedPlant) return plants().length ? 'Select a plant or manufacturer.' : 'Add a plant / manufacturer in Settings first.';
      if (!dt) return 'Select the discharge date and time.';
      if (firstLift < v.ata) return 'The first lift cannot be before ATA (' + fdt(v.ata) + ').';
      if (firstLift > dt) return 'The first lift cannot be after this discharge time.';
      if (dt < firstLift) return 'Discharge time cannot be before the first lift (' + fdt(firstLift) + ').';
      if (portQty <= 0) return 'Port Weighbridge must be greater than 0 kg.';
      if (stockQty <= 0) return 'Stockpile Weighbridge must be greater than 0 kg.';
      if (trucks().indexOf(d.truck) < 0) return 'Select a vehicle.';
      if (drivers().indexOf(d.driver) < 0) return 'Select a driver.';
      const left = v.qty - vesselDone(v.id);
      if (portQty > left) return 'Port Weighbridge exceeds the vessel balance (' + km(left) + ').';
      if (selectedStockpile) {
        const room = selectedStockpile.cap * 1000 - pileStock(selectedStockpile.n);
        if (stockQty > room) return selectedStockpile.n + ' is full. Remaining capacity: ' + km(room) + '.';
      }
      v.firstLift = firstLift;
      S.discharges.unshift({
        id: uid(), vesselId: v.id, pile: selectedStockpile ? selectedStockpile.n : '',
        directDelivery: selectedPlant || '', destinationType: d.destinationType, destination: d.destination,
        dt: dt, qty: portQty, portQty: portQty, stockQty: stockQty,
        truck: d.truck, driver: d.driver, shift: shiftOf(dt), ts: Date.now()
      });
      toast('Discharge recorded');
    });
  }
  function addDelivery() {
    const availablePiles = stockpiles()
      .map((pile) => ({ pile: pile, stock: pileStock(pile.n) }))
      .filter((entry) => entry.stock > 0);
    if (!availablePiles.length) { toast('There is no stock available.'); return; }
    sheet('New delivery', [
      { k: 'pile', label: 'Load from', options: ph('-- Select stockpile --', availablePiles.map((entry) => ({
        v: entry.pile.n,
        t: entry.pile.n + ' (' + fKg(entry.stock) + ' KG / ' + fM(entry.stock) + ' MT)'
      }))) },
      { k: 'kilang', label: 'Destination', options: ph('-- Select plant / manufacturer --', plants()) },
      { k: 'plate', label: 'Vehicle', options: ph('-- Select vehicle --', trucks().map((t) => ({ v: t, t: t }))) },
      { k: 'driver', label: 'Driver', options: ph('-- Select driver --', drivers().map((t) => ({ v: t, t: t }))) },
      { k: 'stockQty', label: 'Stockpile Weighbridge (kg)', type: 'kg' },
      { k: 'plantQty', label: 'Plant Weighbridge (kg)', type: 'kg' },
      { k: 'deliveryVariance', label: 'Variance (kg / MT / Average)', type: 'variance', formula: 'plant-minus-stockpile' },
      { k: 'doNo', label: 'DO / Ticket' },
      { k: 'dt', label: 'Date & time', type: 'dt' }
    ], (d) => {
      const stockQty = num(d.stockQty), plantQty = num(d.plantQty);
      const dt = dtFrom(d, 'dt');
      if (!stockpiles().some((p) => p.n === d.pile)) return stockpiles().length ? 'Select a stockpile.' : 'Add a stockpile location in Settings first.';
      if (!plants().includes(d.kilang)) return plants().length ? 'Select a plant / manufacturer.' : 'Add a plant / manufacturer in Settings first.';
      if (!d.plate) return 'Select a vehicle.';
      if (!d.driver) return 'Select a driver.';
      if (stockQty <= 0) return 'Stockpile Weighbridge must be greater than 0 kg.';
      if (plantQty <= 0) return 'Plant Weighbridge must be greater than 0 kg.';
      if (!dt) return 'Select the delivery date and time.';
      const stock = pileStock(d.pile);
      if (stock <= 0) return d.pile + ' has no stock available.';
      if (stockQty > stock) return d.pile + ' has only ' + km(stock) + ' available.';
      S.deliveries.unshift({
        id: uid(), date: dt.slice(0, 10), dt: dt, pile: d.pile, plate: d.plate.toUpperCase(),
        driver: d.driver, kilang: d.kilang, qty: stockQty, stockQty: stockQty,
        plantQty: plantQty, variance: plantQty - stockQty, doNo: d.doNo || '',
        ts: Date.now()
      });
      toast('Delivery recorded');
    });
  }

  /* ========= VIEWS ========= */
  function viewHome() {
    const t = today();
    const dToday = sumQty(S.discharges.filter((d) => d.dt.slice(0, 10) === t));
    const delToday = S.deliveries.filter((d) => d.date === t);
    const active = S.vessels.filter((v) => vStatus(v) === 'Discharging').length;
    const piles = stockpiles();
    const totalCapKg = piles.reduce((sum, p) => sum + (Number(p.cap) || 0) * 1000, 0);
    const totalPct = Math.round(pct(totalStock(), totalCapKg));
    const capacityBalancePct = Math.max(0, 100 - totalPct);
    const dispatched = dispatchedProgress();
    const dispatchedQty = dispatched.quantity;
    const dispatchedPct = dispatched.percent;
    const dispatchedCount = S.deliveries.length;
    const isDispatchedView = overviewMetric === 'delivery';
    const inventoryValue = isDispatchedView ? dispatchedQty : totalStock();
    const inventoryPct = isDispatchedView ? dispatchedPct : capacityBalancePct;
    const inventoryPctLabel = isDispatchedView
      ? dispatchedPct + '% remaining to dispatch'
      : capacityBalancePct + '% capacity balance';
    const activityCount = isDispatchedView ? dispatchedCount : active;
    const inventoryToggleLabel = overviewMetric === 'stock' ? 'Show total deliveries' : 'Show stockpile balance';
    const acts = S.discharges.map((d) => ({ k: 'in', d: d })).concat(S.deliveries.map((d) => ({ k: 'out', d: d })))
      .sort((a, b) => b.d.ts - a.d.ts).slice(0, 5);
    return '<div class="ov-page">' +
      '<div class="ov-hero">' +
      '<div class="ov-hero-top"><span class="ov-hero-label"><button type="button" class="ov-inventory-icon" data-act="toggle-inventory" aria-label="' + inventoryToggleLabel + '" aria-pressed="' + isDispatchedView + '" title="' + inventoryToggleLabel + '"><svg viewBox="0 0 24 24"><path d="M3 20h18M5 20V9l7-5 7 5v11M9 20v-6h6v6M8 10h.01M16 10h.01"/></svg></button><span class="ov-eyebrow">' + (isDispatchedView ? 'Stockpiles Dispatched' : 'Stockpiles Inventory') + '</span></span><span class="ov-live-pill"><i class="ov-live-dot' + (activityCount ? ' is-on' : '') + '"></i><span class="ov-activity-label">' + (isDispatchedView ? activityCount + ' Dispatched' : (active ? active + ' discharging' : 'No discharging')) + '</span></span></div>' +
      '<div class="ov-hero-metric"><b>' + fM(inventoryValue) + '</b><span>MT</span></div>' +
      '<div class="ov-cap-bar"><i style="width:' + inventoryPct + '%"></i></div>' +
      '<div class="ov-hero-foot"><span>Across ' + piles.length + ' stockpiles</span><span class="ov-capacity-label">' + inventoryPctLabel + '</span></div>' +
      '</div>' +
      '<div class="ov-stats">' +
        '<div class="ov-stat"><div class="ov-stat-head"><span>Discharged today</span><span class="ov-stat-ico is-teal"><svg viewBox="0 0 24 24"><path d="M12 3v12m0 0-4-4m4 4 4-4M4 19h16"/></svg></span></div><b>' + fM(dToday) + ' <small style="font-size:12px;font-weight:600;color:#64748B">MT</small></b></div>' +
        '<div class="ov-stat"><div class="ov-stat-head"><span>Delivered today</span><span class="ov-stat-ico is-navy"><svg viewBox="0 0 24 24"><path d="M2 7h12v9H2zM14 10h4l4 3v3h-8zM6 19a1.5 1.5 0 1 0 0-.01M17 19a1.5 1.5 0 1 0 0-.01"/></svg></span></div><b>' + fM(sumQty(delToday)) + ' <small style="font-size:12px;font-weight:600;color:#64748B">MT</small></b></div>' +
        '<div class="ov-stat"><div class="ov-stat-head"><span>Vehicle trips</span><span class="ov-stat-ico is-gold"><svg viewBox="0 0 24 24"><path d="M3 12h18M3 6h12M3 18h10"/></svg></span></div><b>' + delToday.length + '</b></div>' +
        '<div class="ov-stat"><div class="ov-stat-head"><span>Active vessels</span><span class="ov-stat-ico is-indigo"><svg viewBox="0 0 24 24"><path d="M3 16l2 4h14l2-4zM6 16V9h12v7M9 9V5h6v4"/></svg></span></div><b>' + active + '</b></div>' +
      '</div>' +
      '<section><div class="ov-sec-head"><h2>Stockpiles</h2><span class="ov-count">' + piles.length + ' locations</span></div>' +
        (piles.length ? '<div class="ov-piles">' + piles.map((p) => {
          const stock = pileStock(p.n), cap = p.cap * 1000, w = pct(stock, cap);
          const pillCls = w > 85 ? 'wait' : w > 60 ? 'done' : 'go';
          return '<div class="ov-pile"><img class="ov-pile-image" src="Stockpile%20Containers%20Image.jpeg" alt="" loading="eager"><div class="ov-pile-content"><div class="ov-pile-top"><h3>' + esc(p.n) + '</h3><span class="pill ' + pillCls + '">' + Math.round(w) + '% full</span></div>' +
            '<div class="ov-pile-bar' + (w > 85 ? ' is-warn' : '') + '"><i style="width:' + w + '%"></i></div>' +
            '<div class="ov-pile-nums"><span>Stock <b>' + fM(stock) + ' MT</b></span><span>Cap ' + fM(cap) + ' MT</span></div></div></div>';
        }).join('') + '</div>' : empty('No stockpile locations', 'Add stockpile locations in Settings to begin.')) +
      '</section>' +
      '<section><div class="section-heading"><h2>Recent activity</h2><div class="section-tools"><button class="btn ghost activity-toggle' + (activityHidden ? ' is-hidden' : '') + '" data-act="toggle-activity" aria-label="' + (activityHidden ? 'Show' : 'Hide') + ' recent activity" aria-expanded="' + !activityHidden + '">&rsaquo;</button></div></div>' +
        (activityHidden ? '' : (acts.length ? '<div class="ov-feed">' + acts.map((a) => {
          if (a.k === 'in') {
            const v = S.vessels.find((x) => x.id === a.d.vesselId);
            return '<div class="ov-feed-item"><span class="ov-feed-ico is-in"><svg viewBox="0 0 24 24"><path d="M12 5v14m0 0-5-5m5 5 5-5"/></svg></span><div class="ov-feed-info"><strong>Discharge to ' + esc(a.d.destination || a.d.directDelivery || a.d.pile) + '</strong><small>' + esc(v ? v.name : '-') + ' &middot; ' + fdt(a.d.dt) + '</small></div><b class="ov-feed-amt is-in">+' + fM(a.d.qty) + ' MT</b></div>';
          }
          return '<div class="ov-feed-item"><span class="ov-feed-ico is-out"><svg viewBox="0 0 24 24"><path d="M12 19V5m0 0-5 5m5-5 5 5"/></svg></span><div class="ov-feed-info"><strong>' + esc(a.d.plate) + ' &rarr; ' + esc(a.d.kilang) + '</strong><small>' + esc(a.d.pile) + ' &middot; ' + (a.d.dt ? fdt(a.d.dt) : fdate(a.d.date)) + '</small></div><b class="ov-feed-amt is-out">&minus;' + fM(a.d.qty) + ' MT</b></div>';
        }).join('') + '</div>' : empty('No activity yet', 'Record a discharge or delivery to get started.'))) +
      '</section></div>';
  }

  function pileCard(p, compact) {
    const stock = pileStock(p.n), cap = p.cap * 1000, w = pct(stock, cap);
    const pillCls = w > 85 ? 'wait' : w > 60 ? 'done' : 'go';
    return '<div class="st-pile"><div class="vs-head"><div class="vs-title"><span class="pg-ico is-gold"><svg viewBox="0 0 24 24"><path d="M2 20L9 7l4 7 3-4 6 10z"/></svg></span><div><h3>' + esc(p.n) + '</h3><div class="meta">Capacity ' + fM(cap) + ' MT</div></div></div><span class="pill ' + pillCls + '">' + Math.round(w) + '% full</span></div>' +
      '<div class="bar' + (w > 85 ? ' warn' : '') + '"><i style="width:' + w + '%"></i></div>' +
      '<div class="st-grid"><div class="st-cell"><span>Current stock</span><b>' + fM(stock) + ' MT</b></div><div class="st-cell"><span>Capacity</span><b>' + fM(cap) + ' MT</b></div>' +
      (compact ? '' : '<div class="st-cell"><span>Received</span><b>' + fM(pileIn(p.n)) + ' MT</b></div><div class="st-cell"><span>Dispatched</span><b>' + fM(pileOut(p.n)) + ' MT</b></div>') + '</div></div>';
  }

  function viewKapal() {
    if (!S.vessels.length) return empty('No vessels yet', 'Use + to add the first vessel.');
    const dischargingCount = S.vessels.filter((v) => vStatus(v) === 'Discharging').length;
    const completedCount = S.vessels.filter((v) => vStatus(v) === 'Complete').length;
    const cards = S.vessels.map((v) => {
      const done = vesselDone(v.id), st = vStatus(v), w = pct(done, v.qty);
      const cls = st === 'Discharging' ? 'go' : st === 'Complete' ? 'done' : 'wait';
      const icoCls = st === 'Discharging' ? 'is-teal' : st === 'Complete' ? 'is-gold' : 'is-navy';
      const detailsHidden = !hiddenVesselDetails.has(v.id);
      let btn = '';
      if (st === 'Discharging') btn = '<button class="btn gold" data-act="disc" data-id="' + v.id + '">+ Discharge</button>';
      else if (st === 'Ready to complete') btn = '<button class="btn gold" data-act="complete" data-id="' + v.id + '">+ Complete</button>';
      const disruptions = Array.isArray(v.disruptions) ? v.disruptions : [];
      return '<div class="vs-card vessel-card" data-vessel-card data-id="' + esc(v.id) + '" tabindex="0" aria-expanded="' + !detailsHidden + '" aria-label="Toggle details for ' + esc(v.name) + '">' +
        '<div class="vs-head vessel-heading"><div class="vs-title"><span class="pg-ico ' + icoCls + '"><svg viewBox="0 0 24 24"><path d="M3 16l2 4h14l2-4zM6 16V9h12v7M9 9V5h6v4"/></svg></span><div><h3>' + esc(v.name) + '</h3><div class="meta">' + v.hatch + ' hatches</div></div></div><div class="vessel-status"><span class="pill ' + cls + '">' + st + '</span><button class="vessel-delete" data-act="del-vessel" data-id="' + esc(v.id) + '" aria-label="Delete ' + esc(v.name) + '" title="Delete vessel"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 3v7m4-7v7"/></svg></button></div></div>' +
        '<div class="vs-prog-row"><span>Discharge progress</span><b>' + Math.round(w) + '%</b></div>' +
        '<div class="bar"><i style="width:' + w + '%"></i></div>' +
        '<div class="vessel-summary"><div><span>Discharged</span><b>' + fKg(done) + ' kg</b></div><div><span>Balance</span><b>' + fKg(Math.max(0, v.qty - done)) + ' kg</b></div></div>' +
        (detailsHidden ? '<div class="vs-hint">Tap card to view timeline &amp; logs</div>' : '<div class="vessel-details"><div class="kv"><span>B/L volume</span><b>' + fKg(v.qty) + ' kg</b></div>' +
          '<div class="kv"><span>ATA</span><b>' + fdt(v.ata) + '</b></div>' +
          (v.firstLift ? '<div class="kv"><span>1st lift</span><b>' + fdt(v.firstLift) + '</b></div>' : '') +
          (v.lastLift ? '<div class="kv"><span>Last lift</span><b>' + fdt(v.lastLift) + '</b></div>' : '') +
          (v.atd ? '<div class="kv"><span>ATD</span><b>' + fdt(v.atd) + '</b></div>' : '') +
          (disruptions.length ? '<div class="disruption-list"><h4>Ops disruptions</h4>' + disruptions.slice().sort((a, b) => b.dt.localeCompare(a.dt)).map((item) => '<div class="disruption-item"><b>' + (item.end ? esc(fdt(item.dt)) + ' — ' + esc(fdt(item.end)) : esc(fdt(item.dt))) + (item.durationMinutes ? '<small class="disruption-duration">' + Math.floor(item.durationMinutes / 1440) + 'd ' + Math.floor((item.durationMinutes % 1440) / 60) + 'h ' + item.durationMinutes % 60 + 'm total</small>' : '') + '</b><span>' + esc(item.note) + '</span></div>').join('') + '</div>' : '') + '</div>') +
        '<div class="actions">' + btn + '<button class="btn ghost" data-act="ops-disruption" data-id="' + v.id + '">Ops disruptions</button></div></div>';
    }).join('');
    return '<div class="pg-stack"><div class="pg-strip">' +
      '<div class="pg-mini"><span>Total vessels</span><b>' + S.vessels.length + '</b></div>' +
      '<div class="pg-mini"><span>Discharging</span><b>' + dischargingCount + '</b></div>' +
      '<div class="pg-mini"><span>Completed</span><b>' + completedCount + '</b></div></div>' + cards + '</div>';
  }

  const EXPORTS = {
    activity: { title: 'Activity', file: 'activity', record: 'activity record', hasVessel: true },
    discharges: { title: 'Discharges', file: 'discharges', record: 'discharge record' },
    deliveries: { title: 'Deliveries', file: 'deliveries', record: 'delivery record' }
  };

  function exportRows(kind, from, to, vesselId) {
    if (kind === 'activity' || kind === 'discharges') {
      const records = S.discharges
        .filter((d) => {
          const date = String(d.dt || '').slice(0, 10);
          return date >= from && date <= to && (kind !== 'activity' || d.vesselId === vesselId);
        })
        .sort((a, b) => a.dt.localeCompare(b.dt));
      const vesselName = (id) => {
        const vessel = S.vessels.find((item) => item.id === id);
        return vessel ? vessel.name : '';
      };
      return {
        headers: kind === 'activity'
          ? ['Date & time', 'Vessel', 'Destination type', 'Destination', 'Port weighbridge (kg)', 'Stockpile / plant weighbridge (kg)', 'Variance (kg)', 'Variance (MT)', 'Average (%)', 'Vehicle', 'Driver', 'Shift']
          : ['Date & time', 'Vessel', 'Destination type', 'Destination', 'Vehicle', 'Driver', 'Shift', 'Port weighbridge (kg)', 'Stockpile weighbridge (kg)', 'Variance (kg)', 'Variance (%)'],
        rows: records.map((d) => {
          const port = d.portQty == null ? d.qty : d.portQty;
          const stock = d.stockQty == null ? d.qty : d.stockQty;
          const variance = dischargeVariance(d);
          const base = [
            fdt(d.dt), vesselName(d.vesselId),
            d.destinationType || (d.directDelivery ? 'direct' : 'stockpile'),
            d.destination || d.directDelivery || d.pile
          ];
          return kind === 'activity'
            ? base.concat([port, stock, variance, variance / 1000, port ? (variance / port * 100).toFixed(4) : 0, d.truck, d.driver, d.shift])
            : [base[0], base[1], base[2], base[3], d.truck, d.driver, d.shift, port, stock, variance, port ? (variance / port * 100).toFixed(4) : 0];
        })
      };
    }

    const records = S.deliveries
      .filter((d) => {
        const date = String(d.dt || d.date || '').slice(0, 10);
        return date >= from && date <= to;
      })
      .sort((a, b) => String(a.dt || a.date || '').localeCompare(String(b.dt || b.date || '')));
    return {
      headers: ['Date & time', 'DO / Ticket', 'Vehicle', 'Driver', 'Stockpile', 'Destination', 'Stockpile weighbridge (kg)', 'Plant weighbridge (kg)', 'Variance (kg)', 'Load (MT)', 'Status'],
      rows: records.map((d) => {
        const stockQty = d.stockQty == null ? d.qty : d.stockQty;
        const plantQty = d.plantQty == null ? d.qty : d.plantQty;
        const variance = d.variance == null ? plantQty - stockQty : d.variance;
        return [d.dt ? fdt(d.dt) : fdate(d.date), d.doNo || '', d.plate, d.driver, d.pile, d.kilang, stockQty, plantQty, variance, stockQty / 1000, d.status];
      })
    };
  }

  function exportCsvBlob(headers, rows) {
    const quote = (value) => '"' + String(value == null ? '' : value).replace(/"/g, '""') + '"';
    const content = [headers].concat(rows).map((row) => row.map(quote).join(',')).join('\r\n');
    return new Blob(['\ufeff' + content], { type: 'text/csv;charset=utf-8' });
  }

  function pdfSafe(value) {
    return String(value == null ? '' : value)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[·•]/g, '-')
      .replace(/[^\x20-\x7E]/g, '?');
  }

  function exportPdfBlob(title, range, headers, rows) {
    const wrap = (value, width) => {
      const words = pdfSafe(value).split(/\s+/);
      const lines = [];
      let line = '';
      words.forEach((word) => {
        while (word.length > width) {
          if (line) { lines.push(line); line = ''; }
          lines.push(word.slice(0, width));
          word = word.slice(width);
        }
        if (line && (line + ' ' + word).length > width) {
          lines.push(line);
          line = word;
        } else {
          line = line ? line + ' ' + word : word;
        }
      });
      if (line) lines.push(line);
      return lines.length ? lines : [''];
    };
    const blocks = rows.map((row) => row.map((value, index) =>
      headers[index] + ': ' + (value == null ? '' : value)
    ).flatMap((line) => wrap(line, 92)).concat(['']));
    if (!blocks.length) blocks.push(['No records found.']);

    const pages = [];
    let pageLines = [];
    blocks.forEach((block) => {
      if (pageLines.length && pageLines.length + block.length > 52) {
        pages.push(pageLines);
        pageLines = [];
      }
      pageLines = pageLines.concat(block);
    });
    if (pageLines.length) pages.push(pageLines);

    const objects = [];
    objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
    const pageIds = pages.map((_, index) => 4 + index * 2);
    objects[2] = '<< /Type /Pages /Kids [' + pageIds.map((id) => id + ' 0 R').join(' ') +
      '] /Count ' + pages.length + ' >>';
    objects[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';
    pages.forEach((lines, index) => {
      const pageId = pageIds[index], contentId = pageId + 1;
      const pageText = [
        'HARBORLINE - ' + pdfSafe(title).toUpperCase() + ' REPORT',
        'Period: ' + range + ' | Generated: ' + today() + ' | Records: ' + rows.length +
          ' | Page ' + (index + 1) + ' of ' + pages.length,
        '------------------------------------------------------------------------'
      ].concat(lines);
      const commands = ['BT', '/F1 9 Tf', '48 750 Td', '13 TL']
        .concat(pageText.map((line) => '(' + pdfSafe(line).replace(/([\\()])/g, '\\$1') + ') Tj T*'))
        .concat(['ET']).join('\n');
      objects[pageId] = '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ' + contentId + ' 0 R >>';
      objects[contentId] = '<< /Length ' + commands.length + ' >>\nstream\n' + commands + '\nendstream';
    });

    let documentText = '%PDF-1.4\n';
    const offsets = [0];
    for (let id = 1; id < objects.length; id += 1) {
      offsets[id] = documentText.length;
      documentText += id + ' 0 obj\n' + objects[id] + '\nendobj\n';
    }
    const xrefOffset = documentText.length;
    documentText += 'xref\n0 ' + objects.length + '\n0000000000 65535 f \n';
    for (let id = 1; id < objects.length; id += 1) {
      documentText += String(offsets[id]).padStart(10, '0') + ' 00000 n \n';
    }
    documentText += 'trailer\n<< /Size ' + objects.length + ' /Root 1 0 R >>\nstartxref\n' +
      xrefOffset + '\n%%EOF';
    return new Blob([documentText], { type: 'application/pdf' });
  }

  function downloadExportFile(name, file) {
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function shareExportFile(name, file) {
    if (typeof navigator.share !== 'function' || typeof File !== 'function') {
      downloadExportFile(name, file);
      toast('File sharing is not available here. The file was downloaded instead.');
      return;
    }
    try {
      const sharedFile = new File([file], name, { type: file.type });
      const shareData = { files: [sharedFile], title: name, text: 'Harborline operations export' };
      if (typeof navigator.canShare === 'function' && !navigator.canShare(shareData)) {
        downloadExportFile(name, file);
        toast('This device cannot share file attachments. The file was downloaded instead.');
        return;
      }
      await navigator.share(shareData);
      toast('Choose your email app to attach and send the file.');
    } catch (error) {
      if (error && error.name === 'AbortError') return;
      console.error('Could not share operations export:', error);
      downloadExportFile(name, file);
      toast('Could not open the share menu. The file was downloaded instead.');
    }
  }

  function openExport(kind) {
    const config = EXPORTS[kind];
    if (!config) return;
    const el = $('#sheet');
    const reportFrom = $('#reportFrom');
    const reportTo = $('#reportTo');
    const reportVessel = $('#reportVessel');
    let vesselId = reportVessel ? reportVessel.value : latestReportVesselId();
    const reportRange = reportDateRange(vesselId, reportFrom ? reportFrom.value : '', reportTo ? reportTo.value : '');
    const dates = { from: reportRange.from, to: reportRange.to };
    let result, selectedFormat = '';
    const setError = (message) => {
      const error = el.querySelector('.export-error');
      if (error) error.textContent = message;
    };
    const render = (step) => {
      const count = result ? result.rows.length : 0;
      let content = '';
      if (step === 'filters') {
        const vesselOptions = ph('-- Select vessel --', S.vessels.map((v) => ({ v: v.id, t: v.name })));
        content = (config.hasVessel
          ? '<div class="f"><label for="exportVessel">Vessel</label><select id="exportVessel">' +
            vesselOptions.map((option) => '<option value="' + esc(option.v) + '"' +
              (String(option.v) === String(vesselId) ? ' selected' : '') + '>' + esc(option.t) + '</option>').join('') +
            '</select></div>'
          : '') +
          '<div class="export-date-grid"><div class="f"><label for="exportFrom">From date</label><input id="exportFrom" type="date" value="' + esc(dates.from) + '"></div>' +
          '<div class="f"><label for="exportTo">To date</label><input id="exportTo" type="date" value="' + esc(dates.to) + '"></div></div>' +
          '<p class="export-copy export-format-prompt">Choose a format for ' + esc(config.title.toLowerCase()) + '.</p>' +
          '<div class="export-formats" role="group" aria-label="Export file format">' +
          '<button type="button" class="export-format" data-export-format="pdf"><strong>PDF</strong><small>Formatted report</small></button>' +
          '<button type="button" class="export-format" data-export-format="csv"><strong>CSV</strong><small>Spreadsheet data</small></button></div>' +
          '<p class="export-error" role="alert" aria-live="polite"></p>' +
          '<button type="button" class="btn ghost export-cancel" data-export-close>Cancel</button>';
      } else {
        content = '<p class="export-copy">Export ' + count + ' ' + (count === 1 ? config.record : config.record + 's') +
          ' as ' + selectedFormat.toUpperCase() + '.</p>' +
          '<div class="export-actions"><button type="button" class="btn primary" data-export-action="download">Download to device</button>' +
          '<button type="button" class="btn gold" data-export-action="email">Email with attachment</button>' +
          '<button type="button" class="btn ghost" data-export-back="filters">Back to dates & format</button>' +
          '<button type="button" class="btn ghost" data-export-close>Cancel</button></div>';
      }
      el.innerHTML = '<div class="sheet-box export-box"><div class="grab"></div><h3>Export ' +
        esc(config.title.toLowerCase()) + '</h3>' + content + '</div>';
      el.classList.add('open');
    };
    render('filters');
    el.onclick = (event) => {
      if (event.target === el) { closeSheet(); return; }
      const close = event.target.closest('[data-export-close]');
      if (close) { closeSheet(); return; }
      const back = event.target.closest('[data-export-back]');
      if (back) { render('filters'); return; }
      const formatButton = event.target.closest('[data-export-format]');
      if (formatButton) {
        dates.from = el.querySelector('#exportFrom').value;
        dates.to = el.querySelector('#exportTo').value;
        if (config.hasVessel) vesselId = el.querySelector('#exportVessel').value;
        if (config.hasVessel && !S.vessels.some((v) => v.id === vesselId)) {
          setError('Select a vessel.');
          return;
        }
        if (!dates.from || !dates.to) {
          setError('Select both dates.');
          return;
        }
        if (dates.from > dates.to) {
          setError('From date must be on or before To date.');
          return;
        }
        result = exportRows(kind, dates.from, dates.to, vesselId);
        selectedFormat = formatButton.dataset.exportFormat;
        render('actions');
        return;
      }
      const actionButton = event.target.closest('[data-export-action]');
      if (!actionButton) return;
      const extension = selectedFormat === 'pdf' ? 'pdf' : 'csv';
      const namePart = kind === 'activity'
        ? '-' + (S.vessels.find((v) => v.id === vesselId).name.replace(/[^a-z0-9-]+/gi, '-'))
        : '';
      const fileName = config.file + namePart + '-' + dates.from + '-to-' + dates.to + '.' + extension;
      const file = selectedFormat === 'pdf'
        ? exportPdfBlob(config.title, fdate(dates.from) + ' to ' + fdate(dates.to), result.headers, result.rows)
        : exportCsvBlob(result.headers, result.rows);
      if (actionButton.dataset.exportAction === 'download') {
        downloadExportFile(fileName, file);
        toast(extension.toUpperCase() + ' downloaded');
        closeSheet();
      } else {
        closeSheet();
        shareExportFile(fileName, file);
      }
    };
  }

  function exportActivity() {
    openExport('activity');
  }

  function exportDischarges() {
    openExport('discharges');
  }

  function exportDeliveries() {
    openExport('deliveries');
  }

  function viewStok() {
    const piles = stockpiles();
    const totalIn = piles.reduce((s, p) => s + pileIn(p.n), 0);
    const totalOut = piles.reduce((s, p) => s + pileOut(p.n), 0);
    const rows = S.discharges.slice().sort((a, b) => (a.dt < b.dt ? 1 : a.dt > b.dt ? -1 : 0));
    return '<div class="pg-stack"><div class="pg-strip">' +
      '<div class="pg-mini"><span>Total stock</span><b>' + fM(totalStock()) + ' MT</b></div>' +
      '<div class="pg-mini"><span>Received</span><b>' + fM(totalIn) + ' MT</b></div>' +
      '<div class="pg-mini"><span>Dispatched</span><b>' + fM(totalOut) + ' MT</b></div></div>' +
      (piles.length ? '<div class="st-piles">' + piles.map((p) => pileCard(p, false)).join('') + '</div>' : empty('No stockpile locations', 'Add stockpile locations in Settings to see stock balances.')) +
      '<section><div class="section-heading"><h2>Discharge records</h2><div class="section-tools"><button class="btn ghost activity-toggle' + (dischargeRecordsHidden ? ' is-hidden' : '') + '" data-act="toggle-discharge-records" aria-label="' + (dischargeRecordsHidden ? 'Show' : 'Hide') + ' discharge records" aria-expanded="' + !dischargeRecordsHidden + '">&rsaquo;</button></div></div>' +
      (dischargeRecordsHidden ? '' : (rows.length ? '<div class="st-feed">' + rows.map((d) => {
        const v = S.vessels.find((x) => x.id === d.vesselId);
        const destination = d.destination || d.directDelivery || d.pile;
        const port = d.portQty == null ? d.qty : d.portQty;
        const stock = d.stockQty == null ? d.qty : d.stockQty;
        const variance = dischargeVariance(d);
        const variancePct = port === 0 ? 0 : (variance / port) * 100;
        const varianceClass = variance < 0 ? ' variance-negative' : variance > 0 ? ' variance-positive' : '';
        const averageText = Number(variancePct.toFixed(4)).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
        return '<div class="st-rec"><div class="st-rec-main"><strong>' + esc(v ? v.name : '-') + ' &rarr; ' + esc(destination) + '</strong>' +
          '<div class="st-rec-sub">' + fdt(d.dt) + ' &middot; ' + esc(d.truck) + ' &middot; ' + esc(d.driver || '-') + ' (' + esc(d.shift) + ')</div>' +
          '<div class="st-rec-tags"><span class="st-tag">Port ' + fKg(port) + ' kg</span><span class="st-tag">Dest ' + fKg(stock) + ' kg</span><span class="st-tag' + varianceClass + '">Var ' + fKg(variance) + ' kg (' + averageText + '%)</span></div></div>' +
          '<div class="st-rec-right"><b>' + fKg(port) + ' kg</b><small>' + fM(port) + ' MT</small><a href="#" class="st-del" data-act="del-disc" data-id="' + d.id + '">Delete</a></div></div>';
      }).join('') + '</div>' : empty('No records yet', 'Use + to record a discharge.'))) + '</section></div>';
  }

  function viewHantar() {
    const records = S.deliveries.slice().sort((a, b) => (b.dt || b.date || '').localeCompare(a.dt || a.date || ''));
    return '<div class="pg-stack"><section><div class="section-heading"><h2>Delivery records</h2></div>' +
      (records.length ? '<div class="st-feed">' + records.map((d) => {
        const stockQty = d.stockQty == null ? d.qty : d.stockQty;
        const plantQty = d.plantQty == null ? d.qty : d.plantQty;
        const variance = d.variance == null ? plantQty - stockQty : d.variance;
        const variancePct = stockQty ? (variance / stockQty) * 100 : 0;
        const varianceText = Number(variancePct.toFixed(4)).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
        const varianceClass = variance < 0 ? ' variance-negative' : variance > 0 ? ' variance-positive' : '';
        const weighbridgeDetails =
          '<div class="st-rec-tags"><span class="st-tag">Port ' + fKg(stockQty) + ' kg</span><span class="st-tag">Dest ' + fKg(plantQty) + ' kg</span><span class="st-tag' + varianceClass + '">Var ' + fKg(variance) + ' kg (' + varianceText + '%)</span></div>';
        const recordDate = d.dt ? fdt(d.dt) : fdate(d.date);
        const meta = [recordDate, d.pile, d.driver, d.doNo].filter(Boolean).map(esc).join(' &middot; ');
        return '<div class="st-rec"><div class="st-rec-main"><strong>' + esc(d.plate) + ' &rarr; ' + esc(d.kilang) + '</strong>' +
          '<div class="st-rec-sub">' + meta + '</div>' + weighbridgeDetails + '</div>' +
          '<div class="st-rec-right"><b>' + fKg(stockQty) + ' kg</b><small>' + fM(stockQty) + ' MT</small><a href="#" class="st-del" data-act="del-delv" data-id="' + d.id + '">Delete</a></div></div>';
      }).join('') + '</div>' : empty('No deliveries yet', 'Use + to record a vehicle delivery.')) + '</section></div>';
  }

  function latestReportVesselId() {
    const latestDischarge = S.discharges.filter((d) => d.dt).slice().sort((a, b) => b.dt.localeCompare(a.dt))[0];
    const latestVessel = latestDischarge && S.vessels.find((v) => v.id === latestDischarge.vesselId);
    return latestVessel ? latestVessel.id : (S.vessels[S.vessels.length - 1] ? S.vessels[S.vessels.length - 1].id : '');
  }
  function reportDateRange(vesselId, fromValue, toValue) {
    const latestDate = S.discharges
      .filter((d) => d.vesselId === vesselId && d.dt)
      .map((d) => d.dt.slice(0, 10))
      .sort()
      .pop() || today();
    const to = toValue || latestDate;
    const start = new Date(Number(to.slice(0, 4)), Number(to.slice(5, 7)) - 1, Number(to.slice(8, 10)));
    start.setDate(start.getDate() - 29);
    return { from: fromValue || dayStrFor(start), to: to };
  }
  function reportResults(vesselId, from, to) {
    const vessel = S.vessels.find((v) => v.id === vesselId);
    if (!vesselId || !vessel) return '<div class="rp-empty"><div class="rp-empty-icon"><svg viewBox="0 0 24 24"><path d="M3 16l2 4h14l2-4zM6 16V9h12v7M9 9V5h6v4"/></svg></div><strong>Select a vessel</strong><span>Add or choose a vessel above to generate analytics.</span></div>';
    if (!from || !to || from > to) return '<div class="rp-empty"><div class="rp-empty-icon"><svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="18" rx="3"/><path d="M16 2v4M8 2v4M3 10h18"/></svg></div><strong>Choose a valid date range</strong><span>The start date must be on or before the end date.</span></div>';
    const [startYear, startMonth, startDay] = from.split('-').map(Number);
    const nextMonthDays = new Date(startYear, startMonth, 0).getDate();
    const monthAfterStart = [
      startYear + (startMonth === 12 ? 1 : 0),
      pad(startMonth === 12 ? 1 : startMonth + 1),
      pad(Math.min(startDay, nextMonthDays))
    ].join('-');
    const monthly = to > monthAfterStart;
    const records = S.discharges.filter((d) => d.vesselId === vesselId && d.dt.slice(0, 10) >= from && d.dt.slice(0, 10) <= to);
    const periods = {};
    let totalKg = 0, totalVarianceKg = 0;
    records.forEach((d) => {
      const date = d.dt.slice(0, 10);
      const period = monthly ? date.slice(0, 7) : date;
      const portKg = d.portQty == null ? d.qty : d.portQty;
      if (!periods[period]) periods[period] = { mt: 0, trips: 0, trucks: new Set() };
      periods[period].mt += portKg / 1000;
      periods[period].trips += 1;
      if (d.truck) periods[period].trucks.add(d.truck);
      totalKg += portKg;
      totalVarianceKg += dischargeVariance(d);
    });
    const trucks = new Set(records.map((d) => d.truck).filter(Boolean));
    const totalMt = totalKg / 1000;
    const avgTripMt = records.length ? totalMt / records.length : 0;
    const varianceMt = totalVarianceKg / 1000;
    const varianceSign = varianceMt > 0 ? '+' : '';
    const varianceCls = varianceMt < 0 ? 'is-neg' : varianceMt > 0 ? 'is-pos' : '';
    const vStatus = vessel.status === 'Done' ? 'Completed' : 'Active';
    const vPillCls = vessel.status === 'Done' ? 'done' : 'go';

    const chart = (title, key, color, format) => {
      const entries = Object.keys(periods).sort().map((date) => ({
        date: date,
        value: key === 'trucks' ? periods[date].trucks.size : periods[date][key]
      }));
      if (!entries.length) {
        return '<div class="rp-chart-card"><div class="rp-chart-head"><div><h3>' + title + '</h3></div></div>' +
          '<div class="rp-chart-empty">No activity recorded for this period</div></div>';
      }
      const max = Math.max.apply(null, entries.map((entry) => entry.value)) || 1;
      const width = 460, height = 150, left = 20, right = 20, top = 26, base = 116;
      const plotHeight = base - top;
      const pointGap = 48;
      const pointsWidth = left + right + Math.max(0, entries.length - 1) * pointGap;
      const viewWidth = Math.max(width, pointsWidth);
      const pointsStart = left;
      const stride = Math.max(1, Math.ceil(entries.length / 7));
      const points = entries.map((entry, index) => ({
        x: pointsStart + index * pointGap,
        y: base - (entry.value / max) * plotHeight,
        value: entry.value,
        date: entry.date
      }));
      const linePath = points.map((point, index) => (index ? 'L' : 'M') + point.x + ' ' + point.y).join(' ');
      const midY = top + plotHeight / 2;
      const grid = '<line x1="' + left + '" y1="' + top + '" x2="' + (viewWidth - right) + '" y2="' + top + '" stroke="#E8EEF5" stroke-dasharray="3 4"/>' +
        '<line x1="' + left + '" y1="' + midY + '" x2="' + (viewWidth - right) + '" y2="' + midY + '" stroke="#EEF2F7" stroke-dasharray="3 4"/>' +
        '<line x1="' + left + '" y1="' + base + '" x2="' + (viewWidth - right) + '" y2="' + base + '" stroke="#E2E8F0"/>';
      const pointMarkup = points.map((point, index) => {
        const periodLabel = monthly
          ? new Date(Number(point.date.slice(0, 4)), Number(point.date.slice(5, 7)) - 1, 1)
            .toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
          : point.date.slice(8, 10) + '/' + point.date.slice(5, 7);
        const pointValue = key === 'mt'
          ? point.value.toLocaleString('en-US', { maximumFractionDigits: 1 })
          : String(Math.round(point.value));
        const valueLabel = '<text class="rp-line-value" x="' + point.x + '" y="' + Math.max(13, point.y - 8) +
          '" text-anchor="middle">' + esc(pointValue) + '</text>';
        const dateLabel = index % stride === 0 || index === entries.length - 1
          ? '<text class="rp-axis-x" x="' + point.x + '" y="140" text-anchor="middle">' + esc(periodLabel) + '</text>' : '';
        return '<circle class="rp-line-point" cx="' + point.x + '" cy="' + point.y + '" r="3" fill="' + color + '"><title>' +
          esc(periodLabel + ' · ' + title + ': ' + format(point.value)) + '</title></circle>' +
          valueLabel + dateLabel;
      }).join('');
      return '<div class="rp-chart-card rp-line-chart"><div class="rp-chart-head"><div><h3>' + title + '</h3></div></div>' +
        '<div class="chart-scroll"><svg style="width:' + (entries.length > 10 ? viewWidth + 'px' : '100%') + ';max-width:none" viewBox="0 0 ' + viewWidth + ' ' + height + '" role="img" aria-label="' + esc(title + ' for selected date range') + '">' +
        grid + '<path d="' + linePath + '" fill="none" stroke="' + color + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>' +
        pointMarkup + '</svg></div></div>';
    };

    return '<div class="rp-hero">' +
      '<div class="rp-hero-top"><div><span class="rp-eyebrow">VESSEL PERFORMANCE</span><h3>' + esc(vessel.name) + '</h3><p class="rp-period">' + fdate(from) + ' &mdash; ' + fdate(to) + '</p></div><span class="pill ' + vPillCls + '">' + vStatus + '</span></div>' +
      '<div class="rp-hero-metric"><b>' + totalMt.toLocaleString('en-US', { maximumFractionDigits: 2 }) + '</b><span>MT discharged</span></div>' +
      '<div class="rp-kpis">' +
        '<div class="rp-kpi"><span>Total trips</span><b>' + records.length.toLocaleString('en-US') + '</b></div>' +
        '<div class="rp-kpi"><span>Active trucks</span><b>' + trucks.size.toLocaleString('en-US') + '</b></div>' +
        '<div class="rp-kpi"><span>Avg / trip</span><b>' + avgTripMt.toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' MT</b></div>' +
        '<div class="rp-kpi ' + varianceCls + '"><span>Net variance</span><b>' + varianceSign + varianceMt.toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' MT</b></div>' +
      '</div></div>' +
      '<div class="rp-charts rp-charts-separated">' +
        chart('Discharge Volume', 'mt', '#3478C8', (value) => value.toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' MT') +
        chart('Trips', 'trips', '#69B9E8', (value) => Math.round(value) + ' trips') +
        chart('Fleet Utilization', 'trucks', '#42A889', (value) => Math.round(value) + ' trucks') +
      '</div>';
  }
  function viewLaporan() {
    const selectedVessel = latestReportVesselId();
    const options = ph('-- Select vessel --', S.vessels.map((v) => ({ v: v.id, t: v.name })));
    const defaultRange = reportDateRange(selectedVessel);
    return '<div class="rp-page">' +
      '<section class="rp-filter-card">' +
        '<div class="rp-filter-head"><h2>Report Filters</h2><div class="rp-presets" role="group" aria-label="Quick date ranges">' +
          '<button type="button" class="rp-preset" data-report-preset="7d">7D</button>' +
          '<button type="button" class="rp-preset is-active" data-report-preset="30d">30D</button>' +
          '<button type="button" class="rp-preset" data-report-preset="month">Month</button>' +
          '<button type="button" class="rp-preset" data-report-preset="all">All</button>' +
        '</div></div>' +
        '<p class="rp-default-range-note" id="reportRangeNote">Showing the latest 30 days through ' + esc(fdate(defaultRange.to)) + '</p><div class="rp-filter-grid">' +
          '<div class="f rp-filter-vessel"><label for="reportVessel">Vessel</label><select id="reportVessel" data-report-filter>' + options.map((o) => '<option value="' + esc(o.v) + '"' + (String(o.v) === String(selectedVessel) ? ' selected' : '') + '>' + esc(o.t) + '</option>').join('') + '</select></div>' +
          '<div class="f"><label for="reportFrom">From</label><input id="reportFrom" data-report-filter type="date" value=""></div>' +
          '<div class="f"><label for="reportTo">To</label><input id="reportTo" data-report-filter type="date" value=""></div>' +
        '</div>' +
      '</section>' +
      '<div id="reportResults">' + reportResults(selectedVessel, defaultRange.from, defaultRange.to) + '</div>' +
      complianceCardMarkup() +
      '<section class="rp-section"><h2>Export Center</h2><div class="rp-export-grid">' +
        '<button class="rp-tile" data-act="export-activity"><span class="rp-tile-ico"><svg viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M12 18v-6M9 15l3 3 3-3"/></svg></span><strong>Activity</strong><small>PDF or CSV</small></button>' +
        '<button class="rp-tile" data-act="export-discharges"><span class="rp-tile-ico"><svg viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/></svg></span><strong>Discharges</strong><small>PDF or CSV</small></button>' +
        '<button class="rp-tile" data-act="export-deliveries"><span class="rp-tile-ico"><svg viewBox="0 0 24 24"><path d="M2 7h12v9H2zM14 10h4l4 3v3h-8zM6 19a1.5 1.5 0 1 0 0-.01M17 19a1.5 1.5 0 1 0 0-.01"/></svg></span><strong>Deliveries</strong><small>PDF or CSV</small></button>' +
      '</div></section>' +
      '<section class="rp-section"><h2>Workspace</h2><div class="rp-workspace-card">' +
        '<button class="rp-ws-item" data-act="settings"><span class="rp-ws-ico is-gold"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg></span><div><strong>Settings</strong><small>Vessels, stockpiles, users &amp; data</small></div><span class="rp-chev">&rsaquo;</span></button>' +
        '<button class="rp-ws-item is-danger" data-act="logout"><span class="rp-ws-ico is-red"><svg viewBox="0 0 24 24"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/></svg></span><div><strong>Log out</strong><small>End current session</small></div><span class="rp-chev">&rsaquo;</span></button>' +
      '</div></section></div>';
  }

  function settingsModalContent() {
    const users = S.settings.users;
    const list = (items, kind, labelOf) => items.map((item, index) => {
      const label = labelOf(item);
      return '<div class="setting-item"><span>' + esc(label) + '</span><button class="vessel-delete setting-remove-icon" type="button" data-setting-remove="' + kind + '" data-index="' + index + '" aria-label="Remove ' + esc(label) + '" title="Remove ' + esc(label) + '">' +
        '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 3v7m4-7v7"/></svg></button></div>';
    }).join('') || '<p class="meta setting-empty">No entries added yet.</p>';
    const accordion = (id, title, count, content) =>
      '<details class="settings-accordion" data-settings-section="' + id + '"><summary><span>' + title + '</span><b>' + count + '</b></summary><div class="settings-accordion-content">' + content + '</div></details>';
    return '<div class="sheet-box settings-box"><div class="grab"></div><div class="row"><h3>Settings</h3><button class="btn ghost settings-close" type="button">Close</button></div>' +
      accordion('vehicles', 'Vehicles', trucks().length,
        '<form id="vehicleForm" class="setting-form"><input name="value" aria-label="Vehicle number" placeholder="e.g. WXY 1234" autocomplete="off"><button class="btn primary" type="submit">Add</button></form><div class="setting-list">' + list(trucks(), 'trucks', (x) => x) + '</div>') +
      accordion('drivers', 'Drivers', drivers().length,
        '<form id="driverForm" class="setting-form"><input name="value" aria-label="Driver name" placeholder="Enter driver name" autocomplete="off"><button class="btn primary" type="submit">Add</button></form><div class="setting-list">' + list(drivers(), 'drivers', (x) => x) + '</div>') +
      accordion('stockpiles', 'Stockpile locations', stockpiles().length,
        '<form id="stockpileForm" class="setting-form stockpile-form"><input name="value" aria-label="Stockpile location" placeholder="e.g. Stockpile A" autocomplete="off"><label class="sr-only" for="stockpileCapacity">Capacity (MT)</label><input id="stockpileCapacity" name="capacity" type="number" min="0.01" step="any" value="20000" placeholder="Capacity MT" aria-label="Capacity (MT)"><button class="btn primary" type="submit">Add</button></form><div class="setting-list">' + list(stockpiles(), 'stockpiles', (x) => x.n + ' · ' + fM(x.cap * 1000) + ' MT capacity') + '</div>') +
      accordion('plants', 'Plants / manufacturers', plants().length,
        '<form id="plantForm" class="setting-form"><input name="value" aria-label="Plant or manufacturer" placeholder="Enter plant / manufacturer" autocomplete="off"><button class="btn primary" type="submit">Add</button></form><div class="setting-list">' + list(plants(), 'plants', (x) => x) + '</div>') +
      accordion('users', 'Local users', users.length,
        '<p class="meta local-user-note">Prototype accounts are stored in this browser only. They are not shared across devices and do not replace database authentication.</p><form id="userForm" class="setting-form user-form"><input name="email" type="email" aria-label="Email" placeholder="name@example.com" autocomplete="email"><input name="password" type="password" aria-label="Password" placeholder="Password" autocomplete="new-password"><button class="btn primary" type="submit">Save user</button></form><div class="setting-list">' + list(users, 'users', (x) => x.email) + '</div>') +
      accordion('data', 'Data management', '!', '<p class="meta local-user-note">Deleting all data cannot be undone.</p><button class="btn danger reset-data-button" type="button" data-act="reset">Delete all data</button>') +
      '</div>';
  }
  function openSettingsLegacy() {
    const el = $('#sheet');
    const users = S.settings.users;
    el.innerHTML = settingsModalContent();
    requestAnimationFrame(() => el.classList.add('open'));
    const update = (openSection) => {
      const activeSection = openSection || (el.querySelector('.settings-accordion[open]') || {}).dataset?.settingsSection;
      const saved = save();
      el.innerHTML = settingsModalContent();
      if (activeSection) {
        const section = el.querySelector('[data-settings-section="' + activeSection + '"]');
        if (section) section.open = true;
      }
      bind();
      return saved;
    };
    const bind = () => {
      el.querySelector('.settings-close').onclick = closeSheet;
      el.querySelector('#vehicleForm').onsubmit = (e) => {
        e.preventDefault();
        const input = e.currentTarget.elements.value, value = input.value.trim().toUpperCase();
        if (!value) { toast('Enter a vehicle number.'); return; }
        if (trucks().some((x) => x.toLowerCase() === value.toLowerCase())) { toast('That vehicle is already listed.'); return; }
        trucks().push(value);
        if (update('vehicles')) toast('Vehicle added');
        else { trucks().pop(); update('vehicles'); }
      };
      el.querySelector('#driverForm').onsubmit = (e) => {
        e.preventDefault();
        const input = e.currentTarget.elements.value, value = input.value.trim();
        if (!value) { toast('Enter a driver name.'); return; }
        if (drivers().some((x) => x.toLowerCase() === value.toLowerCase())) { toast('That driver is already listed.'); return; }
        drivers().push(value);
        if (update('drivers')) toast('Driver added');
        else { drivers().pop(); update('drivers'); }
      };
      el.querySelector('#stockpileForm').onsubmit = (e) => {
        e.preventDefault();
        const form = e.currentTarget, value = form.elements.value.value.trim(), capacity = num(form.elements.capacity.value);
        if (!value) { toast('Enter a stockpile location.'); return; }
        if (capacity <= 0) { toast('Capacity must be greater than 0 MT.'); return; }
        if (stockpiles().some((x) => x.n.toLowerCase() === value.toLowerCase())) { toast('That stockpile is already listed.'); return; }
        stockpiles().push({ n: value, cap: capacity });
        if (update('stockpiles')) toast('Stockpile location added');
        else { stockpiles().pop(); update('stockpiles'); }
      };
      el.querySelector('#plantForm').onsubmit = (e) => {
        e.preventDefault();
        const value = e.currentTarget.elements.value.value.trim();
        if (!value) { toast('Enter a plant or manufacturer.'); return; }
        if (plants().some((x) => x.toLowerCase() === value.toLowerCase())) { toast('That plant / manufacturer is already listed.'); return; }
        plants().push(value);
        if (update('plants')) toast('Plant / manufacturer added');
        else { plants().pop(); update('plants'); }
      };
      el.querySelector('#userForm').onsubmit = async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const email = form.elements.email.value.trim().toLowerCase();
        const password = form.elements.password.value;
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { toast('Enter a valid email address.'); return; }
        if (password.length < 8) { toast('Password must be at least 8 characters.'); return; }
        if (users.some((user) => user.email === email)) { toast('That email is already listed.'); return; }
        let credentials;
        try { credentials = await passwordHash(password); }
        catch (error) { toast(error.message || 'Could not secure the password.'); return; }
        users.push(Object.assign({ email: email }, credentials));
        if (update('users')) toast('Local user saved');
        else { users.pop(); update('users'); }
      };
      el.querySelector('[data-act="reset"]').onclick = () => {
        if (!confirm('Delete ALL data? This action cannot be undone.')) return;
        const previous = S;
        S = {
          vessels: [], discharges: [], deliveries: [],
          settings: {
            trucks: DEFAULT_TRUCKS.slice(), drivers: DEFAULT_DRIVERS.slice(),
            stockpiles: PILES.map((pile) => ({ n: pile.n, cap: pile.cap })),
            plants: DEFAULT_PLANTS.slice(), users: []
          }
        };
        if (save()) { closeSheet(); render(); toast('All data deleted'); }
        else S = previous;
      };
      el.querySelectorAll('[data-setting-remove]').forEach((button) => {
        button.onclick = () => {
          const kind = button.dataset.settingRemove, index = Number(button.dataset.index);
          const items = kind === 'trucks' ? trucks() : kind === 'drivers' ? drivers() : kind === 'stockpiles' ? stockpiles() : kind === 'users' ? users : plants();
          const item = items[index];
          const location = typeof item === 'string' ? item : (item.n || item.email);
          if (kind === 'stockpiles' && (S.discharges.some((d) => d.pile === location) || S.deliveries.some((d) => d.pile === location))) {
            toast('This stockpile is used by existing records.');
            return;
          }
          if (kind === 'plants' && (S.deliveries.some((d) => d.kilang === location) || S.discharges.some((d) => d.directDelivery === location))) {
            toast('This destination is used by existing records.');
            return;
          }
          items.splice(index, 1);
          if (!update(kind)) { items.splice(index, 0, item); update(kind); }
        };
      });
    };
    el.onclick = (e) => { if (e.target === el) closeSheet(); };
    bind();
  }

  const SETTINGS_PAGES = {
    operation: { title: 'Operation', description: 'Register vehicles and manage driver records.' },
    storage: { title: 'Storage', description: 'Manage stockpiles, plants and manufacturers.' },
    users: { title: 'Users', description: 'Manage local prototype accounts.' },
    database: { title: 'Database', description: 'Manage and permanently delete locally stored app data.' }
  };
  let openSettingsDetail = null;
  function settingsPageContent() {
    const users = S.settings.users;
    const list = (items, kind, labelOf, detailsOf, detailsAreHtml, collapsible) => items.map((item, index) => {
      const label = labelOf(item);
      const details = detailsOf ? detailsOf(item) : '';
      const detailId = 'settings-detail-' + kind + '-' + index;
      const expanded = collapsible && openSettingsDetail === kind + '-' + index;
      const info = collapsible
        ? '<div class="setting-item-info"><div class="setting-item-title-line"><strong>' + esc(label) + '</strong>' +
          (details.summary ? '<small class="setting-item-summary">' + (detailsAreHtml ? details.summary : esc(details.summary)) + '</small>' : '') + '</div>' +
          '<div class="setting-item-details"' + (expanded ? '' : ' hidden') + ' id="' + detailId + '">' +
          (details.content ? (detailsAreHtml ? details.content : esc(details.content)) : '<span>Details not set</span>') + '</div></div>'
        : '<span><strong>' + esc(label) + '</strong>' + (details ? '<small>' + (detailsAreHtml ? details : esc(details)) + '</small>' : '') + '</span>';
      return '<div class="setting-item' + (expanded ? ' is-expanded' : '') + '"' +
        (collapsible ? ' data-setting-details="' + kind + '" data-index="' + index + '" tabindex="0" aria-expanded="' + String(Boolean(expanded)) + '" aria-controls="' + detailId + '"' : '') + '>' + info +
        (kind === 'trucks' || kind === 'drivers' ? '<button class="settings-edit-icon" type="button" data-setting-edit="' + kind + '" data-index="' + index + '" aria-label="Edit ' + esc(label) + '" title="Edit ' + esc(label) + '">' +
          '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m16 4 4 4M4 20l4.2-.8L19 8.4a2.1 2.1 0 0 0-3-3L5.2 16.2 4 20Z"/></svg></button>' : '') +
        '<button class="vessel-delete setting-remove-icon" type="button" data-setting-remove="' + kind + '" data-index="' + index + '" aria-label="Remove ' + esc(label) + '" title="Remove ' + esc(label) + '">' +
        '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 3v7m4-7v7"/></svg></button></div>';
    }).join('') || '<p class="meta setting-empty">No entries added yet.</p>';
    const category = (id, title, description, count) =>
      '<button class="settings-category" type="button" data-settings-page="' + id + '"><span><strong>' + title + '</strong><small>' + description + '</small></span>' + (count !== '' ? '<b>' + count + '</b>' : '') + '<i aria-hidden="true">&rsaquo;</i></button>';
    const section = (title, form, items) =>
      '<section class="settings-data-section"><h2>' + title + '</h2>' + form + '<div class="setting-list">' + items + '</div></section>';
    const addRecordButton = (kind, label) =>
      '<button class="settings-add-record" type="button" data-settings-add="' + kind + '"><span aria-hidden="true">+</span>' + label + '</button>';
    const dateField = (name, label) =>
      '<label class="settings-date-field">' + label + '<input type="date" name="' + name + '" aria-label="' + label + '"></label>';
    const datePair = (prefix, title) =>
      '<fieldset class="settings-date-group"><legend>' + title + '</legend>' + dateField(prefix + 'Valid', 'Valid:') + dateField(prefix + 'Due', 'Due:') + '</fieldset>';
    if (settingsPage === 'home') {
      return '<div class="settings-page-content"><button class="settings-back" type="button" data-act="settings-back">&lsaquo; Back</button><p class="settings-intro">Choose a settings area to manage.</p>' +
        category('operation', 'Operation', 'Vehicles and drivers', trucks().length + drivers().length) +
        category('storage', 'Storage', 'Stockpiles, plants and manufacturers', stockpiles().length + plants().length) +
        category('users', 'Users', 'Local accounts and access', users.length) +
        category('database', 'Database', 'Data management and reset', '') + '</div>';
    }
    const page = SETTINGS_PAGES[settingsPage];
    if (!page) return '';
    let content = '';
    if (settingsPage === 'operation') {
      content =
        section('Vehicles', addRecordButton('trucks', 'Add vehicle'),
          list(trucks(), 'trucks', (x) => x, (x) => {
            const details = S.settings.vehicleDetails[x];
            if (!details) return { summary: 'Capacity not set', content: '' };
            const docs = [['insurance', 'Insurance'], ['permit', 'Permit'], ['roadtax', 'Roadtax'], ['puspakom', 'Puspakom']].map(([key, label]) => {
              const doc = details[key] || {};
              return dueDateMarkup(label, doc.due);
            });
            const trailer = details.trailer && details.trailer.enabled;
            const trailerNumber = trailer && details.trailer.number
              ? (/^T/i.test(details.trailer.number) ? details.trailer.number : 'T' + details.trailer.number)
              : '';
            const trailerDocs = trailer
              ? [['insurance', "T' Insurance"], ['puspakom', "T' Puspakom"], ['permit', "T' Permit"], ['roadtax', "T' Roadtax"]]
                .map(([key, label]) => dueDateMarkup(label, (details.trailer[key] || {}).due)).join(' ')
              : '';
            return {
              summary: (trailerNumber ? '| ' + esc(trailerNumber) + ' | ' : '| ') +
                esc(details.capacityKg ? fKg(details.capacityKg) + ' kg / ' + fM(details.capacityKg) + ' MT' : 'Capacity not set'),
              content: docs.join(' ') + (trailer ? '<div class="setting-item-trailer-details">' +
                (trailerNumber ? '<small>Trailer Number: ' + esc(trailerNumber) + '</small>' : '') +
                trailerDocs + '</div>' : '')
            };
          }, true, true)) +
        section('Drivers', addRecordButton('drivers', 'Add driver'),
          list(drivers(), 'drivers', (x) => x, (x) => {
            const details = S.settings.driverDetails[x];
            if (!details) return { summary: '', content: '' };
            return {
              summary: '',
              content: [['gdl', 'GDL'], ['license', 'License']].map(([key, label]) => {
              const doc = details[key] || {};
              return dueDateMarkup(label, doc.due);
              }).join(' ')
            };
          }, true, true));
    } else if (settingsPage === 'storage') {
      content = section('Stockpile locations',
        '<form id="stockpileForm" class="setting-form stockpile-form"><input name="value" aria-label="Stockpile location" placeholder="e.g. Stockpile A" autocomplete="off"><label class="sr-only" for="stockpileCapacity">Capacity (MT)</label><input id="stockpileCapacity" name="capacity" type="number" min="0.01" step="any" value="20000" placeholder="Capacity MT" aria-label="Capacity (MT)"><button class="btn primary" type="submit">Add</button></form>',
        list(stockpiles(), 'stockpiles', (x) => x.n + ' · ' + fM(x.cap * 1000) + ' MT capacity')) +
        section('Plants / manufacturers',
          '<form id="plantForm" class="setting-form"><input name="value" aria-label="Plant or manufacturer" placeholder="Enter plant / manufacturer" autocomplete="off"><button class="btn primary" type="submit">Add</button></form>',
          list(plants(), 'plants', (x) => x));
    } else if (settingsPage === 'users') {
      content = '<section class="settings-data-section"><h2>Local users</h2><p class="meta local-user-note">Prototype accounts are stored in this browser only. They are not shared across devices and do not replace database authentication.</p>' +
        '<form id="userForm" class="setting-form user-form"><input name="email" type="email" aria-label="Email" placeholder="name@company.com" autocomplete="email"><input name="password" type="password" aria-label="Password" placeholder="Password" autocomplete="new-password"><button class="btn primary" type="submit">Save user</button></form><div class="setting-list">' +
        list(users, 'users', (x) => x.email) + '</div></section>';
    } else {
      content = '<section class="settings-data-section"><h2>Data management</h2><p class="meta local-user-note">Deleting all data cannot be undone. This removes saved vessels, records, settings and local users from this browser.</p><button class="btn danger reset-data-button" type="button" data-act="reset">Delete all data</button></section>';
    }
    return '<div class="settings-page-content"><button class="settings-back" type="button" data-act="settings-back">&lsaquo; Settings</button><p class="settings-intro">' + page.description + '</p>' + content + '</div>';
  }
  function openSettings() {
    settingsPage = 'home';
    render();
  }
  function saveSettingsChange(message, rollback) {
    if (save()) {
      render();
      if (message) toast(message);
      return true;
    }
    rollback();
    render();
    return false;
  }
  function openSettingsRecordForm(kind, originalValue) {
    const isVehicle = kind === 'trucks';
    const records = isVehicle ? trucks() : drivers();
    const originalDetails = originalValue
      ? (isVehicle ? S.settings.vehicleDetails[originalValue] : S.settings.driverDetails[originalValue]) || {}
      : {};
    const dateGroup = (key, title, docValue) => {
      const doc = docValue || originalDetails[key] || {};
      return '<fieldset class="settings-date-group"><legend>' + title + '</legend>' +
        '<label class="settings-date-field">Valid:<input type="date" name="' + key + 'Valid" value="' + esc(doc.valid || '') + '"></label>' +
        '<label class="settings-date-field">Due:<input type="date" name="' + key + 'Due" value="' + esc(doc.due || '') + '"></label></fieldset>';
    };
    const identityField = isVehicle
      ? '<label>Truck No<input name="truckNo" aria-label="Truck No" placeholder="e.g. WXY 1234" value="' + esc(originalValue || '') + '" autocomplete="off" required></label>'
      : '<label>Staff Name<input name="staffName" aria-label="Staff Name" placeholder="Enter staff name" value="' + esc(originalValue || '') + '" autocomplete="off" required></label>';
    const capacityField = isVehicle
      ? '<label>Capacity (kg)<input class="vehicle-capacity-input" name="capacity" type="number" min="0.01" step="any" inputmode="decimal" placeholder="Capacity in kg" value="' + esc(originalDetails.capacityKg || '') + '" required><small class="vehicle-capacity-preview">' +
        (originalDetails.capacityKg ? fKg(originalDetails.capacityKg) + ' kg / ' + fM(originalDetails.capacityKg) + ' MT' : 'KG / MT') + '</small></label>'
      : '';
    const trailerDetails = originalDetails.trailer || {};
    const trailerFields = isVehicle
      ? '<input type="hidden" name="hasTrailer" value="' + String(Boolean(trailerDetails.enabled)) + '">' +
        '<fieldset class="settings-trailer-choice"><legend>Trailer</legend><div role="group" aria-label="Trailer option">' +
        '<button type="button" class="settings-trailer-option' + (trailerDetails.enabled ? '' : ' is-selected') + '" data-trailer-toggle="false" aria-pressed="' + String(!trailerDetails.enabled) + '">No Trailer</button>' +
        '<button type="button" class="settings-trailer-option' + (trailerDetails.enabled ? ' is-selected' : '') + '" data-trailer-toggle="true" aria-pressed="' + String(Boolean(trailerDetails.enabled)) + '">Trailer</button></div></fieldset>' +
        '<section class="settings-trailer-section"' + (trailerDetails.enabled ? '' : ' hidden') + '><h4>Trailer details</h4>' +
        '<label class="settings-trailer-number">Trailer Number<input name="trailerNumber" aria-label="Trailer Number" placeholder="Enter trailer number" value="' + esc(trailerDetails.number || '') + '" autocomplete="off"></label>' +
        dateGroup('trailerInsurance', 'Trailer Insurance', trailerDetails.insurance) +
        dateGroup('trailerPuspakom', 'Trailer Puspakom', trailerDetails.puspakom) +
        dateGroup('trailerPermit', 'Trailer Permit', trailerDetails.permit) +
        dateGroup('trailerRoadtax', 'Trailer Roadtax', trailerDetails.roadtax) + '</section>'
      : '';
    const fields = isVehicle
      ? dateGroup('insurance', 'Insurance') + dateGroup('permit', 'Permit') + dateGroup('roadtax', 'Roadtax') + dateGroup('puspakom', 'Puspakom') + trailerFields
      : dateGroup('gdl', 'GDL') + dateGroup('license', 'License');
    const el = $('#sheet');
    el.innerHTML = '<div class="sheet-box settings-record-sheet"><div class="grab"></div>' +
      '<div class="settings-record-heading"><div><span class="settings-record-kicker">' + (isVehicle ? 'FLEET MANAGEMENT' : 'TEAM MANAGEMENT') + '</span><h3>' +
      (originalValue ? 'Edit ' : 'Add ') + (isVehicle ? 'vehicle' : 'driver') + '</h3></div>' +
      '<button class="settings-sheet-close" type="button" aria-label="Close">×</button></div>' +
      '<form class="settings-record-form">' + identityField + capacityField + fields +
      '<p class="err settings-record-error" role="alert"></p>' +
      '<div class="settings-form-actions"><button class="btn primary" type="submit">Save</button><button class="btn ghost" type="button" data-settings-cancel>Cancel</button></div></form></div>';
    const form = el.querySelector('form');
    const identity = form.querySelector(isVehicle ? '[name="truckNo"]' : '[name="staffName"]');
    if (originalValue) identity.readOnly = true;
    const capacityInput = form.querySelector('[name="capacity"]');
    if (capacityInput) capacityInput.oninput = () => {
      const capacity = num(capacityInput.value), preview = form.querySelector('.vehicle-capacity-preview');
      preview.textContent = capacity > 0 ? fKg(capacity) + ' kg / ' + fM(capacity) + ' MT' : 'KG / MT';
    };
    if (isVehicle) {
      const trailerToggle = form.elements.hasTrailer;
      form.querySelectorAll('[data-trailer-toggle]').forEach((button) => {
        button.onclick = () => {
          const enabled = button.dataset.trailerToggle === 'true';
          trailerToggle.value = String(enabled);
          form.querySelectorAll('[data-trailer-toggle]').forEach((option) => {
            const selected = option.dataset.trailerToggle === String(enabled);
            option.classList.toggle('is-selected', selected);
            option.setAttribute('aria-pressed', String(selected));
          });
          form.querySelector('.settings-trailer-section').hidden = !enabled;
        };
      });
    }
    el.querySelector('.settings-sheet-close').onclick = closeSheet;
    el.querySelector('[data-settings-cancel]').onclick = closeSheet;
    el.onclick = (event) => { if (event.target === el) closeSheet(); };
    form.onsubmit = (event) => {
      event.preventDefault();
      const value = identity.value.trim();
      const normalizedValue = isVehicle ? value.toUpperCase() : value;
      const capacity = isVehicle ? num(form.elements.capacity.value) : 0;
      const error = form.querySelector('.settings-record-error');
      if (!normalizedValue) { error.textContent = isVehicle ? 'Enter a truck number.' : 'Enter a staff name.'; return; }
      if (isVehicle && capacity <= 0) { error.textContent = 'Capacity must be greater than 0 kg.'; return; }
      if (records.some((item) => item !== originalValue && item.toLowerCase() === normalizedValue.toLowerCase())) {
        error.textContent = isVehicle ? 'That vehicle is already listed.' : 'That driver is already listed.';
        return;
      }
      const details = isVehicle ? {
        capacityKg: capacity,
        insurance: { valid: form.elements.insuranceValid.value, due: form.elements.insuranceDue.value },
        permit: { valid: form.elements.permitValid.value, due: form.elements.permitDue.value },
        roadtax: { valid: form.elements.roadtaxValid.value, due: form.elements.roadtaxDue.value },
        puspakom: { valid: form.elements.puspakomValid.value, due: form.elements.puspakomDue.value },
        trailer: {
          enabled: form.elements.hasTrailer.value === 'true',
          number: form.elements.trailerNumber.value.trim().toUpperCase(),
          insurance: form.elements.hasTrailer.value === 'true'
            ? { valid: form.elements.trailerInsuranceValid.value, due: form.elements.trailerInsuranceDue.value }
            : (originalDetails.trailer || {}).insurance || {},
          puspakom: form.elements.hasTrailer.value === 'true'
            ? { valid: form.elements.trailerPuspakomValid.value, due: form.elements.trailerPuspakomDue.value }
            : (originalDetails.trailer || {}).puspakom || {},
          permit: form.elements.hasTrailer.value === 'true'
            ? { valid: form.elements.trailerPermitValid.value, due: form.elements.trailerPermitDue.value }
            : (originalDetails.trailer || {}).permit || {},
          roadtax: form.elements.hasTrailer.value === 'true'
            ? { valid: form.elements.trailerRoadtaxValid.value, due: form.elements.trailerRoadtaxDue.value }
            : (originalDetails.trailer || {}).roadtax || {}
        }
      } : {
        gdl: { valid: form.elements.gdlValid.value, due: form.elements.gdlDue.value },
        license: { valid: form.elements.licenseValid.value, due: form.elements.licenseDue.value }
      };
      const detailMap = isVehicle ? S.settings.vehicleDetails : S.settings.driverDetails;
      let index = -1;
      if (originalValue) {
        index = records.indexOf(originalValue);
        if (index < 0) { error.textContent = 'This record is no longer available. Close and reopen the form.'; return; }
        records[index] = normalizedValue;
        if (originalValue !== normalizedValue) delete detailMap[originalValue];
      } else {
        records.push(normalizedValue);
      }
      detailMap[normalizedValue] = details;
      if (!save()) {
        if (originalValue) {
          records[index] = originalValue;
          delete detailMap[normalizedValue];
          detailMap[originalValue] = originalDetails;
        } else {
          records.pop();
          delete detailMap[normalizedValue];
        }
        return;
      }
      closeSheet();
      render();
      toast((originalValue ? 'Updated ' : 'Added ') + (isVehicle ? 'vehicle' : 'driver'));
    };
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('open')));
  }
  function bindSettingsPage() {
    const view = $('#view'), users = S.settings.users;
    const stockpileForm = view.querySelector('#stockpileForm');
    if (stockpileForm) stockpileForm.onsubmit = (e) => {
      e.preventDefault();
      const form = e.currentTarget, value = form.elements.value.value.trim(), capacity = num(form.elements.capacity.value);
      if (!value) { toast('Enter a stockpile location.'); return; }
      if (capacity <= 0) { toast('Capacity must be greater than 0 MT.'); return; }
      if (stockpiles().some((x) => x.n.toLowerCase() === value.toLowerCase())) { toast('That stockpile is already listed.'); return; }
      stockpiles().push({ n: value, cap: capacity });
      saveSettingsChange('Stockpile location added', () => stockpiles().pop());
    };
    const plantForm = view.querySelector('#plantForm');
    if (plantForm) plantForm.onsubmit = (e) => {
      e.preventDefault();
      const value = e.currentTarget.elements.value.value.trim();
      if (!value) { toast('Enter a plant or manufacturer.'); return; }
      if (plants().some((x) => x.toLowerCase() === value.toLowerCase())) { toast('That plant is already listed.'); return; }
      plants().push(value);
      saveSettingsChange('Plant / manufacturer added', () => plants().pop());
    };
    const userForm = view.querySelector('#userForm');
    if (userForm) userForm.onsubmit = async (e) => {
      e.preventDefault();
      const form = e.currentTarget, email = form.elements.email.value.trim().toLowerCase(), password = form.elements.password.value;
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { toast('Enter a valid email address.'); return; }
      if (password.length < 8) { toast('Password must be at least 8 characters.'); return; }
      if (users.some((user) => user.email === email)) { toast('That email is already listed.'); return; }
      let credentials;
      try { credentials = await passwordHash(password); }
      catch (error) { toast(error.message || 'Could not secure the password.'); return; }
      users.push(Object.assign({ email: email }, credentials));
      saveSettingsChange('Local user saved', () => users.pop());
    };
  }

  /* ========= RENDER ========= */
  const VIEWS = { home: viewHome, kapal: viewKapal, stok: viewStok, hantar: viewHantar, laporan: viewLaporan };
  function positionNavPill() {
    const pill = document.querySelector('#nav .nav-pill'), active = document.querySelector('#nav button.on');
    if (!pill || !active) return;
    if (window.matchMedia('(max-width: 599px)').matches) {
      const diameter = 60;
      pill.style.width = diameter + 'px';
      pill.style.height = diameter + 'px';
      pill.style.transform = 'translateX(' + (active.offsetLeft + active.offsetWidth / 2 - diameter / 2) + 'px)';
      return;
    }
    pill.style.height = '';
    pill.style.width = active.offsetWidth + 'px';
    pill.style.transform = 'translateX(' + active.offsetLeft + 'px)';
  }
  function render() {
    const settingsMode = settingsPage !== null;
    const settingsCategory = SETTINGS_PAGES[settingsPage];
    $('#app').classList.toggle('settings-mode', settingsMode);
    $('#title').textContent = settingsMode ? (settingsCategory ? settingsCategory.title : 'Settings') : TITLES[tab];
    $('#subtitle').textContent = settingsMode
      ? 'Manage workspace settings'
      : new Date().toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    $('#addBtn').hidden = settingsMode || tab === 'home' || tab === 'laporan';
    const notifBtn = $('#notificationIcon');
    notifBtn.hidden = settingsMode || tab !== 'home';
    if (!notifBtn.hidden) notifBtn.removeAttribute('disabled');
    $('#nav').hidden = settingsMode;
    document.querySelectorAll('#nav button').forEach((b) => {
      b.classList.toggle('on', b.dataset.tab === tab);
      if (b.dataset.tab === 'home') {
        const unread = hasUnreadUpdate();
        b.classList.toggle('has-update', unread);
        b.setAttribute('aria-label', unread ? 'Overview, new update' : 'Overview');
      }
    });
    if (!settingsMode) requestAnimationFrame(positionNavPill);
    const main = $('#view'), top = main.scrollTop;
    main.innerHTML = settingsMode ? settingsPageContent() : VIEWS[tab]();
    main.scrollTop = settingsMode ? 0 : top;
    if (settingsMode) bindSettingsPage();
  }

  /* ========= CSV ========= */
  function csv(name, head, rows) {
    const q = (v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    const text = [head].concat(rows).map((r) => r.map(q).join(',')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + text], { type: 'text/csv;charset=utf-8' }));
    a.download = name + '-' + today() + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
    toast('CSV downloaded');
  }

  /* ========= EVENT ========= */
  let navSwitchSeq = 0;
  window.addEventListener('resize', positionNavPill);
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!updateReloadPending) return;
      updateReloadPending = false;
      window.location.reload();
    });
  }
  $('#notificationIcon').addEventListener('click', () => {
    if ($('#sheet').classList.contains('open')) {
      toast('Save or close the open form before refreshing.');
      return;
    }
    const btn = $('#notificationIcon');
    btn.classList.add('is-spinning');
    setTimeout(() => btn.classList.remove('is-spinning'), 700);
    const popup = $('#refreshPopup');
    popup.classList.add('open');
    popup.setAttribute('aria-hidden', 'false');
    // Blur any active element first so iOS does not shift viewport
    if (document.activeElement && document.activeElement !== document.body) {
      document.activeElement.blur();
    }
  });
  $('#refreshPopupCancel').addEventListener('click', (e) => {
    e.preventDefault();
    const popup = $('#refreshPopup');
    popup.classList.remove('open');
    popup.setAttribute('aria-hidden', 'true');
  });
  $('#refreshPopupOk').addEventListener('click', (e) => {
    e.preventDefault();
    $('#refreshPopup').classList.remove('open');
    if (waitingServiceWorker) {
      try { sessionStorage.setItem('tipper_ops_tab', tab); } catch (err) { /* ignore */ }
      updateReloadPending = true;
      $('#notificationIcon').disabled = true;
      waitingServiceWorker.postMessage({ type: 'SKIP_WAITING' });
    } else {
      window.location.reload();
    }
  });
  $('#refreshPopup').addEventListener('click', (e) => {
    if (e.target === $('#refreshPopup')) {
      $('#refreshPopup').classList.remove('open');
      $('#refreshPopup').setAttribute('aria-hidden', 'true');
    }
  });
  $('#nav').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-tab]'); if (!b) return;
    const nextTab = b.dataset.tab;
    if (nextTab === tab) return;
    if (nextTab === 'home') markUpdatesSeen();
    tab = nextTab;
    sessionStorage.setItem('tipper_ops_tab', tab);
    const seq = ++navSwitchSeq;
    const main = $('#view');
    document.querySelectorAll('#nav button').forEach((btn) => btn.classList.toggle('on', btn.dataset.tab === tab));
    positionNavPill();
    main.classList.remove('is-entering');
    main.classList.add('is-leaving');
    setTimeout(() => {
      if (seq !== navSwitchSeq) return;
      main.scrollTop = 0;
      render();
      main.classList.remove('is-leaving');
      main.classList.add('is-entering');
      void main.offsetWidth;
      requestAnimationFrame(() => {
        if (seq === navSwitchSeq) main.classList.remove('is-entering');
      });
    }, 260);
  });
  $('#addBtn').addEventListener('click', () => {
    if ($('#sheet').classList.contains('open')) { closeSheet(); return; }
    if (tab === 'kapal') addVessel();
    else if (tab === 'stok') addDischarge(null);
    else if (tab === 'hantar') addDelivery();
  });
  $('#view').addEventListener('click', (e) => {
    const el = e.target.closest('[data-act], [data-settings-page], [data-settings-add], [data-setting-details], [data-setting-remove], [data-setting-edit]'); if (!el) return;
    e.preventDefault();
    const id = el.dataset.id, act = el.dataset.act;
    if (el.dataset.settingsPage) {
      settingsPage = el.dataset.settingsPage;
      render();
    } else if (el.dataset.settingsAdd) {
      const icon = el.querySelector('span');
      if (icon) {
        icon.classList.remove('is-spinning');
        void icon.offsetWidth;
        icon.classList.add('is-spinning');
        icon.addEventListener('animationend', () => icon.classList.remove('is-spinning'), { once: true });
      }
      openSettingsRecordForm(el.dataset.settingsAdd);
    } else if (act === 'settings-back') {
      if (settingsPage === 'home') settingsPage = null;
      else settingsPage = 'home';
      render();
    } else if (el.hasAttribute('data-setting-details')) {
      const key = el.dataset.settingDetails + '-' + el.dataset.index;
      openSettingsDetail = openSettingsDetail === key ? null : key;
      render();
    } else if (el.hasAttribute('data-setting-edit')) {
      const kind = el.dataset.settingEdit, index = Number(el.dataset.index);
      const items = kind === 'trucks' ? trucks() : drivers();
      const item = items[index];
      if (!item) return;
      openSettingsRecordForm(kind, item);
    } else if (el.hasAttribute('data-setting-remove')) {
      const kind = el.dataset.settingRemove, index = Number(el.dataset.index);
      const items = kind === 'trucks' ? trucks() : kind === 'drivers' ? drivers() : kind === 'stockpiles' ? stockpiles() : kind === 'users' ? S.settings.users : kind === 'plants' ? plants() : null;
      if (!items || !Number.isInteger(index) || index < 0 || index >= items.length) return;
      const item = items[index];
      const location = typeof item === 'string' ? item : (item.n || item.email);
      if (kind === 'stockpiles' && (S.discharges.some((d) => d.pile === location) || S.deliveries.some((d) => d.pile === location))) {
        toast('This stockpile is used by existing records.');
        return;
      }
      if (kind === 'plants' && (S.deliveries.some((d) => d.kilang === location) || S.discharges.some((d) => d.directDelivery === location))) {
        toast('This destination is used by existing records.');
        return;
      }
      const previousDetails = kind === 'trucks' ? S.settings.vehicleDetails[location] : kind === 'drivers' ? S.settings.driverDetails[location] : null;
      items.splice(index, 1);
      if (kind === 'trucks') delete S.settings.vehicleDetails[location];
      if (kind === 'drivers') delete S.settings.driverDetails[location];
      saveSettingsChange('', () => {
        items.splice(index, 0, item);
        if (previousDetails && kind === 'trucks') S.settings.vehicleDetails[location] = previousDetails;
        if (previousDetails && kind === 'drivers') S.settings.driverDetails[location] = previousDetails;
      });
    } else if (act === 'reset') {
      if (!confirm('Delete ALL data? This action cannot be undone.')) return;
      const previous = S;
      S = {
        vessels: [], discharges: [], deliveries: [],
        settings: {
          trucks: DEFAULT_TRUCKS.slice(), drivers: DEFAULT_DRIVERS.slice(),
          stockpiles: PILES.map((pile) => ({ n: pile.n, cap: pile.cap })),
          plants: DEFAULT_PLANTS.slice(), users: [], vehicleDetails: {}, driverDetails: {}
        }
      };
      if (save()) {
        settingsPage = null;
        render();
        toast('All data deleted');
      } else {
        S = previous;
        render();
      }
    } else if (act === 'disc') addDischarge(id);
    else if (act === 'complete') completeVessel(id);
    else if (act === 'ops-disruption') addOpsDisruption(id);
    else if (act === 'toggle-inventory') {
      overviewMetric = overviewMetric === 'stock' ? 'delivery' : 'stock';
      const metric = $('#view .ov-hero-metric b');
      const toggle = $('#view .ov-inventory-icon');
      if (metric && toggle) {
        const isDispatchedView = overviewMetric === 'delivery';
        const piles = stockpiles();
        const totalCapKg = piles.reduce((sum, pile) => sum + (Number(pile.cap) || 0) * 1000, 0);
        const dispatched = dispatchedProgress();
        const inventoryPct = isDispatchedView
          ? dispatched.percent
          : Math.max(0, 100 - Math.round(pct(totalStock(), totalCapKg)));
        const active = S.vessels.filter((vessel) => vStatus(vessel) === 'Discharging').length;
        const activityCount = isDispatchedView ? S.deliveries.length : active;
        metric.textContent = fM(isDispatchedView ? dispatched.quantity : totalStock());
        $('#view .ov-eyebrow').textContent = isDispatchedView ? 'Stockpiles Dispatched' : 'Stockpiles Inventory';
        $('#view .ov-activity-label').textContent = isDispatchedView
          ? activityCount + ' Dispatched'
          : (activityCount ? activityCount + ' discharging' : 'No discharging');
        $('#view .ov-live-dot').classList.toggle('is-on', activityCount > 0);
        $('#view .ov-cap-bar i').style.width = inventoryPct + '%';
        $('#view .ov-capacity-label').textContent = isDispatchedView
          ? inventoryPct + '% remaining to dispatch'
          : inventoryPct + '% capacity balance';
        const label = overviewMetric === 'stock' ? 'Show total deliveries' : 'Show stockpile balance';
        toggle.setAttribute('aria-label', label);
        toggle.setAttribute('title', label);
        toggle.setAttribute('aria-pressed', String(overviewMetric === 'delivery'));
      }
    }
    else if (act === 'toggle-activity') {
      activityHidden = !activityHidden;
      render();
    } else if (act === 'toggle-discharge-records') {
      dischargeRecordsHidden = !dischargeRecordsHidden;
      render();
    } else if (act === 'export-activity') exportActivity();
    else if (act === 'export-discharges') exportDischarges();
    else if (act === 'export-deliveries') exportDeliveries();
    else if (act === 'toggle-vessel') {
      if (hiddenVesselDetails.has(id)) hiddenVesselDetails.delete(id);
      else hiddenVesselDetails.add(id);
      render();
    } else if (act === 'settings') openSettings();
    else if (act === 'logout') {
      sessionStorage.removeItem('tipper_ops_logged_in');
      sessionStorage.removeItem('tipper_ops_tab');
      tab = 'home';
      $('#app').hidden = true; $('#login').hidden = false;
      $('#loginForm').reset(); $('#loginUser').focus();
    }
    else if (act === 'del-delv') {
      if (confirm('Delete this delivery? The stock will be returned to the stockpile.')) { S.deliveries = S.deliveries.filter((x) => x.id !== id); save(); render(); }
    } else if (act === 'del-disc') {
      if (confirm('Delete this discharge record?')) { S.discharges = S.discharges.filter((x) => x.id !== id); save(); render(); }
    } else if (act === 'del-vessel') {
      const rem = S.discharges.filter((x) => x.vesselId === id);
      if (goesNegative(rem)) { toast('Cannot delete: stock from this vessel has already been dispatched.'); return; }
      if (confirm('Delete this vessel and all its discharge records?')) {
        S.vessels = S.vessels.filter((x) => x.id !== id);
        S.discharges = S.discharges.filter((x) => x.vesselId !== id);
        save(); render();
      }
    } else if (act === 'csv-in') {
      csv('discharges', ['Date & time', 'Vessel', 'Destination type', 'Destination', 'Vehicle', 'Driver', 'Shift', 'Port weighbridge (kg)', 'Stockpile weighbridge (kg)', 'Variance (kg)', 'Variance (%)'], S.discharges.map((d) => {
        const v = S.vessels.find((x) => x.id === d.vesselId);
        const port = d.portQty == null ? d.qty : d.portQty, stock = d.stockQty == null ? d.qty : d.stockQty;
        const variance = dischargeVariance(d);
        return [fdt(d.dt), v ? v.name : '', d.destinationType || (d.directDelivery ? 'direct' : 'stockpile'), d.destination || d.directDelivery || d.pile, d.truck, d.driver, d.shift, port, stock, variance, port ? (variance / port * 100).toFixed(4) : 0];
      }));
    } else if (act === 'csv-out') {
      csv('deliveries', ['Date & time', 'DO / Ticket', 'Vehicle', 'Driver', 'Stockpile', 'Destination', 'Stockpile weighbridge (kg)', 'Plant weighbridge (kg)', 'Variance (kg)', 'Load (MT)', 'Status'],
        S.deliveries.map((d) => {
          const stockQty = d.stockQty == null ? d.qty : d.stockQty;
          const plantQty = d.plantQty == null ? d.qty : d.plantQty;
          const variance = d.variance == null ? plantQty - stockQty : d.variance;
          return [d.dt ? fdt(d.dt) : fdate(d.date), d.doNo || '', d.plate, d.driver, d.pile, d.kilang, stockQty, plantQty, variance, stockQty / 1000, d.status];
        }));
    }
  });
  $('#view').addEventListener('keydown', (e) => {
    const row = e.target.closest('.setting-item[data-setting-details]');
    if (!row || e.target !== row || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    row.click();
  });
  $('#view').addEventListener('change', (e) => {
    if (!e.target.matches('[data-report-filter]')) return;
    if (e.target.type === 'date') document.querySelectorAll('.rp-preset').forEach((b) => b.classList.remove('is-active'));
    const vessel = $('#reportVessel').value;
    const from = $('#reportFrom').value;
    const to = $('#reportTo').value;
    const range = reportDateRange(vessel, from, to);
    $('#reportRangeNote').textContent = from || to
      ? 'Showing ' + fdate(range.from) + ' to ' + fdate(range.to)
      : 'Showing the latest 30 days through ' + fdate(range.to);
    $('#reportResults').innerHTML = reportResults(vessel, range.from, range.to);
  });
  $('#view').addEventListener('click', (e) => {
    const presetBtn = e.target.closest('[data-report-preset]');
    if (!presetBtn) return;
    const preset = presetBtn.dataset.reportPreset;
    const vessel = $('#reportVessel').value;
    const defaultRange = reportDateRange(vessel);
    const end = defaultRange.to;
    let start = monthStart(end);
    if (preset === '7d') {
      const d = new Date(Number(end.slice(0, 4)), Number(end.slice(5, 7)) - 1, Number(end.slice(8, 10)));
      d.setDate(d.getDate() - 6);
      start = dayStrFor(d);
    } else if (preset === '30d') {
      $('#reportFrom').value = '';
      $('#reportTo').value = '';
      $('#reportRangeNote').textContent = 'Showing the latest 30 days through ' + fdate(end);
      document.querySelectorAll('.rp-preset').forEach((b) => b.classList.toggle('is-active', b === presetBtn));
      $('#reportResults').innerHTML = reportResults(vessel, defaultRange.from, defaultRange.to);
      return;
    } else if (preset === 'all') {
      const dates = S.discharges.filter((d) => d.vesselId === vessel && d.dt).map((d) => d.dt.slice(0, 10)).sort();
      start = dates[0] || monthStart(end);
    }
    $('#reportFrom').value = start;
    $('#reportTo').value = end;
    $('#reportRangeNote').textContent = 'Showing ' + fdate(start) + ' to ' + fdate(end);
    document.querySelectorAll('.rp-preset').forEach((b) => b.classList.toggle('is-active', b === presetBtn));
    $('#reportResults').innerHTML = reportResults(vessel, start, end);
  });

  $('#view').addEventListener('click', (e) => {
    const card = e.target.closest('[data-vessel-card]');
    if (!card || e.target.closest('button,a,input,select,textarea')) return;
    const id = card.dataset.id;
    if (hiddenVesselDetails.has(id)) hiddenVesselDetails.delete(id);
    else hiddenVesselDetails.add(id);
    render();
  });
  $('#view').addEventListener('keydown', (e) => {
    const card = e.target.closest('[data-vessel-card]');
    if (!card || e.target !== card || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    const id = card.dataset.id;
    if (hiddenVesselDetails.has(id)) hiddenVesselDetails.delete(id);
    else hiddenVesselDetails.add(id);
    render();
  });

  $('#pwToggle').addEventListener('click', () => {
    const pw = $('#loginPassword'), show = pw.type === 'password';
    pw.type = show ? 'text' : 'password';
    $('#pwToggle').setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    $('#pwToggle .eye-off').hidden = show;
    $('#pwToggle .eye-on').hidden = !show;
  });

  $('#loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const user = $('#loginUser').value.trim(), password = $('#loginPassword').value;
    if (!user || !password) { $('#loginError').textContent = 'Enter your email and password to continue.'; return; }
    const account = S.settings.users.find((item) => item.email === user.toLowerCase());
    if (account) {
      try {
        if (!await verifyPassword(password, account)) {
          $('#loginError').textContent = 'Incorrect password.';
          return;
        }
      } catch (error) {
        $('#loginError').textContent = error.message || 'Could not verify this account.';
        return;
      }
    }
    sessionStorage.setItem('tipper_ops_logged_in', 'true');
    tab = 'home';
    sessionStorage.setItem('tipper_ops_tab', 'home');
    $('#loginForm').reset();
    $('#loginError').textContent = '';
    const submitBtn = $('#loginSubmit'), successEl = $('#loginSuccess');
    submitBtn.disabled = true;
    successEl.setAttribute('aria-hidden', 'false');
    successEl.classList.add('open');
    setTimeout(() => {
      successEl.classList.remove('open');
      successEl.setAttribute('aria-hidden', 'true');
      setTimeout(() => {
        submitBtn.disabled = false;
        showApp();
      }, 280);
    }, 1650);
  });

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    if (isMobileDevice() && !isStandalone()) {
      $('#installFeedback').textContent = 'Harborline is ready to install on this device.';
    }
  });
  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    $('#installFeedback').textContent = 'Harborline is installed. Open it from your Home Screen to go straight to login.';
  });

  ['gesturestart', 'gesturechange', 'gestureend'].forEach((ev) => {
    document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
  });
  document.addEventListener('touchstart', (e) => {
    if (e.touches.length > 1) e.preventDefault();
  }, { passive: false });

  S = load();
  normalizeData();
  initializeOnlineGate();
})();
