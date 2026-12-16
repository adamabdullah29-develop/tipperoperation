'use strict';

(() => {
  const STORAGE_KEY = 'poreia_safety_compliance_records_v1';
  const AUTH_KEY = 'poreia_safety_compliance_logged_in';
  const landing = document.getElementById('landing');
  const login = document.getElementById('login');
  const app = document.getElementById('safetyApp');
  const installButton = document.getElementById('installNow');
  const installFeedback = document.getElementById('installFeedback');
  const dialog = document.getElementById('recordDialog');
  const form = document.getElementById('recordForm');
  const fields = document.getElementById('recordFields');
  const pageView = document.getElementById('pageView');
  const bottomNav = document.getElementById('bottomNav');
  const loginForm = document.getElementById('loginForm');
  const appStylePaths = [
    '../tipper-operation/style.css',
    '../tipper-operation/pages/overview.css',
    '../tipper-operation/pages/vessels.css',
    '../tipper-operation/pages/stockpiles.css',
    '../tipper-operation/pages/delivery.css',
    '../tipper-operation/pages/reports.css',
    '../tipper-operation/pages/settings.css',
    '../tipper-operation/styles/operations.css',
    '../tipper-operation/styles/responsive.css',
    './app-overrides.css'
  ];
  let installPrompt = null;
  let activeTab = 'overview';
  let appStylesPromise = null;

  const tabs = {
    overview: { title: 'Overview', subtitle: 'Safety activity at a glance.' },
    inspections: { title: 'Inspections', subtitle: 'Record checks and site findings.' },
    incidents: { title: 'Incidents', subtitle: 'Capture and review safety incidents.' },
    actions: { title: 'Actions', subtitle: 'Keep corrective actions moving.' },
    reports: { title: 'Reports', subtitle: 'Review and export safety activity.' }
  };
  const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  const isMobile = () => /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isLoggedIn = () => localStorage.getItem(AUTH_KEY) === 'true' || sessionStorage.getItem(AUTH_KEY) === 'true';

  function loadAppStyles() {
    if (appStylesPromise) return appStylesPromise;
    appStylesPromise = Promise.all(appStylePaths.map((href) => new Promise((resolve, reject) => {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = href;
      link.dataset.safetyAppStyle = 'true';
      link.onload = resolve;
      link.onerror = () => reject(new Error('Could not load the shared Harborline app design.'));
      document.head.append(link);
    })));
    return appStylesPromise;
  }

  function unloadAppStyles() {
    document.querySelectorAll('link[data-safety-app-style]').forEach((link) => link.remove());
    appStylesPromise = null;
  }

  function positionNavPill() {
    const active = bottomNav.querySelector('button.on');
    const pill = bottomNav.querySelector('.nav-pill');
    if (!active || !pill) return;
    if (window.matchMedia('(max-width: 599px)').matches) {
      const diameter = 60;
      pill.style.width = diameter + 'px';
      pill.style.height = diameter + 'px';
      pill.style.transform = 'translateX(' + (active.offsetLeft + active.offsetWidth / 2 - diameter / 2) + 'px)';
    } else {
      pill.style.height = '';
      pill.style.width = active.offsetWidth + 'px';
      pill.style.transform = 'translateX(' + active.offsetLeft + 'px)';
    }
    if (!bottomNav.classList.contains('is-ready')) {
      requestAnimationFrame(() => bottomNav.classList.add('is-ready'));
    }
  }

  function readRecords() {
    try {
      const records = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      return Array.isArray(records) ? records : [];
    } catch (error) {
      return [];
    }
  }

  function saveRecords(records) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, (character) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[character]);
  }

  function formatDate(value) {
    if (!value) return 'No date';
    const date = new Date(value + (value.length === 10 ? 'T12:00:00' : ''));
    return Number.isNaN(date.getTime()) ? 'No date' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date);
  }

  function sortedRecords(records) {
    return records.slice().sort((first, second) => new Date(second.createdAt) - new Date(first.createdAt));
  }

  function recordCard(record) {
    const isIncident = record.type === 'incident';
    const isAction = record.type === 'action';
    const title = isAction ? record.title : (isIncident ? 'Incident' : 'Inspection') + ' · ' + record.site;
    const status = isAction ? record.status : (isIncident ? record.severity : record.result);
    const detail = [record.summary, record.owner ? 'Owner: ' + record.owner : '', record.dueDate ? 'Due: ' + formatDate(record.dueDate) : formatDate(record.createdAt)]
      .filter(Boolean).join(' · ');
    const pillClass = isAction ? (record.status === 'Closed' ? 'go' : 'done') : (isIncident || record.result !== 'Clear' ? 'wait' : 'go');
    const completeButton = isAction && record.status !== 'Closed'
      ? '<button class="btn ghost safety-complete" type="button" data-close-action="' + escapeHtml(record.id) + '">Done</button>' : '';
    return '<div class="item safety-record"><div class="safety-record-copy"><strong>' + escapeHtml(title) + '</strong><small>' + escapeHtml(detail) + '</small></div>' +
      '<div class="safety-record-controls"><span class="pill ' + pillClass + '">' + escapeHtml(status) + '</span>' + completeButton + '</div></div>';
  }

  function recordList(records, emptyTitle, emptyText) {
    if (!records.length) return '<div class="empty"><strong>' + escapeHtml(emptyTitle) + '</strong>' + escapeHtml(emptyText) + '</div>';
    return '<div class="card safety-record-list">' + sortedRecords(records).map(recordCard).join('') + '</div>';
  }

  function sectionHeader(kicker, title, count) {
    return '<div class="section-heading"><h2>' + escapeHtml(title) + '</h2><span class="ov-count">' + escapeHtml(kicker) + ' · ' + count + '</span></div>';
  }

  function renderOverview(records) {
    const inspections = records.filter((record) => record.type === 'inspection');
    const incidents = records.filter((record) => record.type === 'incident');
    const openActions = records.filter((record) => record.type === 'action' && record.status !== 'Closed');
    const needsFollowUp = inspections.filter((record) => record.result !== 'Clear');
    const recent = sortedRecords(records).slice(0, 5);
    const completedActions = records.filter((record) => record.type === 'action' && record.status === 'Closed');
    return '<div class="ov-page"><div class="ov-hero"><div class="ov-hero-top"><span class="ov-eyebrow">WORKPLACE SAFETY</span><span class="ov-live-pill"><i class="ov-live-dot is-on"></i><span>Safety overview</span></span></div>' +
      '<div class="ov-hero-metric"><b>' + records.length + '</b><span>RECORDS</span></div><div class="ov-cap-bar"><i style="width:' + (records.length ? 100 : 0) + '%"></i></div>' +
      '<div class="ov-hero-foot"><span>Inspections, incidents and actions</span><span>On this device</span></div></div>' +
      '<div class="ov-stats"><div class="ov-stat"><div class="ov-stat-head"><span>Inspections</span><span class="ov-stat-ico is-teal"><svg viewBox="0 0 24 24"><path d="M8 4h8l2 2h3v15H3V6h3zM8 12l2.5 2.5L16 9"/></svg></span></div><b>' + inspections.length + '</b></div>' +
      '<div class="ov-stat"><div class="ov-stat-head"><span>Incidents</span><span class="ov-stat-ico is-wait"><svg viewBox="0 0 24 24"><path d="M12 3 2.8 20h18.4L12 3zM12 9v5M12 17.5v.1"/></svg></span></div><b>' + incidents.length + '</b></div>' +
      '<div class="ov-stat"><div class="ov-stat-head"><span>Follow-up</span><span class="ov-stat-ico is-gold"><svg viewBox="0 0 24 24"><path d="M4 5h16M4 12h16M4 19h10"/></svg></span></div><b>' + (openActions.length + needsFollowUp.length) + '</b></div>' +
      '<div class="ov-stat"><div class="ov-stat-head"><span>Actions closed</span><span class="ov-stat-ico is-navy"><svg viewBox="0 0 24 24"><path d="m5 12 4 4L19 6"/></svg></span></div><b>' + completedActions.length + '</b></div></div>' +
      '<section><div class="ov-sec-head"><h2>Recent safety activity</h2><span class="ov-count">' + recent.length + ' records</span></div>' +
      (recent.length ? '<div class="ov-feed">' + recent.map((record) => {
        const isIncident = record.type === 'incident';
        const title = record.type === 'action' ? record.title : (isIncident ? 'Incident · ' : 'Inspection · ') + record.site;
        const status = record.type === 'action' ? record.status : isIncident ? record.severity : record.result;
        const meta = record.summary || (record.owner ? 'Owner: ' + record.owner : formatDate(record.createdAt));
        return '<div class="ov-feed-item"><span class="ov-feed-ico ' + (isIncident ? 'is-out' : 'is-in') + '"><svg viewBox="0 0 24 24"><path d="' + (isIncident ? 'M12 3 2.8 20h18.4L12 3zM12 9v5M12 17.5v.1' : 'M5 12l4 4L19 6') + '"/></svg></span><div class="ov-feed-info"><strong>' + escapeHtml(title) + '</strong><small>' + escapeHtml(meta) + '</small></div><b class="ov-feed-amt">' + escapeHtml(status) + '</b></div>';
      }).join('') + '</div>' : '<div class="empty"><strong>No activity yet</strong>Add a safety record to get started.</div>') + '</section>' +
      '<p class="local-data-note">Demo records are saved on this device only.</p></div>';
  }

  function renderInspections(records) {
    const inspections = records.filter((record) => record.type === 'inspection');
    return '<section>' + sectionHeader('FIELD CHECKS', 'Inspections', inspections.length + ' total') +
      '<div class="actions"><button class="btn primary" type="button" data-record-type="inspection">New inspection</button></div>' +
      recordList(inspections, 'No inspections recorded', 'Use New inspection to record a workplace or equipment check.') + '</section>';
  }

  function renderIncidents(records) {
    const incidents = records.filter((record) => record.type === 'incident');
    return '<section>' + sectionHeader('REPORTING', 'Incidents', incidents.length + ' total') +
      '<div class="actions"><button class="btn primary" type="button" data-record-type="incident">Report incident</button></div>' +
      recordList(incidents, 'No incidents reported', 'Incident reports added here stay available for review.') + '</section>';
  }

  function renderActions(records) {
    const actions = records.filter((record) => record.type === 'action');
    const open = actions.filter((record) => record.status !== 'Closed');
    return '<section>' + sectionHeader('FOLLOW-UP', 'Corrective actions', open.length + ' open') +
      '<div class="actions"><button class="btn primary" type="button" data-record-type="action">Add corrective action</button></div>' +
      recordList(actions, 'No corrective actions', 'Create an action to assign follow-up work and due dates.') + '</section>';
  }

  function renderReports(records) {
    const inspections = records.filter((record) => record.type === 'inspection');
    const incidents = records.filter((record) => record.type === 'incident');
    const actions = records.filter((record) => record.type === 'action');
    const closed = actions.filter((record) => record.status === 'Closed').length;
    const rate = actions.length ? Math.round((closed / actions.length) * 100) : 0;
    return '<div class="rp-page"><div class="rp-hero"><div class="rp-hero-top"><div><span class="rp-eyebrow">SAFETY SUMMARY</span><h3>Safety reports</h3><p class="rp-period">' + records.length + ' total records</p></div></div>' +
      '<div class="rp-kpis"><div class="rp-kpi"><span>Inspections</span><b>' + inspections.length + '</b></div><div class="rp-kpi"><span>Incidents</span><b>' + incidents.length + '</b></div>' +
      '<div class="rp-kpi"><span>Corrective actions</span><b>' + actions.length + '</b></div><div class="rp-kpi"><span>Actions closed</span><b>' + rate + '%</b></div></div></div>' +
      '<section class="rp-section"><h2>Export records</h2><button class="rp-tile is-primary" id="exportReport" type="button"><span class="rp-tile-ico"><svg viewBox="0 0 24 24"><path d="M12 3v12m0 0 4-4m-4 4-4-4M5 17v4h14v-4"/></svg></span><strong>Export CSV</strong><small>Download all records on this device</small></button></section>' +
      '<p class="export-copy">Exports include the Safety Compliance records stored on this device.</p></div>';
  }

  function renderPage() {
    const records = readRecords();
    document.getElementById('pageTitle').textContent = tabs[activeTab].title;
    document.getElementById('pageSubtitle').textContent = tabs[activeTab].subtitle;
    const renderer = {
      overview: renderOverview,
      inspections: renderInspections,
      incidents: renderIncidents,
      actions: renderActions,
      reports: renderReports
    }[activeTab];
    pageView.innerHTML = renderer(records);
    bottomNav.querySelectorAll('button[data-tab]').forEach((button) => {
      const selected = button.dataset.tab === activeTab;
      button.classList.toggle('on', selected);
      if (selected) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    });
    requestAnimationFrame(positionNavPill);
  }

  function showToast(message) {
    const toast = document.getElementById('appToast');
    toast.textContent = message;
    toast.classList.add('show');
    window.clearTimeout(showToast.timer);
    showToast.timer = window.setTimeout(() => toast.classList.remove('show'), 2400);
  }

  async function showApp() {
    await loadAppStyles();
    landing.hidden = true;
    login.hidden = true;
    app.hidden = false;
    activeTab = 'overview';
    renderPage();
    window.scrollTo(0, 0);
  }

  async function showLogin() {
    await loadAppStyles();
    const success = document.getElementById('loginSuccess');
    success.hidden = true;
    success.classList.remove('open');
    success.setAttribute('aria-hidden', 'true');
    landing.hidden = true;
    app.hidden = true;
    login.hidden = false;
    loginForm.reset();
    document.getElementById('loginError').textContent = '';
    window.scrollTo(0, 0);
  }

  function showLanding() {
    const success = document.getElementById('loginSuccess');
    success.hidden = true;
    success.classList.remove('open');
    success.setAttribute('aria-hidden', 'true');
    login.hidden = true;
    app.hidden = true;
    unloadAppStyles();
    landing.hidden = false;
    window.scrollTo(0, 0);
  }

  function openRecord(type) {
    const templates = {
      inspection: {
        title: 'New inspection',
        fields: '<label>Area or equipment<input name="site" maxlength="80" autocomplete="off" placeholder="e.g. Loading bay" required></label><label>Inspection result<select name="result" required><option value="Clear">Clear</option><option value="Follow-up needed">Follow-up needed</option><option value="Unsafe condition">Unsafe condition</option></select></label><label>Notes<textarea name="summary" maxlength="500" placeholder="Record findings or actions taken"></textarea></label>'
      },
      incident: {
        title: 'Report incident',
        fields: '<label>Area or location<input name="site" maxlength="80" autocomplete="off" placeholder="e.g. Loading bay" required></label><label>Severity<select name="severity" required><option value="Low">Low</option><option value="Medium">Medium</option><option value="High">High</option></select></label><label>What happened?<textarea name="summary" maxlength="500" placeholder="Describe the incident briefly" required></textarea></label>'
      },
      action: {
        title: 'Add corrective action',
        fields: '<label>Action<input name="title" maxlength="100" autocomplete="off" placeholder="e.g. Clear emergency exit" required></label><label>Area or location<input name="site" maxlength="80" autocomplete="off" placeholder="e.g. Loading bay" required></label><label>Assigned to<input name="owner" maxlength="80" autocomplete="off" placeholder="Team member"></label><label>Due date<input name="dueDate" type="date"></label><label>Status<select name="status" required><option value="Open">Open</option><option value="In progress">In progress</option><option value="Closed">Closed</option></select></label><label>Notes<textarea name="summary" maxlength="500" placeholder="Add context or next steps"></textarea></label>'
      }
    };
    document.getElementById('dialogTitle').textContent = templates[type].title;
    fields.innerHTML = templates[type].fields;
    form.dataset.recordType = type;
    form.reset();
    dialog.showModal();
    fields.querySelector('input').focus();
  }

  function downloadReport() {
    const records = sortedRecords(readRecords());
    const headers = ['Type', 'Title', 'Area', 'Status', 'Owner', 'Due date', 'Notes', 'Created'];
    const quote = (value) => '"' + String(value == null ? '' : value).replace(/"/g, '""') + '"';
    const lines = [headers].concat(records.map((record) => [
      record.type, record.title || '', record.site || '', record.status || record.result || record.severity || '',
      record.owner || '', record.dueDate || '', record.summary || '', record.createdAt || ''
    ])).map((row) => row.map(quote).join(',')).join('\r\n');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob(['\ufeff' + lines], { type: 'text/csv;charset=utf-8' }));
    link.download = 'safety-compliance-report.csv';
    link.click();
    URL.revokeObjectURL(link.href);
  }

  document.getElementById('openPreview').addEventListener('click', () => {
    if (isLoggedIn()) showApp();
    else showLogin();
  });
  document.getElementById('logoutBtn').addEventListener('click', () => {
    localStorage.removeItem(AUTH_KEY);
    sessionStorage.removeItem(AUTH_KEY);
    if (isStandalone()) showLogin();
    else showLanding();
  });
  document.getElementById('pwToggle').addEventListener('click', () => {
    const password = document.getElementById('loginPassword');
    const show = password.type === 'password';
    password.type = show ? 'text' : 'password';
    document.getElementById('pwToggle').setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    document.querySelector('.eye-off').hidden = show;
    document.querySelector('.eye-on').hidden = !show;
  });
  loginForm.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!loginForm.reportValidity()) return;
    const submit = document.getElementById('loginSubmit');
    const success = document.getElementById('loginSuccess');
    try {
      localStorage.setItem(AUTH_KEY, 'true');
      sessionStorage.setItem(AUTH_KEY, 'true');
    } catch (error) {
      document.getElementById('loginError').textContent = 'Could not save your demo session in this browser.';
      return;
    }
    submit.disabled = true;
    success.hidden = false;
    success.setAttribute('aria-hidden', 'false');
    success.classList.add('open');
    window.setTimeout(() => {
      success.classList.remove('open');
      success.setAttribute('aria-hidden', 'true');
      success.hidden = true;
      submit.disabled = false;
      showApp();
    }, 850);
  });

  bottomNav.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-tab]');
    if (!button) return;
    activeTab = button.dataset.tab;
    renderPage();
  });
  window.addEventListener('resize', () => {
    if (!app.hidden) renderPage();
  });
  document.getElementById('quickAdd').addEventListener('click', () => {
    openRecord(activeTab === 'incidents' ? 'incident' : activeTab === 'actions' ? 'action' : 'inspection');
  });
  pageView.addEventListener('click', (event) => {
    const addButton = event.target.closest('[data-record-type]');
    if (addButton) {
      openRecord(addButton.dataset.recordType);
      return;
    }
    const closeButton = event.target.closest('[data-close-action]');
    if (closeButton) {
      const records = readRecords();
      const record = records.find((item) => item.id === closeButton.dataset.closeAction && item.type === 'action');
      if (!record) return;
      record.status = 'Closed';
      try {
        saveRecords(records);
        renderPage();
        showToast('Corrective action marked complete.');
      } catch (error) {
        showToast('Could not update this action on the device.');
      }
      return;
    }
    if (event.target.closest('#exportReport')) downloadReport();
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const values = new FormData(form);
    const record = {
      id: self.crypto && crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
      type: form.dataset.recordType,
      title: String(values.get('title') || '').trim(),
      site: String(values.get('site') || '').trim(),
      owner: String(values.get('owner') || '').trim(),
      dueDate: String(values.get('dueDate') || ''),
      result: String(values.get('result') || ''),
      severity: String(values.get('severity') || ''),
      status: String(values.get('status') || ''),
      summary: String(values.get('summary') || '').trim(),
      createdAt: new Date().toISOString()
    };
    const records = readRecords();
    records.push(record);
    try {
      saveRecords(records);
      dialog.close();
      renderPage();
      showToast('Safety record saved.');
    } catch (error) {
      showToast('This browser could not save the record on this device.');
    }
  });
  document.getElementById('closeDialog').addEventListener('click', () => dialog.close());
  document.getElementById('cancelRecord').addEventListener('click', () => dialog.close());

  function showInstallSteps() {
    const title = document.getElementById('installGuideTitle');
    const steps = document.getElementById('installSteps');
    const ios = /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (ios) {
      title.textContent = 'Install on iPhone or iPad';
      steps.innerHTML = '<li>Open this page in Safari.</li><li>Tap the Share button.</li><li>Choose <strong>Add to Home Screen</strong>, then confirm.</li><li>Open Safety Compliance from its new Home Screen icon.</li>';
    } else {
      title.textContent = 'Add Safety Compliance to your Home Screen';
      steps.innerHTML = '<li>Open this page in Chrome on your phone or tablet.</li><li>Tap <strong>Install app</strong> or <strong>Add to Home Screen</strong>.</li><li>Confirm the installation.</li><li>Open the app from its new Home Screen icon.</li>';
    }
  }
  showInstallSteps();

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    installPrompt = event;
  });
  installButton.addEventListener('click', async () => {
    if (!isMobile()) {
      installFeedback.textContent = 'Open this page on a phone or tablet to install Safety Compliance.';
      return;
    }
    if (isStandalone()) {
      installFeedback.textContent = 'Safety Compliance is already open as an app.';
      return;
    }
    if (!installPrompt) {
      installFeedback.textContent = 'Use your browser menu to add Safety Compliance to your Home Screen.';
      return;
    }
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    installPrompt = null;
    installFeedback.textContent = choice.outcome === 'accepted'
      ? 'Safety Compliance is installing. Open it from your Home Screen when ready.'
      : 'Installation was not completed. You can add the app from your browser menu.';
  });

  if ('serviceWorker' in navigator && window.isSecureContext) {
    navigator.serviceWorker.register('./service-worker.js').catch(() => {
      installFeedback.textContent = 'Offline support could not start. Check the secure HTTPS deployment.';
    });
  }

  if (isStandalone()) {
    if (isLoggedIn()) showApp();
    else showLogin();
  }
})();
