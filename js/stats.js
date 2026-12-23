// Cálculos del journal. Sin dependencias, testeable en Node.
const Stats = {
  summary(trades) {
    const n = trades.length;
    const wins = trades.filter(t => t.profit > 0);
    const losses = trades.filter(t => t.profit < 0);
    const pnl = trades.reduce((s, t) => s + t.profit, 0);
    const grossWin = wins.reduce((s, t) => s + t.profit, 0);
    const grossLoss = Math.abs(losses.reduce((s, t) => s + t.profit, 0));
    const avgWin = wins.length ? grossWin / wins.length : 0;
    const avgLoss = losses.length ? grossLoss / losses.length : 0;
    let streak = 0, bestStreak = 0, worstStreak = 0, cur = 0;
    [...trades].sort((a, b) => new Date(a.date) - new Date(b.date)).forEach(t => {
      cur = t.profit > 0 ? (cur > 0 ? cur + 1 : 1) : t.profit < 0 ? (cur < 0 ? cur - 1 : -1) : cur;
      bestStreak = Math.max(bestStreak, cur); worstStreak = Math.min(worstStreak, cur);
    });
    streak = cur;
    return {
      n, wins: wins.length, losses: losses.length, pnl,
      winrate: n ? wins.length / n * 100 : 0,
      profitFactor: grossLoss ? grossWin / grossLoss : (grossWin ? Infinity : 0),
      avgWin, avgLoss,
      rMultiple: avgLoss ? avgWin / avgLoss : 0,
      expectancy: n ? pnl / n : 0,
      best: n ? Math.max(...trades.map(t => t.profit)) : 0,
      worst: n ? Math.min(...trades.map(t => t.profit)) : 0,
      streak, bestStreak, worstStreak
    };
  },
  equity(trades, capital) {
    let bal = capital; const pts = [{ date: null, bal }];
    [...trades].sort((a, b) => new Date(a.date) - new Date(b.date))
      .forEach(t => { bal += t.profit; pts.push({ date: t.date, bal }); });
    return pts;
  },
  drawdown(trades, capital) {
    if (!(capital > 0)) return null; // T-004: capital 0/negativo no es un 0 % válido
    let peak = capital, bal = capital, maxDD = 0;
    [...trades].sort((a, b) => new Date(a.date) - new Date(b.date)).forEach(t => {
      bal += t.profit; peak = Math.max(peak, bal);
      if (peak > 0) maxDD = Math.max(maxDD, (peak - bal) / peak * 100);
    });
    return maxDD;
  },
  groupBy(trades, keyFn) {
    const g = {};
    trades.forEach(t => {
      const k = keyFn(t);
      g[k] = g[k] || { key: k, n: 0, pnl: 0, wins: 0 };
      g[k].n++; g[k].pnl += t.profit; if (t.profit > 0) g[k].wins++;
    });
    return Object.values(g).sort((a, b) => b.pnl - a.pnl);
  },
  // Sesión por hora local del navegador (referencia orientativa para el usuario)
  sessionOf(dateIso) {
    const h = new Date(dateIso).getHours();
    if (h >= 0 && h < 8) return 'Asia (00–08h)';
    if (h >= 8 && h < 13) return 'Londres (08–13h)';
    if (h >= 13 && h < 22) return 'Nueva York (13–22h)';
    return 'Fuera de sesión (22–24h)';
  },
  // Desglose completo por grupo: n, P&L, winrate, esperanza y profit factor
  groupStats(trades, keyFn) {
    const g = {};
    trades.forEach(t => { const k = keyFn(t); (g[k] = g[k] || []).push(t); });
    return Object.entries(g).map(([key, list]) => {
      const s = this.summary(list);
      return { key, n: s.n, pnl: s.pnl, winrate: s.winrate,
               expectancy: s.expectancy, profitFactor: s.profitFactor };
    }).sort((a, b) => b.pnl - a.pnl);
  },
  period(trades) {
    if (!trades.length) return { n: 0, from: null, to: null };
    const dates = trades.map(t => t.date).sort();
    return { n: trades.length, from: dates[0].slice(0, 10), to: dates[dates.length - 1].slice(0, 10) };
  },
  dailyPnl(trades) {
    const m = {};
    trades.forEach(t => {
      const d = t.date.slice(0, 10);
      m[d] = m[d] || { date: d, pnl: 0, n: 0 };
      m[d].pnl += t.profit; m[d].n++;
    });
    return m;
  },
  // Tendencia: curva real, proyección con la esperanza por operación (dónde iba)
  // y curva sin errores (excluye operaciones de días con etiquetas de error en
  // Psicología; el eje x es el número de operación, la línea queda plana en las excluidas).
  trend(trades, capital, errorDays) {
    const sorted = [...trades].sort((a, b) => new Date(a.date) - new Date(b.date));
    const exp = sorted.length ? sorted.reduce((a, t) => a + t.profit, 0) / sorted.length : 0;
    const err = new Set(errorDays || []);
    let bal = capital, clean = capital, exclN = 0, exclPnl = 0;
    const real = [capital], proj = [capital], cleanCurve = [capital];
    sorted.forEach((t, i) => {
      bal += t.profit; real.push(bal);
      proj.push(capital + exp * (i + 1));
      if (err.has(t.date.slice(0, 10))) { exclN++; exclPnl += t.profit; }
      else clean += t.profit;
      cleanCurve.push(clean);
    });
    return { real, proj, clean: cleanCurve, expectancy: exp,
      finalReal: bal, finalProj: proj[proj.length - 1], finalClean: clean,
      excluded: exclN, excludedPnl: exclPnl, n: sorted.length };
  },
  // T-006: métricas en R. Sin R definido, la operación se excluye y se declara.
  rStats(trades) {
    const withR = trades.filter(t => t.r != null && isFinite(t.r));
    const seg = list => {
      const lr = list.filter(t => t.r != null && isFinite(t.r));
      const sum = this.summary(list);
      const totalR = lr.reduce((a, t) => a + t.r, 0);
      const gW = lr.filter(t => t.r > 0).reduce((a, t) => a + t.r, 0);
      const gL = Math.abs(lr.filter(t => t.r < 0).reduce((a, t) => a + t.r, 0));
      let peak = 0, bal = 0, ddR = 0;
      [...lr].sort((a, b) => new Date(a.date) - new Date(b.date)).forEach(t => {
        bal += t.r; peak = Math.max(peak, bal); ddR = Math.max(ddR, peak - bal);
      });
      return { n: list.length, nR: lr.length, sinR: list.length - lr.length,
        pnl: sum.pnl, winrate: sum.winrate, totalR,
        expectancyR: lr.length ? totalR / lr.length : 0,
        profitFactorR: gL ? gW / gL : (gW ? Infinity : 0), drawdownR: ddR };
    };
    return { ...seg(trades),
      entrable: seg(trades.filter(t => t.entrable)),
      resto: seg(trades.filter(t => !t.entrable)) };
  },
  // T-006: filtros combinables estrategia/par/sesión/fecha
  filterTrades(trades, f) {
    f = f || {};
    return trades.filter(t =>
      (!f.strategy || (t.strategy || '') === f.strategy) &&
      (!f.symbol || t.symbol === f.symbol) &&
      (!f.session || this.sessionOf(t.date) === f.session) &&
      (!f.from || t.date.slice(0, 10) >= f.from) &&
      (!f.to || t.date.slice(0, 10) <= f.to));
  },
  percentile(sortedArr, q) {
    if (!sortedArr.length) return 0;
    const i = Math.min(sortedArr.length - 1, Math.max(0, Math.floor(q * sortedArr.length)));
    return sortedArr[i];
  },
  // Montecarlo: bootstrap con reemplazo. Cada simulación sortea n operaciones
  // de tu historial (pueden repetirse) y reconstruye la curva. Mide qué rango
  // de capital final y drawdown es probable si tu ventaja se mantiene.
  montecarlo(trades, capital, sims, rng) {
    sims = sims || 2000; rng = rng || Math.random;
    const profits = trades.map(t => t.profit);
    const n = profits.length;
    if (!n) return null;
    const finals = [], dds = [], paths = [];
    for (let s = 0; s < sims; s++) {
      let bal = capital, peak = capital, maxDD = 0;
      const path = [capital];
      for (let i = 0; i < n; i++) {
        bal += profits[Math.floor(rng() * n)];
        peak = Math.max(peak, bal);
        if (peak > 0) maxDD = Math.max(maxDD, (peak - bal) / peak * 100);
        path.push(bal);
      }
      finals.push(bal); dds.push(maxDD); paths.push(path);
    }
    finals.sort((a, b) => a - b); dds.sort((a, b) => a - b);
    const bands = { p5: [], p50: [], p95: [] };
    for (let i = 0; i <= n; i++) {
      const col = paths.map(p => p[i]).sort((a, b) => a - b);
      bands.p5.push(this.percentile(col, 0.05));
      bands.p50.push(this.percentile(col, 0.50));
      bands.p95.push(this.percentile(col, 0.95));
    }
    return { n, sims, bands,
      final: { p5: this.percentile(finals, .05), p50: this.percentile(finals, .5), p95: this.percentile(finals, .95) },
      dd: { p5: this.percentile(dds, .05), p50: this.percentile(dds, .5), p95: this.percentile(dds, .95) },
      probProfit: finals.filter(f => f > capital).length / sims * 100,
      probRuin: finals.filter(f => f <= 0).length / sims * 100 };
  }
};
if (typeof module !== 'undefined') module.exports = Stats;
