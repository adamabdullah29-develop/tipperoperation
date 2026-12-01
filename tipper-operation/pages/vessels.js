'use strict';
tab = 'kapal';
sessionStorage.setItem('tipper_ops_tab', tab);
localStorage.setItem('tipper_ops_tab', tab);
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

function renderPage() { return viewKapal(); }
