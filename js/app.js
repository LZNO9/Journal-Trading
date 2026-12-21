// Aplicación principal del journal.
let state = Store.load();
const $ = id => document.getElementById(id);
const TAGS = ['FOMO', 'Revancha', 'Mover stop', 'Sobreoperar', 'Sin plan', 'Tamaño excesivo', 'Salir antes', 'No dejar correr'];
const money = v => (v >= 0 ? '+' : '') + v.toFixed(2) + ' ' + state.settings.currency;
const cls = v => v > 0 ? 'pos' : v < 0 ? 'neg' : '';
const dayKey = iso => iso.slice(0, 10);
const today = () => new Date().toISOString().slice(0, 10);

// --- Navegación ---
$('tabs').addEventListener('click', e => {
  const btn = e.target.closest('button[data-view]'); if (!btn) return;
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('active', b === btn));
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('hidden', v.id !== 'view-' + btn.dataset.view));
  render();
  if (btn.dataset.view === 'montecarlo') runMontecarlo();
});

// --- Importación CSV con mapeo y vista previa ---
let pending = null;
$('fileInput').addEventListener('change', async e => {
  const file = e.target.files[0]; if (!file) return;
  const text = await file.text();
  const { headers, rows } = Importer.parseCSV(text);
  if (!headers.length) { $('importMsg').textContent = 'Archivo vacío o no válido.'; return; }
  const map = Importer.detect(headers);
  pending = { headers, rows, map };
  renderMapping();
});
function renderMapping() {
  const fields = { date: 'Fecha', symbol: 'Instrumento', direction: 'Dirección', entry: 'Entrada', exit: 'Salida', volume: 'Volumen', strategy: 'Estrategia (opcional)', profit: 'Beneficio/P&L' };
  $('mapping').classList.remove('hidden');
  $('mapping').innerHTML = '<h3>Columnas detectadas (ajústalas si hace falta)</h3>' +
    Object.entries(fields).map(([f, label]) =>
      `<label>${label} <select data-field="${f}">
        <option value="-1">— ninguna —</option>
        ${pending.headers.map((h, i) => `<option value="${i}" ${pending.map[f] === i ? 'selected' : ''}>${h}</option>`).join('')}
      </select></label>`).join('') +
    '<button class="btn primary" id="btnPreview">Vista previa</button>';
  $('btnPreview').onclick = () => {
    document.querySelectorAll('#mapping select').forEach(s => {
      const v = +s.value; if (v >= 0) pending.map[s.dataset.field] = v; else delete pending.map[s.dataset.field];
    });
    if (pending.map.date == null || pending.map.profit == null) {
      $('importMsg').textContent = 'Faltan columnas obligatorias: fecha y beneficio.'; return;
    }
    const { trades, errors } = Importer.toTrades(pending.headers, pending.rows, pending.map);
    pending.trades = trades;
    $('preview').classList.remove('hidden');
    $('preview').innerHTML = `<h3>Vista previa: ${trades.length} operaciones válidas${errors.length ? `, ${errors.length} filas descartadas` : ''}</h3>
      <div class="tablewrap"><table><tr><th>Fecha</th><th>Instrumento</th><th>Dirección</th><th>Entrada</th><th>Salida</th><th>Volumen</th><th>P&L</th></tr>
      ${trades.slice(0, 8).map(t => `<tr><td>${t.date.slice(0, 16).replace('T', ' ')}</td><td>${t.symbol}</td><td>${t.direction}</td><td>${t.entry ?? '—'}</td><td>${t.exit ?? '—'}</td><td>${t.volume ?? '—'}</td><td class="${cls(t.profit)}">${money(t.profit)}</td></tr>`).join('')}
      </table></div>
      <button class="btn primary" id="btnConfirmImport">Guardar ${trades.length} operaciones</button>`;
    $('btnConfirmImport').onclick = () => {
      const ids = new Set(state.trades.map(t => t.id + t.symbol + t.profit));
      const fresh = pending.trades.filter(t => !ids.has(t.id + t.symbol + t.profit));
      state.trades.push(...fresh);
      state.trades.sort((a, b) => new Date(a.date) - new Date(b.date));
      Store.save(state);
      $('importMsg').textContent = `Guardadas ${fresh.length} operaciones nuevas (${pending.trades.length - fresh.length} duplicadas omitidas).`;
      $('mapping').classList.add('hidden'); $('preview').classList.add('hidden');
      render();
    };
  };
}

// Arrastrar y soltar el CSV sobre la zona de subida
const importerEl = $('importer');
['dragenter', 'dragover'].forEach(ev => importerEl.addEventListener(ev, e => {
  e.preventDefault(); importerEl.classList.add('drag');
}));
['dragleave', 'drop'].forEach(ev => importerEl.addEventListener(ev, e => {
  e.preventDefault(); importerEl.classList.remove('drag');
}));
importerEl.addEventListener('drop', e => {
  const file = e.dataTransfer.files[0]; if (!file) return;
  const dt = new DataTransfer(); dt.items.add(file);
  $('fileInput').files = dt.files;
  $('fileInput').dispatchEvent(new Event('change'));
});

// --- Datos de ejemplo, exportar/importar, borrar ---
$('btnSample').onclick = () => {
  const syms = ['EURUSD', 'GBPUSD', 'XAUUSD', 'US500'];
  const strats = ['VWAP', 'Ruptura', 'Rango'];
  const trades = []; const now = new Date();
  let seed = 42; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const psy = {};
  for (let d = 60; d >= 0; d--) {
    const day = new Date(now); day.setDate(now.getDate() - d);
    if ([0, 6].includes(day.getDay())) continue;
    const badDay = rnd() > 0.82; // días con errores etiquetados
    for (let i = 0; i < 3; i++) {
      const dt = new Date(day); dt.setHours(9 + i * 3, Math.floor(rnd() * 50));
      const win = rnd() > (badDay ? 0.62 : 0.42);
      trades.push({ id: 'sample-' + dt.getTime() + i, date: dt.toISOString(), symbol: syms[(d + i) % 4],
        strategy: strats[(d + i) % 3],
        direction: rnd() > 0.5 ? 'COMPRA' : 'VENTA', entry: 1.08, exit: 1.081, volume: 0.1,
        profit: Math.round((win ? rnd() * 60 + 5 : -(rnd() * 35 + 5)) * 100) / 100 });
    }
    if (badDay) psy[day.toISOString().slice(0, 10)] =
      { mood: 'Estresado', plan: 'no', tags: [rnd() > 0.5 ? 'FOMO' : 'Revancha'], note: 'Día de ejemplo con errores.' };
  }
  state.trades = trades; state.psychology = psy; Store.save(state);
  $('importMsg').textContent = `Datos de ejemplo cargados: ${trades.length} operaciones ficticias con estrategias y días de error, para probar Mes, Tendencia y Montecarlo.`;
  render();
};
$('btnExport').onclick = () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = 'journal-copia.json'; a.click();
};
$('btnExportCsv').onclick = () => {
  if (!state.trades.length) { $('importMsg').textContent = 'No hay operaciones que exportar todavía.'; return; }
  const blob = new Blob([Importer.toCSV(state.trades)], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = 'journal-operaciones.csv'; a.click();
  $('importMsg').textContent = `Exportadas ${state.trades.length} operaciones en CSV.`;
};
$('importJson').addEventListener('change', async e => {
  try {
    const clean = Importer.validateState(JSON.parse(await e.target.files[0].text()));
    if (!clean) throw new Error('formato');
    state = clean; Store.save(state); render();
    $('importMsg').textContent = `Copia importada y validada: ${clean.trades.length} operaciones.`;
  } catch { $('importMsg').textContent = 'Esa copia no es válida: no se ha cambiado nada.'; }
});
// --- Registro rápido manual (<1 minuto) ---
$('quickForm').addEventListener('submit', e => {
  e.preventDefault();
  const symbol = $('qSymbol').value.trim().toUpperCase();
  const profit = parseFloat(String($('qProfit').value).replace(',', '.'));
  if (!symbol || isNaN(profit)) { $('quickMsg').textContent = 'Faltan instrumento o beneficio válido.'; return; }
  const when = $('qDate').value ? new Date($('qDate').value) : new Date();
  if (isNaN(when)) { $('quickMsg').textContent = 'Fecha no válida.'; return; }
  state.trades.push({ id: 'manual-' + when.getTime() + '-' + state.trades.length,
    date: when.toISOString(), symbol, direction: $('qDirection').value,
    entry: NaN, exit: NaN, volume: parseFloat($('qVolume').value),
    strategy: $('qStrategy').value.trim(), profit });
  state.trades.sort((a, b) => new Date(a.date) - new Date(b.date));
  Store.save(state); render();
  $('quickMsg').textContent = `Guardada: ${symbol} ${$('qDirection').value} ${money(profit)}. Total en el journal: ${state.trades.length} operaciones.`;
  $('qProfit').value = ''; $('qProfit').focus();
});
$('btnWipe').onclick = () => {
  if (confirm('¿Borrar todas tus operaciones, psicología y ajustes de este navegador?')) {
    Store.wipe(); AI.wipe(); aiCfg = AI.load(); state = Store.load(); render(); renderAiCfg();
    $('importMsg').textContent = 'Datos borrados.';
  }
};

// --- Render de vistas ---
function statCards(el, items) {
  el.innerHTML = items.map(([label, value, c]) =>
    `<div class="stat ${c === 'pos' ? 'up' : c === 'neg' ? 'down' : ''}"><div class="label">${label}</div><div class="value ${c || ''}">${value}</div></div>`).join('');
}
function render() {
  const trades = state.trades;
  // Día
  if (!$('dayPicker').value) $('dayPicker').value = trades.length ? dayKey(trades[trades.length - 1].date) : today();
  const day = trades.filter(t => dayKey(t.date) === $('dayPicker').value);
  const ds = Stats.summary(day);
  statCards($('dayStats'), [
    ['P&L del día', money(ds.pnl), cls(ds.pnl)], ['Operaciones', ds.n],
    ['Ganadoras / perdedoras', `${ds.wins} / ${ds.losses}`],
    ['Winrate', ds.winrate.toFixed(0) + ' %'], ['Mejor', money(ds.best), 'pos'],
    ['Peor', money(ds.worst), 'neg'], ['Racha actual', ds.streak]
  ]);
  $('dayTable').innerHTML = '<tr><th>Hora</th><th>Instrumento</th><th>Dirección</th><th>Entrada</th><th>Salida</th><th>Volumen</th><th>P&L</th></tr>' +
    (day.map(t => `<tr><td>${t.date.slice(11, 16)}</td><td>${t.symbol}</td><td>${t.direction}</td><td>${t.entry ?? '—'}</td><td>${t.exit ?? '—'}</td><td>${t.volume ?? '—'}</td><td class="${cls(t.profit)}">${money(t.profit)}</td></tr>`).join('') ||
     '<tr><td colspan="7" class="empty-state"><span class="big">🕯️</span>Sin operaciones ese día.<br>Sube tu archivo o carga los datos de ejemplo para verlo en acción.</td></tr>');
  // Análisis
  const s = Stats.summary(trades);
  const per = Stats.period(trades);
  $('sampleInfo').textContent = per.n
    ? `Muestra: n = ${per.n} operaciones · Periodo: ${per.from} a ${per.to}` +
      (per.n < 30 ? ' · Muestra pequeña (<30): las cifras orientan, no concluyen.' : '')
    : 'Sin operaciones todavía: registra la primera arriba o importa tu CSV.';
  statCards($('allStats'), [
    ['P&L total', money(s.pnl), cls(s.pnl)], ['Operaciones', s.n],
    ['Winrate', s.winrate.toFixed(1) + ' %'],
    ['Profit factor', isFinite(s.profitFactor) ? s.profitFactor.toFixed(2) : '∞'],
    ['R medio (ganancia/pérdida)', s.rMultiple.toFixed(2)],
    ['Esperanza por operación', money(s.expectancy), cls(s.expectancy)],
    ['Mejor racha', '+' + s.bestStreak], ['Peor racha', s.worstStreak]
  ]);
  Charts.line($('equityChart'), Stats.equity(trades, state.settings.capital));
  const groupTable = (el, rows) => {
    el.innerHTML = '<tr><th>Grupo</th><th>n</th><th>Winrate</th><th>Esperanza/op</th><th>PF</th><th>P&L</th></tr>' +
      (rows.map(g => `<tr><td>${g.key}</td><td>${g.n}</td><td>${g.winrate.toFixed(0)} %</td>` +
        `<td class="${cls(g.expectancy)}">${money(g.expectancy)}</td>` +
        `<td>${isFinite(g.profitFactor) ? g.profitFactor.toFixed(2) : '∞'}</td>` +
        `<td class="${cls(g.pnl)}">${money(g.pnl)}</td></tr>`).join('') ||
       '<tr><td colspan="6" class="empty-state">Sin datos todavía.</td></tr>');
  };
  groupTable($('bySymbol'), Stats.groupStats(trades, t => t.symbol));
  groupTable($('bySession'), Stats.groupStats(trades, t => Stats.sessionOf(t.date)));
  const byHour = Stats.groupBy(trades, t => new Date(t.date).getHours() + 'h')
    .sort((a, b) => parseInt(a.key) - parseInt(b.key));
  Charts.bars($('hourChart'), byHour);
  const dowNames = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  const byDow = Stats.groupBy(trades, t => dowNames[new Date(t.date).getDay()])
    .sort((a, b) => dowNames.indexOf(a.key) - dowNames.indexOf(b.key));
  Charts.bars($('dowChart'), byDow);
  // Errores más caros: P&L de los días etiquetados con cada error
  const tagPnl = TAGS.map(tag => {
    const days = Object.entries(state.psychology).filter(([, p]) => (p.tags || []).includes(tag)).map(([d]) => d);
    const pnl = trades.filter(t => days.includes(dayKey(t.date))).reduce((a, t) => a + t.profit, 0);
    return { tag, days: days.length, pnl };
  }).filter(x => x.days).sort((a, b) => a.pnl - b.pnl);
  $('byTag').innerHTML = '<tr><th>Etiqueta</th><th>Días</th><th>P&L esos días</th></tr>' +
    (tagPnl.map(x => `<tr><td>${x.tag}</td><td>${x.days}</td><td class="${cls(x.pnl)}">${money(x.pnl)}</td></tr>`).join('') ||
     '<tr><td colspan="3" class="empty-state"><span class="big">🧠</span>Etiqueta tus errores en Psicología<br>para ver cuáles te cuestan más.</td></tr>');
  // Riesgo
  const dd = Stats.drawdown(trades, state.settings.capital);
  const worstDay = Stats.groupBy(trades, t => dayKey(t.date)).sort((a, b) => a.pnl - b.pnl)[0];
  statCards($('riskStats'), [
    ['Capital inicial', state.settings.capital + ' ' + state.settings.currency],
    ['Capital actual', (state.settings.capital + s.pnl).toFixed(2) + ' ' + state.settings.currency, cls(s.pnl)],
    ['Drawdown máximo', dd.toFixed(1) + ' %', 'neg'],
    ['Riesgo objetivo / operación', state.settings.riskPct + ' %'],
    ['Pérdida media real', money(-s.avgLoss), 'neg'],
    ['Peor día', worstDay ? `${worstDay.key}: ${money(worstDay.pnl)}` : '—', 'neg']
  ]);
  // Psicología
  if (!$('psyDate').value) $('psyDate').value = today();
  $('psyTable').innerHTML = '<tr><th>Fecha</th><th>Estado</th><th>Plan</th><th>Etiquetas</th><th>Nota</th></tr>' +
    (Object.entries(state.psychology).sort().reverse().map(([d, p]) =>
      `<tr><td>${d}</td><td>${p.mood || '—'}</td><td>${p.plan || '—'}</td><td>${(p.tags || []).join(', ')}</td><td>${p.note || ''}</td></tr>`).join('') ||
     '<tr><td colspan="5" class="empty-state"><span class="big">📓</span>Aún sin registros.<br>Un minuto al cerrar el día y tu yo del domingo te lo agradece.</td></tr>');
  renderCalendar(trades);
  renderTrend(trades);
  renderMontecarloOptions(trades);
  // Semana
  renderWeek(trades);
  // Ajustes
  $('setCapital').value = state.settings.capital;
  $('setRisk').value = state.settings.riskPct;
  $('setCurrency').value = state.settings.currency;
  $('calcCapital').value = state.settings.capital;
  $('calcRisk').value = state.settings.riskPct;
}
function renderWeek(trades) {
  const now = new Date(); const monday = new Date(now);
  monday.setDate(now.getDate() - ((now.getDay() + 6) % 7)); monday.setHours(0, 0, 0, 0);
  const week = trades.filter(t => new Date(t.date) >= monday);
  const s = Stats.summary(week);
  const bySym = Stats.groupBy(week, t => t.symbol);
  const psyDays = Object.entries(state.psychology).filter(([d]) => new Date(d) >= monday);
  const planOk = psyDays.filter(([, p]) => p.plan === 'si').length;
  const tags = {};
  psyDays.forEach(([, p]) => (p.tags || []).forEach(t => tags[t] = (tags[t] || 0) + 1));
  const topTag = Object.entries(tags).sort((a, b) => b[1] - a[1])[0];
  $('weekReview').innerHTML = week.length ? `
    <p><strong>Esta semana:</strong> ${s.n} operaciones, P&L <span class="${cls(s.pnl)}">${money(s.pnl)}</span>,
    winrate ${s.winrate.toFixed(0)} %, profit factor ${isFinite(s.profitFactor) ? s.profitFactor.toFixed(2) : '∞'}.</p>
    <p><strong>Mejor instrumento:</strong> ${bySym[0]?.key ?? '—'} (${bySym[0] ? money(bySym[0].pnl) : ''}).
    <strong>Peor:</strong> ${bySym[bySym.length - 1]?.key ?? '—'} (${bySym.length ? money(bySym[bySym.length - 1].pnl) : ''}).</p>
    <p><strong>Disciplina:</strong> plan seguido ${planOk} de ${psyDays.length} días registrados.
    ${topTag ? `<strong>Error más repetido:</strong> ${topTag[0]} (${topTag[1]} días).` : ''}</p>
    <p><strong>Foco para la semana que viene:</strong> ${topTag ? `reducir «${topTag[0]}» a la mitad` : s.pnl >= 0 ? 'mantener el plan y el tamaño' : 'revisar las operaciones perdedoras antes de subir tamaño'}.</p>`
    : '<p class="empty-state"><span class="big">📅</span>Sin operaciones esta semana todavía.</p>';
}

// --- v2: Calendario mensual neón ---
let calCursor = null; // Date al día 1 del mes mostrado
function renderCalendar(trades) {
  const daily = Stats.dailyPnl(trades);
  if (!calCursor) {
    const last = trades.length ? new Date(trades[trades.length - 1].date) : new Date();
    calCursor = new Date(last.getFullYear(), last.getMonth(), 1);
  }
  const y = calCursor.getFullYear(), m = calCursor.getMonth();
  const monthNames = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
  $('calTitle').textContent = monthNames[m] + ' ' + y;
  const daysInMonth = new Date(y, m + 1, 0).getDate();
  const firstDow = (new Date(y, m, 1).getDay() + 6) % 7; // lunes = 0
  const prefix = y + '-' + String(m + 1).padStart(2, '0') + '-';
  const monthDays = Object.values(daily).filter(d => d.date.startsWith(prefix));
  const maxAbs = Math.max(...monthDays.map(d => Math.abs(d.pnl)), 1);
  let html = '<div class="cal-day empty"></div>'.repeat(firstDow);
  for (let d = 1; d <= daysInMonth; d++) {
    const key = prefix + String(d).padStart(2, '0');
    const info = daily[key];
    if (!info) { html += `<div class="cal-day${key === today() ? ' today' : ''}"><span class="d">${d}</span></div>`; continue; }
    const kind = info.pnl > 0 ? 'win' : info.pnl < 0 ? 'loss' : 'flat';
    const a = (0.06 + 0.30 * Math.abs(info.pnl) / maxAbs).toFixed(2);
    const bg = info.pnl > 0 ? `background:rgba(0,255,136,${a})` : info.pnl < 0 ? `background:rgba(255,46,77,${a})` : '';
    html += `<div class="cal-day traded ${kind}${key === today() ? ' today' : ''}" data-day="${key}" style="${bg}" title="${key}: ${money(info.pnl)} en ${info.n} operaciones">
      <span class="d">${d}</span><span class="p">${money(info.pnl)}</span><span class="n">${info.n} ops</span></div>`;
  }
  $('calGrid').innerHTML = html;
  document.querySelectorAll('#calGrid .cal-day.traded').forEach(el =>
    el.onclick = () => {
      $('dayPicker').value = el.dataset.day;
      document.querySelector('#tabs button[data-view="dia"]').click();
    });
  const total = monthDays.reduce((a, d) => a + d.pnl, 0);
  const best = monthDays.slice().sort((a, b) => b.pnl - a.pnl)[0];
  const worst = monthDays.slice().sort((a, b) => a.pnl - b.pnl)[0];
  const green = monthDays.filter(d => d.pnl > 0).length;
  statCards($('calStats'), [
    ['P&L del mes', money(total), cls(total)],
    ['Días operados', monthDays.length],
    ['Días verdes / rojos', green + ' / ' + (monthDays.length - green)],
    ['Mejor día', best ? best.date.slice(8) + ': ' + money(best.pnl) : '—', 'pos'],
    ['Peor día', worst ? worst.date.slice(8) + ': ' + money(worst.pnl) : '—', 'neg']
  ]);
}
$('calPrev').onclick = () => { calCursor.setMonth(calCursor.getMonth() - 1); render(); };
$('calNext').onclick = () => { calCursor.setMonth(calCursor.getMonth() + 1); render(); };

// --- v2: Tendencia ---
function renderTrend(trades) {
  const errorDays = Object.entries(state.psychology)
    .filter(([, p]) => (p.tags || []).length).map(([d]) => d);
  const t = Stats.trend(trades, state.settings.capital, errorDays);
  statCards($('trendStats'), [
    ['Capital inicial', state.settings.capital + ' ' + state.settings.currency],
    ['Dónde acabó (real)', t.finalReal.toFixed(2) + ' ' + state.settings.currency, cls(t.finalReal - state.settings.capital)],
    ['Dónde iba (esperanza)', t.finalProj.toFixed(2) + ' ' + state.settings.currency],
    ['Sin errores', t.finalClean.toFixed(2) + ' ' + state.settings.currency, cls(t.finalClean - t.finalReal)],
    ['Precio de tus errores', money(t.finalClean - t.finalReal), cls(t.finalClean - t.finalReal)],
    ['Operaciones excluidas', t.excluded + ' de ' + t.n]
  ]);
  Charts.multiLine($('trendChart'), [
    { label: 'Real', color: '#00e887', points: t.real },
    { label: 'Dónde iba', color: '#93a3ba', points: t.proj, dash: true },
    { label: 'Sin errores', color: '#ffb224', points: t.clean }
  ]);
}

// --- v2: Montecarlo ---
function renderMontecarloOptions(trades) {
  const sel = $('mcStrategy'); const current = sel.value;
  const strategies = [...new Set(trades.map(t => t.strategy).filter(Boolean))];
  const symbols = [...new Set(trades.map(t => t.symbol).filter(Boolean))];
  sel.innerHTML = '<option value="">Todas las operaciones</option>' +
    strategies.map(x => `<option value="strategy:${x}">Estrategia: ${x}</option>`).join('') +
    symbols.map(x => `<option value="symbol:${x}">Instrumento: ${x}</option>`).join('');
  sel.value = current;
}
function runMontecarlo() {
  const [kind, name] = ($('mcStrategy').value || '').split(':');
  const trades = kind ? state.trades.filter(t => t[kind] === name) : state.trades;
  const sims = +$('mcSims').value || 2000;
  if (!trades.length) {
    $('mcWarn').textContent = 'Sin operaciones para simular. Sube tu archivo o carga los datos de ejemplo.';
    statCards($('mcStats'), []); return;
  }
  $('mcWarn').textContent = trades.length < 30
    ? `⚠️ Muestra pequeña: ${trades.length} operaciones. Con menos de 30 el Montecarlo no es fiable; tómalo solo como orientación.`
    : `Muestra: ${trades.length} operaciones, ${sims} simulaciones con reemplazo.`;
  const mc = Stats.montecarlo(trades, state.settings.capital, sims);
  const cur = ' ' + state.settings.currency;
  statCards($('mcStats'), [
    ['Capital final pesimista (p5)', mc.final.p5.toFixed(0) + cur, cls(mc.final.p5 - state.settings.capital)],
    ['Capital final mediano (p50)', mc.final.p50.toFixed(0) + cur, cls(mc.final.p50 - state.settings.capital)],
    ['Capital final optimista (p95)', mc.final.p95.toFixed(0) + cur, 'pos'],
    ['Drawdown mediano', mc.dd.p50.toFixed(1) + ' %', 'neg'],
    ['Drawdown malo (p95)', mc.dd.p95.toFixed(1) + ' %', 'neg'],
    ['Prob. acabar en positivo', mc.probProfit.toFixed(0) + ' %'],
    ['Prob. perder todo', mc.probRuin.toFixed(1) + ' %', mc.probRuin > 0 ? 'neg' : 'pos']
  ]);
  const real = Stats.equity(trades, state.settings.capital).map(p => p.bal);
  Charts.fan($('mcChart'), mc.bands, real);
}
$('btnMontecarlo').onclick = runMontecarlo;

// --- Psicología: etiquetas y guardado ---
$('psyTags').innerHTML = TAGS.map(t =>
  `<label class="tag"><input type="checkbox" value="${t}"> ${t}</label>`).join('');
$('btnPsySave').onclick = () => {
  const d = $('psyDate').value || today();
  state.psychology[d] = {
    mood: $('psyMood').value, plan: $('psyPlan').value,
    tags: [...document.querySelectorAll('#psyTags input:checked')].map(i => i.value),
    note: $('psyNote').value.trim()
  };
  Store.save(state); $('psyMsg').textContent = 'Guardado para el ' + d + '.'; render();
};
$('psyDate').addEventListener('change', () => {
  const p = state.psychology[$('psyDate').value] || {};
  $('psyMood').value = p.mood || ''; $('psyPlan').value = p.plan || '';
  $('psyNote').value = p.note || '';
  document.querySelectorAll('#psyTags input').forEach(i => i.checked = (p.tags || []).includes(i.value));
});

// --- Riesgo: calculadora ---
$('btnCalc').onclick = () => {
  const cap = +$('calcCapital').value, risk = +$('calcRisk').value,
        stop = +$('calcStop').value, pip = +$('calcPip').value;
  if (!cap || !risk || !stop || !pip) { $('calcOut').textContent = 'Rellena todos los campos.'; return; }
  const riskMoney = cap * risk / 100;
  const lots = riskMoney / (stop * pip);
  $('calcOut').textContent = `Riesgo: ${riskMoney.toFixed(2)} ${state.settings.currency} → tamaño aprox. ${lots.toFixed(2)} lotes.`;
};

// --- Ajustes y día ---
$('btnSettings').onclick = () => {
  state.settings = { capital: +$('setCapital').value || 0, riskPct: +$('setRisk').value || 0, currency: $('setCurrency').value };
  Store.save(state); $('setMsg').textContent = 'Ajustes guardados.'; render();
};
$('dayPicker').addEventListener('change', render);

// --- IA con tu propia clave (BYOK) ---
let aiCfg = AI.load();
function renderAiCfg() {
  if (!$('aiProvider').options.length) {
    $('aiProvider').innerHTML = Object.entries(AI.PROVIDERS)
      .map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('');
  }
  if (!AI.PROVIDERS[aiCfg.provider]) aiCfg.provider = 'openai';
  $('aiProvider').value = aiCfg.provider || 'openai';
  $('aiBaseUrl').value = aiCfg.baseUrl || AI.PROVIDERS[aiCfg.provider].baseUrl || '';
  $('aiModel').value = aiCfg.model || AI.PROVIDERS[aiCfg.provider || 'openai'].model || '';
  $('aiKey').value = aiCfg.apiKey || '';
  $('aiHelp').textContent = AI.PROVIDERS[$('aiProvider').value].help;
  $('aiModels').innerHTML = AI.PROVIDERS[$('aiProvider').value].models
    .map(m => `<option value="${m}">`).join('');
  $('aiCfgMsg').textContent = aiCfg.apiKey
    ? 'Clave guardada en este navegador para ' + AI.PROVIDERS[aiCfg.provider].label + '.'
    : (AI.PROVIDERS[aiCfg.provider].keyOptional
      ? 'Proveedor local: no necesita clave. Guarda y analiza.'
      : 'Sin clave todavía: elige proveedor, pega tu clave y guarda. Sin clave no se envía nada.');
}
$('aiProvider').addEventListener('change', () => {
  aiCfg.provider = $('aiProvider').value;
  aiCfg.model = AI.PROVIDERS[aiCfg.provider].model || '';
  aiCfg.baseUrl = AI.PROVIDERS[aiCfg.provider].baseUrl || '';
  renderAiCfg();
});
$('btnAiSave').onclick = () => {
  aiCfg = {
    provider: $('aiProvider').value,
    apiKey: $('aiKey').value.trim(),
    baseUrl: $('aiBaseUrl').value.trim(),
    model: $('aiModel').value.trim()
  };
  if (!aiCfg.apiKey && !AI.PROVIDERS[aiCfg.provider].keyOptional) {
    $('aiCfgMsg').textContent = 'Pega primero tu clave de API.'; return;
  }
  if (!aiCfg.baseUrl) { $('aiCfgMsg').textContent = 'Hace falta la URL base del proveedor.'; return; }
  if (!aiCfg.model) { $('aiCfgMsg').textContent = 'Escribe el nombre del modelo.'; return; }
  AI.save(aiCfg);
  $('aiCfgMsg').textContent = 'Guardada solo en este navegador. El coste de cada análisis corre de tu cuenta con ' +
    AI.PROVIDERS[aiCfg.provider].label + '.';
};
$('btnAiWipe').onclick = () => {
  AI.wipe(); aiCfg = AI.load(); renderAiCfg();
  $('aiCfgMsg').textContent = 'Clave borrada de este navegador.';
};
async function runAi(task, question) {
  const out = $('aiOut');
  if (!state.trades.length) {
    $('aiMsg').textContent = 'Aún no hay operaciones que analizar. Sube tu archivo o carga los datos de ejemplo.';
    return;
  }
  const summary = task === 'semana' ? AI.buildWeekSummary(state, Stats) : AI.buildSummary(state, Stats);
  const instruction = question
    ? 'Pregunta del trader sobre sus datos: ' + question
    : AI.PROMPTS[task];
  const userText = instruction + '\n\nAgregados de mi journal (JSON):\n' + JSON.stringify(summary);
  $('aiMsg').textContent = 'Consultando a ' + AI.PROVIDERS[aiCfg.provider].label + ' con tu clave…';
  out.classList.add('hidden');
  try {
    const text = await AI.ask(aiCfg, AI.SYSTEM, userText);
    out.textContent = text;
    out.classList.remove('hidden');
    $('aiMsg').textContent = 'Análisis de ' + AI.PROVIDERS[aiCfg.provider].label +
      ' (' + (aiCfg.model || AI.PROVIDERS[aiCfg.provider].model) + '), con agregados de tu journal.';
  } catch (e) {
    $('aiMsg').textContent = e.message;
  }
}
document.querySelectorAll('[data-ai-task]').forEach(b =>
  b.onclick = () => runAi(b.dataset.aiTask));
$('btnAiAsk').onclick = () => {
  const q = $('aiQuestion').value.trim();
  if (!q) { $('aiMsg').textContent = 'Escribe tu pregunta o usa uno de los análisis de arriba.'; return; }
  runAi('libre', q);
};
renderAiCfg();

render();
