'use strict';
tab = 'hantar';
sessionStorage.setItem('tipper_ops_tab', tab);
localStorage.setItem('tipper_ops_tab', tab);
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

function renderPage() { return viewHantar(); }
