'use strict';
  const PAGE_BY_TAB = { home: 'overview', kapal: 'vessels', stok: 'stockpiles', hantar: 'delivery', laporan: 'reports' };
  const TAB_BY_PAGE = { overview: 'home', vessels: 'kapal', stockpiles: 'stok', delivery: 'hantar', reports: 'laporan' };
  const PAGE_URLS = { overview: 'index.html', vessels: 'vessels.html', stockpiles: 'stockpiles.html', delivery: 'delivery.html', reports: 'reports.html', settings: 'settings.html' };
  let activePage = document.body.dataset.page;
  let pendingPage = activePage;
  let pageTransitionTimer = null;
  let pageTransitionSeq = 0;

  function positionNavPill() {
    const nav = document.querySelector('#nav');
    const pill = nav && nav.querySelector('.nav-pill'), active = nav && nav.querySelector('button.on');
    if (!pill || !active) return;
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
    if (!nav.classList.contains('is-ready')) {
      requestAnimationFrame(() => nav.classList.add('is-ready'));
    }
  }
  function render() {
    const settingsMode = activePage === 'settings';
    const settingsCategory = settingsMode ? SETTINGS_PAGES[settingsPage] : null;
    $('#app').classList.toggle('settings-mode', settingsMode);
    $('#title').textContent = settingsMode ? (settingsCategory ? settingsCategory.title : 'Settings') : TITLES[tab];
    document.title = 'Harborline | ' + (settingsMode ? (settingsCategory ? settingsCategory.title : 'Settings') : TITLES[tab]);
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
    const pageRenderer = window.harborlinePageRenderers[activePage];
    if (typeof pageRenderer !== 'function') throw new Error('The ' + activePage + ' page is unavailable.');
    main.innerHTML = pageRenderer();
    main.scrollTop = settingsMode ? 0 : top;
    if (settingsMode) bindSettingsPage();
  }

  function navigateToPage(nextPage, options) {
    const settings = options || {};
    if (!PAGE_URLS[nextPage] || !window.harborlinePageRenderers[nextPage] || nextPage === pendingPage) return;
    const sequence = ++pageTransitionSeq;
    if (pageTransitionTimer !== null) window.clearTimeout(pageTransitionTimer);
    const view = $('#view');
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    pendingPage = nextPage;
    const commit = () => {
      if (sequence !== pageTransitionSeq) return;
      activePage = nextPage;
      pendingPage = nextPage;
      document.body.dataset.page = nextPage;
      if (TAB_BY_PAGE[nextPage]) {
        tab = TAB_BY_PAGE[nextPage];
        sessionStorage.setItem('tipper_ops_tab', tab);
        localStorage.setItem('tipper_ops_tab', tab);
      }
      if (!settings.fromHistory) {
        const method = settings.replaceHistory ? 'replaceState' : 'pushState';
        window.history[method]({ page: nextPage }, '', PAGE_URLS[nextPage]);
      }
      view.classList.remove('is-leaving');
      if (!reducedMotion) view.classList.add('is-entering');
      render();
      view.scrollTop = 0;
      if (!reducedMotion) requestAnimationFrame(() => requestAnimationFrame(() => view.classList.remove('is-entering')));
      pageTransitionTimer = null;
    };

    view.classList.remove('is-entering');
    if (reducedMotion) {
      commit();
      return;
    }
    view.classList.add('is-leaving');
    pageTransitionTimer = window.setTimeout(commit, 120);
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
  window.addEventListener('resize', positionNavPill);
  window.addEventListener('popstate', () => {
    const file = window.location.pathname.split('/').pop();
    const page = Object.keys(PAGE_URLS).find((key) => PAGE_URLS[key] === file);
    if (!page || page === pendingPage) return;
    navigateToPage(page, { fromHistory: true });
  });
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
    if (!btn.classList.contains('is-spinning')) {
      btn.classList.add('is-spinning');
      const icon = btn.querySelector('.refresh-icon-svg');
      if (icon) icon.addEventListener('animationend', () => btn.classList.remove('is-spinning'), { once: true });
      setTimeout(() => btn.classList.remove('is-spinning'), 800);
    }
    const popup = $('#refreshPopup');
    popup.classList.add('open');
    popup.setAttribute('aria-hidden', 'false');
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
    if (nextTab === tab && PAGE_BY_TAB[nextTab] === pendingPage) return;
    if (nextTab === 'home') markUpdatesSeen();
    document.querySelectorAll('#nav button[data-tab]').forEach((button) => {
      button.classList.toggle('on', button === b);
    });
    requestAnimationFrame(positionNavPill);
    navigateToPage(PAGE_BY_TAB[nextTab]);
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
      if (settingsPage === 'home') {
        navigateToPage(PAGE_BY_TAB[tab] || 'overview');
      } else {
        settingsPage = 'home';
        render();
      }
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
        settingsPage = 'home';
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
    } else if (act === 'settings') {
      navigateToPage('settings');
    }
    else if (act === 'logout') {
      sessionStorage.removeItem('tipper_ops_logged_in');
      sessionStorage.removeItem('tipper_ops_tab');
      localStorage.removeItem('tipper_ops_logged_in');
      localStorage.removeItem('tipper_ops_tab');
      window.location.href = 'index.html';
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
    localStorage.setItem('tipper_ops_logged_in', 'true');
    sessionStorage.setItem('tipper_ops_logged_in', 'true');
    tab = 'home';
    sessionStorage.setItem('tipper_ops_tab', 'home');
    localStorage.setItem('tipper_ops_tab', 'home');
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
  initializeOfflineBanner();
