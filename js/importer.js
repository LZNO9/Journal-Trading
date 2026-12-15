// Importador CSV flexible para archivos de bróker.
const Importer = {
  // Alias de columnas habituales (MT4/MT5, cTrader, TradingView, genéricos ES/EN)
  ALIASES: {
    date: ['date','fecha','time','hora','open time','opening time','fecha apertura','entry time','datetime','close time','closing time'],
    symbol: ['symbol','instrument','instrumento','activo','pair','par','market','ticker'],
    direction: ['direction','dirección','direccion','type','tipo','side','lado','buy/sell','long/short'],
    entry: ['entry','entrada','open price','precio apertura','entry price','price in','open'],
    exit: ['exit','salida','close price','precio cierre','exit price','price out','close'],
    volume: ['volume','volumen','lots','lotes','size','tamaño','quantity','cantidad','units'],
    strategy: ['strategy','estrategia','setup','sistema','method','método'],
    profit: ['profit','beneficio','p&l','pnl','gain','resultado','net profit','profit/loss','ganancia']
  },
  parseCSV(text) {
    const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter(l => l.trim());
    if (!lines.length) return { headers: [], rows: [] };
    const delim = [';', '\t', ','].sort((a, b) =>
      lines[0].split(b).length - lines[0].split(a).length)[0];
    const split = line => {
      const out = []; let cur = '', q = false;
      for (const ch of line) {
        if (ch === '"') q = !q;
        else if (ch === delim && !q) { out.push(cur.trim()); cur = ''; }
        else cur += ch;
      }
      out.push(cur.trim()); return out;
    };
    const headers = split(lines[0]);
    const rows = lines.slice(1).map(split).filter(r => r.length > 1);
    return { headers, rows };
  },
  detect(headers) {
    const norm = h => h.toLowerCase().trim();
    const map = {};
    for (const [field, aliases] of Object.entries(this.ALIASES)) {
      const idx = headers.findIndex(h => aliases.includes(norm(h)));
      if (idx >= 0) map[field] = idx;
    }
    return map;
  },
  num(v) {
    if (v == null) return NaN;
    let s = String(v).replace(/[€$£\s]/g, '');
    if (s.includes(',') && s.includes('.')) s = s.replace(/\./g, '').replace(',', '.');
    else if (s.includes(',')) s = s.replace(',', '.');
    return parseFloat(s);
  },
  date(v) {
    if (!v) return null;
    let s = String(v).trim().replace(/\./g, '-');
    let d = new Date(s.replace(' ', 'T'));
    if (!isNaN(d)) return d;
    const m = s.match(/(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})(?:[ T](\d{1,2}):(\d{2}))?/);
    if (m) {
      const y = m[3].length === 2 ? 2000 + +m[3] : +m[3];
      d = new Date(y, +m[2] - 1, +m[1], +(m[4] || 0), +(m[5] || 0));
      if (!isNaN(d)) return d;
    }
    return null;
  },
  toTrades(headers, rows, map) {
    const trades = [], errors = [];
    rows.forEach((r, i) => {
      const d = this.date(r[map.date]);
      const profit = this.num(r[map.profit]);
      if (!d || isNaN(profit)) { errors.push(i + 2); return; }
      const dirRaw = String(r[map.direction] ?? '').toLowerCase();
      trades.push({
        id: d.getTime() + '-' + i,
        date: d.toISOString(),
        symbol: String(r[map.symbol] ?? '—').toUpperCase(),
        direction: /sell|short|venta|corta/.test(dirRaw) ? 'VENTA' : 'COMPRA',
        entry: this.num(r[map.entry]), exit: this.num(r[map.exit]),
        volume: this.num(r[map.volume]), profit,
        strategy: map.strategy != null ? String(r[map.strategy] ?? '').trim() : ''
      });
    });
    return { trades, errors };
  }
};
if (typeof module !== 'undefined') module.exports = Importer;
