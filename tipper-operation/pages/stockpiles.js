'use strict';
tab = 'stok';
sessionStorage.setItem('tipper_ops_tab', tab);
localStorage.setItem('tipper_ops_tab', tab);
function pileCard(p, compact) {
  const stock = pileStock(p.n), cap = p.cap * 1000, w = pct(stock, cap);
  const pillCls = w > 85 ? 'wait' : w > 60 ? 'done' : 'go';
  return '<div class="st-pile"><div class="vs-head"><div class="vs-title"><span class="pg-ico is-gold"><svg viewBox="0 0 24 24"><path d="M2 20L9 7l4 7 3-4 6 10z"/></svg></span><div><h3>' + esc(p.n) + '</h3><div class="meta">Capacity ' + fM(cap) + ' MT</div></div></div><span class="pill ' + pillCls + '">' + Math.round(w) + '% full</span></div>' +
    '<div class="bar' + (w > 85 ? ' warn' : '') + '"><i style="width:' + w + '%"></i></div>' +
    '<div class="st-grid"><div class="st-cell"><span>Current stock</span><b>' + fM(stock) + ' MT</b></div><div class="st-cell"><span>Capacity</span><b>' + fM(cap) + ' MT</b></div>' +
    (compact ? '' : '<div class="st-cell"><span>Received</span><b>' + fM(pileIn(p.n)) + ' MT</b></div><div class="st-cell"><span>Dispatched</span><b>' + fM(pileOut(p.n)) + ' MT</b></div>') + '</div></div>';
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

function renderPage() { return viewStok(); }
