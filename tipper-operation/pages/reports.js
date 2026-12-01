'use strict';
tab = 'laporan';
sessionStorage.setItem('tipper_ops_tab', tab);
localStorage.setItem('tipper_ops_tab', tab);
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

function renderPage() { return viewLaporan(); }
