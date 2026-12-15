// Gráficos con canvas propio, sin librerías ni CDN.
const Charts = {
  line(canvas, points) {
    const ctx = this._setup(canvas); if (!ctx) return;
    const { w, h } = ctx;
    if (points.length < 2) return this._empty(ctx, 'Sin datos todavía');
    const vals = points.map(p => p.bal);
    const min = Math.min(...vals), max = Math.max(...vals), pad = (max - min) * 0.1 || 1;
    ctx.c.strokeStyle = '#2f81f7'; ctx.c.lineWidth = 2; ctx.c.beginPath();
    points.forEach((p, i) => {
      const x = i / (points.length - 1) * (w - 20) + 10;
      const y = h - 15 - (p.bal - min + pad) / (max - min + 2 * pad) * (h - 30);
      i ? ctx.c.lineTo(x, y) : ctx.c.moveTo(x, y);
    });
    ctx.c.stroke();
    ctx.c.fillStyle = '#8b949e'; ctx.c.font = '12px system-ui';
    ctx.c.fillText(max.toFixed(0), 10, 14); ctx.c.fillText(min.toFixed(0), 10, h - 4);
  },
  multiLine(canvas, series) { // series: [{label,color,points:[],dash}]
    const ctx = this._setup(canvas); if (!ctx) return;
    const { w, h } = ctx;
    const all = series.flatMap(s => s.points);
    if (all.length < 2) return this._empty(ctx, 'Sin datos todavía');
    const min = Math.min(...all), max = Math.max(...all), pad = (max - min) * 0.1 || 1;
    const n = Math.max(...series.map(s => s.points.length));
    const X = i => i / (n - 1) * (w - 20) + 10;
    const Y = v => h - 22 - (v - min + pad) / (max - min + 2 * pad) * (h - 44);
    series.forEach(s => {
      ctx.c.strokeStyle = s.color; ctx.c.lineWidth = 2;
      ctx.c.setLineDash(s.dash ? [6, 5] : []); ctx.c.beginPath();
      s.points.forEach((v, i) => i ? ctx.c.lineTo(X(i), Y(v)) : ctx.c.moveTo(X(i), Y(v)));
      ctx.c.stroke(); ctx.c.setLineDash([]);
    });
    ctx.c.font = '12px system-ui'; ctx.c.textAlign = 'left';
    let lx = 10;
    series.forEach(s => {
      ctx.c.fillStyle = s.color; ctx.c.fillRect(lx, 4, 14, 3);
      ctx.c.fillStyle = '#e6edf3'; ctx.c.fillText(s.label, lx + 18, 12);
      lx += 24 + ctx.c.measureText(s.label).width + 18;
    });
    ctx.c.fillStyle = '#8b949e';
    ctx.c.fillText(max.toFixed(0), 10, 26); ctx.c.fillText(min.toFixed(0), 10, h - 6);
  },
  fan(canvas, bands, real) { // abanico Montecarlo p5-p95 + mediana + curva real
    const ctx = this._setup(canvas); if (!ctx) return;
    const { w, h } = ctx;
    const all = [...bands.p5, ...bands.p95, ...(real || [])];
    if (all.length < 2) return this._empty(ctx, 'Sin datos todavía');
    const min = Math.min(...all), max = Math.max(...all), pad = (max - min) * 0.1 || 1;
    const n = bands.p50.length;
    const X = i => i / (n - 1) * (w - 20) + 10;
    const Y = v => h - 22 - (v - min + pad) / (max - min + 2 * pad) * (h - 44);
    ctx.c.fillStyle = 'rgba(47,129,247,0.18)'; ctx.c.beginPath();
    bands.p95.forEach((v, i) => i ? ctx.c.lineTo(X(i), Y(v)) : ctx.c.moveTo(X(i), Y(v)));
    [...bands.p5].reverse().forEach((v, i) => ctx.c.lineTo(X(n - 1 - i), Y(v)));
    ctx.c.closePath(); ctx.c.fill();
    const draw = (pts, color, dash) => {
      ctx.c.strokeStyle = color; ctx.c.lineWidth = 2; ctx.c.setLineDash(dash || []);
      ctx.c.beginPath();
      pts.forEach((v, i) => i ? ctx.c.lineTo(X(i), Y(v)) : ctx.c.moveTo(X(i), Y(v)));
      ctx.c.stroke(); ctx.c.setLineDash([]);
    };
    draw(bands.p50, '#2f81f7', [6, 5]);
    if (real && real.length > 1) draw(real, '#3fb950');
    ctx.c.font = '12px system-ui'; ctx.c.textAlign = 'left';
    ctx.c.fillStyle = '#2f81f7'; ctx.c.fillText('— Mediana Montecarlo (banda 5-95 %)', 10, 12);
    if (real && real.length > 1) { ctx.c.fillStyle = '#3fb950'; ctx.c.fillText('— Tu curva real', 10, 28); }
    ctx.c.fillStyle = '#8b949e';
    ctx.c.fillText(max.toFixed(0), w - 50, 14); ctx.c.fillText(min.toFixed(0), w - 50, h - 6);
  },
  bars(canvas, items) { // items: [{key, pnl}]
    const ctx = this._setup(canvas); if (!ctx) return;
    const { w, h } = ctx;
    if (!items.length) return this._empty(ctx, 'Sin datos todavía');
    const max = Math.max(...items.map(i => Math.abs(i.pnl)), 1);
    const bw = (w - 20) / items.length;
    const zeroY = h / 2;
    ctx.c.strokeStyle = '#30363d'; ctx.c.beginPath(); ctx.c.moveTo(0, zeroY); ctx.c.lineTo(w, zeroY); ctx.c.stroke();
    items.forEach((it, i) => {
      const bh = Math.abs(it.pnl) / max * (h / 2 - 24);
      ctx.c.fillStyle = it.pnl >= 0 ? '#3fb950' : '#f85149';
      ctx.c.fillRect(10 + i * bw + 2, it.pnl >= 0 ? zeroY - bh : zeroY, bw - 4, bh);
      ctx.c.fillStyle = '#8b949e'; ctx.c.font = '11px system-ui'; ctx.c.textAlign = 'center';
      ctx.c.fillText(String(it.key), 10 + i * bw + bw / 2, h - 6);
    });
  },
  _setup(canvas) {
    if (!canvas) return null;
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth, h = canvas.height;
    canvas.width = w * dpr; canvas.style.height = h + 'px';
    const c = canvas.getContext('2d'); c.scale(dpr, dpr);
    return { c, w, h };
  },
  _empty(ctx, txt) {
    ctx.c.fillStyle = '#8b949e'; ctx.c.font = '14px system-ui';
    ctx.c.fillText(txt, 16, 30);
  }
};
