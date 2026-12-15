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
  const fields = { date: 'Fecha', symbol: 'Instrumento', direction: 'Dirección', entry: 'Entrada', exit: 'Salida', volume: 'Volumen', profit: 'Beneficio/P&L' };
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

// --- Datos de ejemplo, exportar/importar, borrar ---
$('btnSample').onclick = () => {
  const syms = ['EURUSD', 'GBPUSD', 'XAUUSD', 'US500'];
  const trades = []; const now = new Date();
  let seed = 42; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let d = 20; d >= 0; d--) for (let i = 0; i < 4; i++) {
    const dt = new Date(now); dt.setDate(now.getDate() - d); dt.setHours(9 + i * 2, Math.floor(rnd() * 50));
    if ([0, 6].includes(dt.getDay())) continue;
    const win = rnd() > 0.45;
    trades.push({ id: 'sample-' + dt.getTime() + i, date: dt.toISOString(), symbol: syms[i % 4],
      direction: rnd() > 0.5 ? 'COMPRA' : 'VENTA', entry: 1.08, exit: 1.081, volume: 0.1,
      profit: Math.round((win ? rnd() * 60 + 5 : -(rnd() * 35 + 5)) * 100) / 100 });
  }
  state.trades = trades; Store.save(state);
  $('importMsg').textContent = `Datos de ejemplo cargados: ${trades.length} operaciones ficticias.`;
  render();
};
$('btnExport').onclick = () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = 'journal-copia.json'; a.click();
};
$('importJson').addEventListener('change', async e => {
  try {
    const data = JSON.parse(await e.target.files[0].text());
    if (!Array.isArray(data.trades)) throw new Error('formato');
    state = data; Store.save(state); render();
    $('importMsg').textContent = 'Copia importada correctamente.';
  } catch { $('importMsg').textContent = 'Esa copia no es válida.'; }
});
$('btnWipe').onclick = () => {
  if (confirm('¿Borrar todas tus operaciones, psicología y ajustes de este navegador?')) {
    Store.wipe(); state = Store.load(); render();
    $('importMsg').textContent = 'Datos borrados.';
  }
};

// --- Render de vistas ---
function statCards(el, items) {
  el.innerHTML = items.map(([label, value, c]) =>
    `<div class="stat"><div class="label">${label}</div><div class="value ${c || ''}">${value}</div></div>`).join('');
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
     '<tr><td colspan="7" class="muted">Sin operaciones ese día. Sube tu archivo o carga los datos de ejemplo.</td></tr>');
  // Análisis
  const s = Stats.summary(trades);
  statCards($('allStats'), [
    ['P&L total', money(s.pnl), cls(s.pnl)], ['Operaciones', s.n],
    ['Winrate', s.winrate.toFixed(1) + ' %'],
    ['Profit factor', isFinite(s.profitFactor) ? s.profitFactor.toFixed(2) : '∞'],
    ['R medio (ganancia/pérdida)', s.rMultiple.toFixed(2)],
    ['Esperanza por operación', money(s.expectancy), cls(s.expectancy)],
    ['Mejor racha', '+' + s.bestStreak], ['Peor racha', s.worstStreak]
  ]);
  Charts.line($('equityChart'), Stats.equity(trades, state.settings.capital));
  $('bySymbol').innerHTML = '<tr><th>Instrumento</th><th>Ops</th><th>Winrate</th><th>P&L</th></tr>' +
    Stats.groupBy(trades, t => t.symbol).map(g =>
      `<tr><td>${g.key}</td><td>${g.n}</td><td>${(g.wins / g.n * 100).toFixed(0)} %</td><td class="${cls(g.pnl)}">${money(g.pnl)}</td></tr>`).join('');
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
     '<tr><td colspan="3" class="muted">Etiqueta tus errores en Psicología para ver cuáles te cuestan más.</td></tr>');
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
     '<tr><td colspan="5" class="muted">Aún sin registros.</td></tr>');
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
    : '<p class="muted">Sin operaciones esta semana todavía.</p>';
}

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
render();
