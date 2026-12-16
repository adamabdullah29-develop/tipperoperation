'use strict';

(() => {
  const STORAGE_KEY = 'poreia_safety_compliance_records_v1';
  const landing = document.getElementById('landing');
  const app = document.getElementById('safetyApp');
  const installButton = document.getElementById('installNow');
  const installFeedback = document.getElementById('installFeedback');
  const dialog = document.getElementById('recordDialog');
  const form = document.getElementById('recordForm');
  const fields = document.getElementById('recordFields');
  let installPrompt = null;

  const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  const isMobile = () => /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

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

  function renderRecords() {
    const records = readRecords().sort((first, second) => second.createdAt.localeCompare(first.createdAt));
    const inspections = records.filter((record) => record.type === 'inspection');
    const incidents = records.filter((record) => record.type === 'incident');
    const followUps = inspections.filter((record) => record.result === 'Follow-up needed');
    document.getElementById('inspectionCount').textContent = String(inspections.length);
    document.getElementById('incidentCount').textContent = String(incidents.length);
    document.getElementById('followUpCount').textContent = String(followUps.length);
    document.getElementById('recordTotal').textContent = records.length + (records.length === 1 ? ' record' : ' records');

    const list = document.getElementById('recordsList');
    list.replaceChildren();
    if (!records.length) {
      const empty = document.createElement('p');
      empty.className = 'empty-state';
      empty.textContent = 'No safety records yet. Start with an inspection or report an incident.';
      list.append(empty);
      return;
    }

    records.slice(0, 20).forEach((record) => {
      const item = document.createElement('article');
      item.className = 'record-item';
      const icon = document.createElement('span');
      icon.className = 'record-icon' + (record.type === 'incident' ? ' incident' : '');
      icon.setAttribute('aria-hidden', 'true');
      icon.textContent = record.type === 'incident' ? '!' : '✓';
      const details = document.createElement('div');
      const title = document.createElement('h3');
      title.textContent = record.type === 'incident' ? 'Incident · ' + record.site : 'Inspection · ' + record.site;
      const summary = document.createElement('p');
      summary.textContent = record.type === 'incident' ? record.severity + ' · ' + record.summary : record.result + (record.summary ? ' · ' + record.summary : '');
      details.append(title, summary);
      const time = document.createElement('time');
      time.dateTime = record.createdAt;
      time.textContent = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(record.createdAt));
      item.append(icon, details, time);
      list.append(item);
    });
  }

  function openRecord(type) {
    const inspection = type === 'inspection';
    document.getElementById('dialogTitle').textContent = inspection ? 'New inspection' : 'Report incident';
    fields.innerHTML = inspection
      ? '<label>Area or equipment<input name="site" maxlength="80" autocomplete="off" placeholder="e.g. Loading bay" required></label><label>Inspection result<select name="result" required><option value="Clear">Clear</option><option value="Follow-up needed">Follow-up needed</option><option value="Unsafe condition">Unsafe condition</option></select></label><label>Notes<textarea name="summary" maxlength="500" placeholder="Record findings or actions taken"></textarea></label>'
      : '<label>Area or location<input name="site" maxlength="80" autocomplete="off" placeholder="e.g. Loading bay" required></label><label>Severity<select name="severity" required><option value="Low">Low</option><option value="Medium">Medium</option><option value="High">High</option></select></label><label>What happened?<textarea name="summary" maxlength="500" placeholder="Describe the incident briefly" required></textarea></label>';
    form.dataset.recordType = type;
    form.reset();
    dialog.showModal();
    fields.querySelector('input').focus();
  }

  document.querySelectorAll('[data-record-type]').forEach((button) => {
    button.addEventListener('click', () => openRecord(button.dataset.recordType));
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const values = new FormData(form);
    const record = {
      id: self.crypto && crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
      type: form.dataset.recordType,
      site: String(values.get('site') || '').trim(),
      summary: String(values.get('summary') || '').trim(),
      result: String(values.get('result') || ''),
      severity: String(values.get('severity') || ''),
      createdAt: new Date().toISOString()
    };
    const records = readRecords();
    records.push(record);
    try {
      saveRecords(records);
      renderRecords();
      dialog.close();
    } catch (error) {
      installFeedback.textContent = 'This browser could not save the record on this device.';
    }
  });
  document.getElementById('closeDialog').addEventListener('click', () => dialog.close());
  document.getElementById('cancelRecord').addEventListener('click', () => dialog.close());

  function showApp(preview) {
    landing.hidden = true;
    app.hidden = false;
    document.getElementById('backToLanding').hidden = !preview;
    renderRecords();
    window.scrollTo(0, 0);
  }
  function showLanding() {
    app.hidden = true;
    landing.hidden = false;
    window.scrollTo(0, 0);
  }
  document.getElementById('openPreview').addEventListener('click', () => showApp(true));
  document.getElementById('backToLanding').addEventListener('click', showLanding);
  if (isStandalone()) showApp(false);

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
})();
