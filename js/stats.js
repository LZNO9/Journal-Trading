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
  }
};
if (typeof module !== 'undefined') module.exports = Stats;
