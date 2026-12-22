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
console.log('OK: n=8 pnl=57.50 PF=' + s.profitFactor.toFixed(4) + ' esperanza=' + s.expectancy.toFixed(4) + ' DD=' + dd.toFixed(4) + '% periodo ' + per.from + '..' + per.to + ' demo-filtrada=1');
