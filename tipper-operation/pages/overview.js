'use strict';
tab = 'home';
sessionStorage.setItem('tipper_ops_tab', tab);
localStorage.setItem('tipper_ops_tab', tab);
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
          return '<div class="ov-pile"><img class="ov-pile-image" src="stockpile-containers.jpeg" alt="" loading="eager"><div class="ov-pile-content"><div class="ov-pile-top"><h3>' + esc(p.n) + '</h3><span class="pill ' + pillCls + '">' + Math.round(w) + '% full</span></div>' +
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

function renderPage() { return viewHome(); }
