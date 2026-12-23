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
    profit: ['profit','beneficio','p&l','pnl','gain','resultado','net profit','profit/loss','ganancia','resultado €','resultado eur','beneficio €'],
    id: ['id','ticket','operación','operacion','nº operación','numero','número','ref','referencia'],
    r: ['r','r multiple','r-multiple','resultado r','múltiplo r','multiplo r','r resultado'],
    risk: ['riesgo','risk','riesgo €','riesgo eur','pérdida máxima','perdida maxima','stop €','riesgo inicial'],
    entrable: ['entrable','⭐','estrella','calidad','setup válido','setup valido','válida','valida']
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
    let s = String(v).trim();
    // ISO (con milisegundos/Z si vienen) se parsea tal cual: nunca tocar los '.'
    // (antes '2026-12-14T09:15:00.000Z' se corrompía a 2014-12-26, T-008).
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
      const d = new Date(s.replace(' ', 'T'));
      return isNaN(d) ? null : d;
    }
    // Fecha europea con puntos dd.mm.yyyy: solo ahí '.' es separador.
    if (/^\d{1,2}\.\d{1,2}\.\d{2,4}/.test(s)) s = s.replace(/\./g, '-');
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
    const trades = [], errors = [], rejected = [];
    rows.forEach((r, i) => {
      const d = this.date(r[map.date]);
      const profit = this.num(r[map.profit]);
      if (!d || isNaN(profit)) {
        errors.push(i + 2);
        rejected.push({ row: i + 2, reason: !d ? 'fecha no válida' : 'beneficio no válido' });
        return;
      }
      const dirRaw = String(r[map.direction] ?? '').toLowerCase();
      const symbol = String(r[map.symbol] ?? '—').toUpperCase();
      const entry = this.num(r[map.entry]);
      // id estable: columna id si existe; si no, huella fecha+par+entrada+beneficio
      // (reimportar el mismo registro VWAP deduplica igual).
      const rawId = map.id != null ? String(r[map.id] ?? '').trim() : '';
      const id = rawId ? 'imp-' + rawId
        : 'imp-' + [d.toISOString(), symbol, isNaN(entry) ? '' : entry, profit].join('|');
      let rMult = map.r != null ? this.num(r[map.r]) : NaN;
      const risk = map.risk != null ? this.num(r[map.risk]) : NaN;
      if (isNaN(rMult) && isFinite(risk) && risk > 0) rMult = profit / risk;
      const entRaw = map.entrable != null ? String(r[map.entrable] ?? '').trim().toLowerCase() : '';
      trades.push({
        id, date: d.toISOString(), symbol,
        direction: /sell|short|venta|corta/.test(dirRaw) ? 'VENTA' : 'COMPRA',
        entry, exit: this.num(r[map.exit]),
        volume: this.num(r[map.volume]), profit,
        strategy: map.strategy != null ? String(r[map.strategy] ?? '').trim() : '',
        r: isFinite(rMult) ? rMult : null,
        // Solo ⭐/★ o valor exacto: «sin sesgo» o «extra» NO son entrable (T-008).
        entrable: entRaw.includes('⭐') || entRaw.includes('★') ||
          /^(sí|si|true|1|entrable|x|yes)$/.test(entRaw)
      });
    });
    return { trades, errors, rejected };
  }  ,
  // Dedupe contra lo ya guardado Y dentro del propio lote (T-008):
  // la primera aparición entra; las repetidas cuentan como duplicadas.
  dedupe(trades, existingIds) {
    const seen = new Set(existingIds || []);
    const fresh = [];
    let duplicates = 0;
    for (const t of trades) {
      if (seen.has(t.id)) duplicates++;
      else { seen.add(t.id); fresh.push(t); }
    }
    return { fresh, duplicates };
  },
  // Exporta las operaciones a CSV compatible con el propio importador
  toCSV(trades) {
    const esc = v => { const s = String(v ?? ''); return /[",;\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const head = 'Fecha,Instrumento,Dirección,Entrada,Salida,Volumen,Estrategia,Beneficio,R,Entrable';
    const lines = [...trades].sort((a, b) => new Date(a.date) - new Date(b.date)).map(t =>
      [t.date.slice(0, 16).replace('T', ' '), t.symbol, t.direction,
       isNaN(t.entry) ? '' : t.entry, isNaN(t.exit) ? '' : t.exit,
       isNaN(t.volume) ? '' : t.volume, t.strategy || '', t.profit, isFinite(t.r) ? t.r : '', t.entrable ? '⭐' : ''].map(esc).join(','));
    return [head, ...lines].join('\n') + '\n';
  },
  // Valida una copia JSON importada: devuelve estado limpio o null si no vale
  validateState(data) {
    if (!data || !Array.isArray(data.trades)) return null;
    const trades = [];
    for (const t of data.trades) {
      const d = this.date(t && t.date);
      const profit = this.num(t && t.profit);
      if (!d || isNaN(profit)) return null;
      // Fecha ISO de la propia app se conserva idéntica (ida/vuelta exacta, T-008)
      const iso = (typeof t.date === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(t.date))
        ? t.date : d.toISOString();
      trades.push({ id: String(t.id || d.getTime()), date: iso,
        symbol: String(t.symbol || '—').toUpperCase(),
        direction: t.direction === 'VENTA' ? 'VENTA' : 'COMPRA',
        entry: this.num(t.entry), exit: this.num(t.exit), volume: this.num(t.volume),
        strategy: String(t.strategy || ''), profit,
        r: isFinite(this.num(t.r)) ? this.num(t.r) : null,
        entrable: !!t.entrable,
        shot: (typeof t.shot === 'string' && t.shot.startsWith('data:image/')) ? t.shot : undefined });
    }
    const settings = (data.settings && typeof data.settings === 'object') ? data.settings : {};
    return { trades,
      psychology: (data.psychology && typeof data.psychology === 'object') ? data.psychology : {},
      settings: { capital: this.num(settings.capital) || 1000,
                  riskPct: this.num(settings.riskPct) || 1,
                  currency: String(settings.currency || '€') } };
  }
};
if (typeof module !== 'undefined') module.exports = Importer;
