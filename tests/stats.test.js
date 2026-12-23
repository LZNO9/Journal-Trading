// Prueba ejecutable: node tests/stats.test.js  (datos ficticios de examples/)
const assert = require('assert');
const Stats = require('../js/stats.js');
const Importer = require('../js/importer.js');
const fs = require('fs');
const csv = fs.readFileSync(__dirname + '/../examples/operaciones-ejemplo.csv', 'utf8');
const { headers, rows } = Importer.parseCSV(csv);
const { trades, errors } = Importer.toTrades(headers, rows, Importer.detect(headers));
assert.strictEqual(errors.length, 0);
assert.strictEqual(trades.length, 8);
const s = Stats.summary(trades);
assert.strictEqual(s.n, 8);
assert.ok(Math.abs(s.pnl - 57.5) < 1e-9, 'pnl ' + s.pnl);           // 22-15+52.5-32+12+35+13-30
assert.strictEqual(s.wins, 5); assert.strictEqual(s.losses, 3);
assert.ok(Math.abs(s.winrate - 62.5) < 1e-9);
assert.ok(Math.abs(s.profitFactor - 134.5 / 77) < 1e-9, 'PF ' + s.profitFactor);
assert.ok(Math.abs(s.expectancy - 57.5 / 8) < 1e-9);
const dd = Stats.drawdown(trades, 1000);
// curva: 1022,1007,1059.5,1027.5,1039.5,1074.5,1087.5,1057.5 -> DD máx (1059.5-1027.5)/1059.5
assert.ok(Math.abs(dd - 32 / 1059.5 * 100) < 1e-9, 'dd ' + dd);
const per = Stats.period(trades);
assert.deepStrictEqual(per, { n: 8, from: '2026-12-14', to: '2026-12-15' });
// sesiones (hora local: construir con hora local explícita)
assert.ok(Stats.sessionOf(new Date(2026, 11, 14, 9, 15).toISOString()).startsWith('Londres'));
assert.ok(Stats.sessionOf(new Date(2026, 11, 14, 15, 30).toISOString()).startsWith('Nueva York'));
assert.ok(Stats.sessionOf(new Date(2026, 11, 14, 3, 0).toISOString()).startsWith('Asia'));
const bySym = Stats.groupStats(trades, t => t.symbol);
const eur = bySym.find(g => g.key === 'EURUSD');
assert.strictEqual(eur.n, 2); assert.ok(Math.abs(eur.pnl - 34) < 1e-9);
// CSV ida y vuelta
const out = Importer.toCSV(trades);
const back = Importer.toTrades(...(() => { const p = Importer.parseCSV(out); return [p.headers, p.rows, Importer.detect(p.headers)]; })());
assert.strictEqual(back.trades.length, 8);
assert.ok(Math.abs(Stats.summary(back.trades).pnl - 57.5) < 1e-9);
// validación JSON
assert.strictEqual(Importer.validateState({ trades: 'no' }), null);
assert.strictEqual(Importer.validateState({ trades: [{ date: 'x', profit: 1 }] }), null);
const clean = Importer.validateState({ trades: [{ date: '2026-12-14 09:15', symbol: 'eurusd', profit: '22,50' }], settings: { capital: 500 } });
assert.strictEqual(clean.trades[0].symbol, 'EURUSD');
assert.ok(Math.abs(clean.trades[0].profit - 22.5) < 1e-9);
assert.strictEqual(clean.settings.capital, 500);
// T-004: capital no válido y PF sin pérdidas
assert.strictEqual(Stats.drawdown(trades, 0), null);
assert.strictEqual(Stats.drawdown(trades, -100), null);
const onlyWins = Stats.summary([{date:'2026-12-14T09:00:00',profit:10},{date:'2026-12-14T10:00:00',profit:5}]);
assert.strictEqual(onlyWins.profitFactor, Infinity); // se muestra como «sin pérdidas (n=2)»
const byHour = Stats.groupStats(trades, x => new Date(x.date).getHours() + 'h');
assert.strictEqual(byHour.reduce((a,g)=>a+g.n,0), 8);
assert.ok(Math.abs(byHour.reduce((a,g)=>a+g.pnl,0) - 57.5) < 1e-9);
// La demo nunca se persiste ni se exporta mezclada con operaciones reales
const Store = require('../js/storage.js');
const mixed = Store.withoutDemo({ trades: [{ id: 'demo-0', profit: 22 }, { id: 'manual-1', profit: 5 }], settings: {} });
assert.strictEqual(mixed.trades.length, 1);
assert.strictEqual(mixed.trades[0].id, 'manual-1');
// --- T-006: importador VWAP ficticio (mapeo, R por riesgo, ⭐, dedupe, rechazadas) ---
const vwapCsv = [
  'id,fecha,par,direccion,entrada,salida,volumen,estrategia,resultado,riesgo,entrable',
  'V1,2026-12-14 09:15,EURUSD,COMPRA,1.0840,1.0862,0.10,VWAP,50,25,⭐',
  'V2,2026-12-14 10:30,XAUUSD,VENTA,3720,3731,0.05,VWAP,-25,25,',
  'V3,2026-12-15 09:05,GBPUSD,COMPRA,1.2840,1.2875,0.10,VWAP,75,,⭐',
  'V4,fecha-mala,EURUSD,COMPRA,1,2,0.10,VWAP,10,25,'
].join('\n');
const vp = Importer.parseCSV(vwapCsv);
const vmap = Importer.detect(vp.headers);
const vimp = Importer.toTrades(vp.headers, vp.rows, vmap);
assert.strictEqual(vimp.trades.length, 3);
assert.strictEqual(vimp.rejected.length, 1);
assert.strictEqual(vimp.rejected[0].reason, 'fecha no válida');
assert.strictEqual(vimp.trades[0].id, 'imp-V1');
assert.ok(Math.abs(vimp.trades[0].r - 2) < 1e-9);        // 50/25
assert.ok(Math.abs(vimp.trades[1].r + 1) < 1e-9);        // -25/25
assert.strictEqual(vimp.trades[2].r, null);              // sin R ni riesgo: fuera de métricas R
assert.strictEqual(vimp.trades[0].entrable, true);
assert.strictEqual(vimp.trades[1].entrable, false);
// dedupe por id al reimportar el mismo registro
const again = Importer.toTrades(vp.headers, vp.rows, vmap).trades;
const known = new Set(vimp.trades.map(t => t.id));
assert.strictEqual(again.filter(t => !known.has(t.id)).length, 0);
// métricas R y ⭐/resto
const rs = Stats.rStats(vimp.trades);
assert.strictEqual(rs.n, 3); assert.strictEqual(rs.nR, 2); assert.strictEqual(rs.sinR, 1);
assert.ok(Math.abs(rs.totalR - 1) < 1e-9);
assert.ok(Math.abs(rs.expectancyR - 0.5) < 1e-9);
assert.ok(Math.abs(rs.profitFactorR - 2) < 1e-9);
assert.ok(Math.abs(rs.drawdownR - 1) < 1e-9);
assert.strictEqual(rs.entrable.n, 2); assert.strictEqual(rs.entrable.nR, 1);
assert.ok(Math.abs(rs.entrable.totalR - 2) < 1e-9);
assert.strictEqual(rs.resto.n, 1);
assert.ok(Math.abs(rs.resto.totalR + 1) < 1e-9);
// filtros combinables
assert.strictEqual(Stats.filterTrades(vimp.trades, { strategy: 'VWAP', symbol: 'EURUSD' }).length, 1);
assert.strictEqual(Stats.filterTrades(vimp.trades, { from: '2026-12-15' }).length, 1);
assert.strictEqual(Stats.filterTrades(vimp.trades, { to: '2026-12-14' }).length, 2);
assert.strictEqual(Stats.filterTrades(vimp.trades, {}).length, 3);
// copia de seguridad: r/entrable sobreviven a validar/restaurar
const restored = Importer.validateState({ version: 2, trades: vimp.trades, settings: { capital: 1000 } });
assert.strictEqual(restored.trades.length, 3);
assert.ok(Math.abs(restored.trades[0].r - 2) < 1e-9);
assert.strictEqual(restored.trades[0].entrable, true);
// modo cliente/demo nunca se persiste
assert.strictEqual(Store.withoutDemo({ trades: [{ id: 'sample-1' }, { id: 'imp-V1' }] }).trades.length, 1);
// --- T-008: regresiones de los bloqueantes de T-007 ---
// 1) Copia ida/vuelta idéntica: fechas ISO con milisegundos no se corrompen
const copia = { version: 2, exportedAt: '2026-12-22T10:00:00.000Z',
  trades: [
    { id: 'imp-V1', date: '2026-12-14T09:15:00.000Z', symbol: 'EURUSD', direction: 'COMPRA',
      entry: 1.084, exit: 1.0862, volume: 0.1, strategy: 'VWAP', profit: 50, r: 2, entrable: true },
    { id: 'manual-2', date: '2026-12-15T16:00:00.123Z', symbol: 'US500', direction: 'VENTA',
      entry: null, exit: null, volume: null, strategy: '', profit: -30, r: null, entrable: false }
  ],
  psychology: { '2026-12-14': { mood: 'bien', plan: 'si', tags: ['FOMO'], note: 'nota' } },
  settings: { capital: 1000, riskPct: 1, currency: '€' } };
const restaurada = Importer.validateState(JSON.parse(JSON.stringify(copia)));
assert.strictEqual(restaurada.trades[0].date, '2026-12-14T09:15:00.000Z');
assert.strictEqual(restaurada.trades[1].date, '2026-12-15T16:00:00.123Z');
assert.strictEqual(restaurada.trades[0].id, 'imp-V1');
assert.strictEqual(restaurada.trades[0].profit, 50);
assert.strictEqual(restaurada.trades[0].r, 2);
assert.strictEqual(restaurada.trades[0].entrable, true);
assert.deepStrictEqual(restaurada.psychology, copia.psychology);
assert.strictEqual(restaurada.settings.capital, 1000);
// y una segunda vuelta sigue idéntica
const restaurada2 = Importer.validateState(JSON.parse(JSON.stringify(restaurada)));
assert.deepStrictEqual(restaurada2.trades.map(t => t.date), restaurada.trades.map(t => t.date));
// fecha europea con puntos sigue entrando
assert.strictEqual(Importer.date('14.12.2026').getFullYear(), 2026);
// 2) Modo cliente: con blocked, save/wipe no tocan el almacenamiento real
const mem = {};
global.localStorage = { getItem: k => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; },
  removeItem: k => { delete mem[k]; } };
Store.blocked = false;
Store.save({ trades: [{ id: 'real-1', profit: 10 }], psychology: { x: 1 }, settings: {} });
const realGuardado = mem[Store.KEY];
Store.blocked = true; // entrar en modo cliente
assert.strictEqual(Store.save({ trades: [], psychology: {}, settings: {} }), false);
Store.wipe();
assert.strictEqual(mem[Store.KEY], realGuardado); // intacto tras guardar/borrar en modo cliente
Store.blocked = false; // salir: vuelve a guardar
assert.strictEqual(Store.save({ trades: [{ id: 'real-1', profit: 10 }], psychology: {}, settings: {} }), true);
// 3) Dedupe dentro del mismo lote (y contra lo guardado)
const loteCsv = [
  'id,fecha,par,direccion,entrada,salida,volumen,estrategia,resultado,riesgo,entrable',
  'V1,2026-12-14 09:15,EURUSD,COMPRA,1.0840,1.0862,0.10,VWAP,50,25,⭐',
  'V1,2026-12-14 09:15,EURUSD,COMPRA,1.0840,1.0862,0.10,VWAP,50,25,⭐',
  'V2,2026-12-14 10:30,XAUUSD,VENTA,3720,3731,0.05,VWAP,-25,25,sin sesgo',
  'V3,2026-12-15 09:05,GBPUSD,COMPRA,1.2840,1.2875,0.10,VWAP,75,25,extra',
  'V4,2026-12-15 10:05,GBPUSD,COMPRA,1.2840,1.2875,0.10,VWAP,10,25,entrable'
].join('\n');
const lp = Importer.parseCSV(loteCsv);
const lote = Importer.toTrades(lp.headers, lp.rows, Importer.detect(lp.headers)).trades;
assert.strictEqual(lote.length, 5);
const ddLote = Importer.dedupe(lote, []);
assert.strictEqual(ddLote.fresh.length, 4);
assert.strictEqual(ddLote.duplicates, 1);            // duplicada intra-lote contada
const ddGuardado = Importer.dedupe(lote, ['imp-V2']);
assert.strictEqual(ddGuardado.fresh.length, 3);
assert.strictEqual(ddGuardado.duplicates, 2);        // intra-lote + ya guardada
// regex ⭐: «sin sesgo» y «extra» no son entrable; ⭐ y «entrable» sí
assert.strictEqual(lote[0].entrable, true);
assert.strictEqual(lote[2].entrable, false);
assert.strictEqual(lote[3].entrable, false);
assert.strictEqual(lote[4].entrable, true);
console.log('OK: n=8 pnl=57.50 PF=' + s.profitFactor.toFixed(4) + ' esperanza=' + s.expectancy.toFixed(4) + ' DD=' + dd.toFixed(4) + '% periodo ' + per.from + '..' + per.to + ' demo-filtrada=1 T-006 vwap/R/filtros/copia=OK T-008 copia-identica/modo-cliente/dedupe-lote=OK');
