'use strict';
settingsPage = 'home';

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
function renderPage() { return settingsPageContent(); }