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

  function initializeOfflineBanner() {
    const banner = $('#offlineBanner');
    if (banner) {
      const updateStatus = () => {
        if (navigator.onLine) {
          banner.classList.remove('show');
          setTimeout(() => { banner.hidden = true; }, 300);
        } else {
          banner.hidden = false;
          void banner.offsetWidth;
          banner.classList.add('show');
        }
      };

      window.addEventListener('online', updateStatus);
      window.addEventListener('offline', updateStatus);

      if (!navigator.onLine) {
        banner.hidden = false;
        banner.classList.add('show');
      }
    }

    if (!pwaGateInitialized) {
      pwaGateInitialized = true;
      initializePwaGate();
    }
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
  const savedTab = sessionStorage.getItem('tipper_ops_tab') || localStorage.getItem('tipper_ops_tab');
  const pageTabs = { overview: 'home', vessels: 'kapal', stockpiles: 'stok', delivery: 'hantar', reports: 'laporan' };
  const currentPageTab = pageTabs[document.body.dataset.page];
  let tab = VALID_TABS.has(currentPageTab) ? currentPageTab : (VALID_TABS.has(savedTab) ? savedTab : 'home');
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
  const loggedIn = () => localStorage.getItem('tipper_ops_logged_in') === 'true' ||
    sessionStorage.getItem('tipper_ops_logged_in') === 'true';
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
