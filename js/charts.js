// Gráficos con canvas propio, sin librerías ni CDN. v3: rejilla suave,
// relleno degradado, extremos marcados y tooltip al pasar el ratón/tocar.
const Charts = {
  _tip: null,
  _tooltip() {
    if (!this._tip) {
      this._tip = document.createElement('div');
      this._tip.className = 'chart-tip';
      document.body.appendChild(this._tip);
    }
    return this._tip;
  },
  _hover(canvas, points, fmt) { // points: [{x, y, label}] en px CSS
    const tip = this._tooltip();
    const move = e => {
      const r = canvas.getBoundingClientRect();
      const mx = (e.touches ? e.touches[0].clientX : e.clientX) - r.left;
      let best = null;
      points.forEach(p => { if (!best || Math.abs(p.x - mx) < Math.abs(best.x - mx)) best = p; });
      if (!best) return;
      tip.textContent = fmt(best);
      tip.style.left = (r.left + best.x) + 'px';
      tip.style.top = (r.top + best.y) + 'px';
      tip.style.opacity = '1';
    };
    canvas.onmousemove = move;
    canvas.ontouchmove = move;
    canvas.onmouseleave = () => tip.style.opacity = '0';
    canvas.ontouchend = () => tip.style.opacity = '0';
  },
  _frame(ctx, min, max, Y) { // rejilla horizontal + etiquetas de valor
    const { c, w } = ctx;
    c.font = '11px Inter, system-ui, sans-serif'; c.textAlign = 'left';
    for (let i = 0; i <= 4; i++) {
      const v = min + (max - min) * i / 4, y = Y(v);
      c.strokeStyle = 'rgba(148,170,205,.10)'; c.lineWidth = 1;
      c.beginPath(); c.moveTo(44, y); c.lineTo(w - 8, y); c.stroke();
      c.fillStyle = '#64748e'; c.fillText(Math.round(v).toLocaleString('es-ES'), 4, y + 4);
    }
  },
  _scale(vals, w, h) {
    const min0 = Math.min(...vals), max0 = Math.max(...vals);
    const pad = (max0 - min0) * 0.12 || Math.abs(max0) * 0.1 || 1;
    const min = min0 - pad, max = max0 + pad;
    return { min, max, Y: v => h - 26 - (v - min) / (max - min) * (h - 52) };
  },
  line(canvas, points) {
    const ctx = this._setup(canvas); if (!ctx) return;
    const { c, w, h } = ctx;
    if (points.length < 2) return this._empty(ctx, 'Sin datos todavía: sube tu archivo o carga el ejemplo.');
    const vals = points.map(p => p.bal);
    const { min, max, Y } = this._scale(vals, w, h);
    const X = i => 48 + i / (points.length - 1) * (w - 62);
    this._frame(ctx, min, max, Y);
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!reduced && !canvas.dataset.animated) {
      canvas.dataset.animated = '1';
      const t0 = performance.now(), dur = 750;
      const step = now => {
        const k = Math.min(1, (now - t0) / dur);
        c.save(); c.beginPath(); c.rect(0, 0, w * (1 - Math.pow(1 - k, 3)), h); c.clip();
        this._drawLine(ctx, points, X, Y, vals); c.restore();
        if (k < 1) requestAnimationFrame(step); else this.line(canvas, points);
      };
      requestAnimationFrame(step);
      this._hover(canvas, points.map((p, i) => ({ x: X(i), y: Y(p.bal), v: p.bal })),
        p => 'Capital: ' + p.v.toFixed(2));
      return;
    }
    this._drawLine(ctx, points, X, Y, vals);
    this._hover(canvas, points.map((p, i) => ({ x: X(i), y: Y(p.bal), v: p.bal })),
      p => 'Capital: ' + p.v.toFixed(2));
  },
  _drawLine(ctx, points, X, Y, vals) {
    const { c, w, h } = ctx;
    const up = vals[vals.length - 1] >= vals[0];
    const col = up ? '#34D399' : '#FB7185';
    const grad = c.createLinearGradient(0, 10, 0, h - 20);
    grad.addColorStop(0, up ? 'rgba(52,211,153,.34)' : 'rgba(251,113,133,.34)');
    grad.addColorStop(1, 'rgba(52,211,153,0)');
    c.beginPath();
    points.forEach((p, i) => i ? c.lineTo(X(i), Y(p.bal)) : c.moveTo(X(i), Y(p.bal)));
    c.lineTo(X(points.length - 1), h - 26); c.lineTo(X(0), h - 26); c.closePath();
    c.fillStyle = grad; c.fill();
    c.strokeStyle = col; c.lineWidth = 2.4; c.lineJoin = 'round';
    c.shadowColor = col; c.shadowBlur = 9; c.beginPath();
    points.forEach((p, i) => i ? c.lineTo(X(i), Y(p.bal)) : c.moveTo(X(i), Y(p.bal)));
    c.stroke(); c.shadowBlur = 0;
    const last = points[points.length - 1];
    c.fillStyle = col; c.beginPath();
    c.arc(X(points.length - 1), Y(last.bal), 4.5, 0, 7); c.fill();
    c.strokeStyle = '#0B1020'; c.lineWidth = 2; c.stroke();
  },
  multiLine(canvas, series) { // series: [{label,color,points:[],dash}]
    const ctx = this._setup(canvas); if (!ctx) return;
    const { c, w, h } = ctx;
    const all = series.flatMap(s => s.points);
    if (all.length < 2) return this._empty(ctx, 'Sin datos todavía: sube tu archivo o carga el ejemplo.');
    const { min, max, Y } = this._scale(all, w, h);
    const n = Math.max(...series.map(s => s.points.length));
    const X = i => 48 + i / (n - 1) * (w - 62);
    this._frame(ctx, min, max, Y);
    series.forEach(s => {
      c.strokeStyle = s.color; c.lineWidth = s.dash ? 1.8 : 2.4; c.lineJoin = 'round';
      c.setLineDash(s.dash ? [6, 5] : []);
      if (!s.dash) { c.shadowColor = s.color; c.shadowBlur = 7; }
      c.beginPath();
      s.points.forEach((v, i) => i ? c.lineTo(X(i), Y(v)) : c.moveTo(X(i), Y(v)));
      c.stroke(); c.setLineDash([]); c.shadowBlur = 0;
      const lv = s.points[s.points.length - 1];
      c.fillStyle = s.color; c.beginPath(); c.arc(X(s.points.length - 1), Y(lv), 3.6, 0, 7); c.fill();
    });
    c.font = '12px Inter, system-ui, sans-serif'; c.textAlign = 'left';
    let lx = 48;
    series.forEach(s => {
      c.fillStyle = s.color; c.beginPath(); c.roundRect(lx, 2, 16, 4, 2); c.fill();
      c.fillStyle = '#eef2f8'; c.fillText(s.label, lx + 21, 10);
      lx += 29 + c.measureText(s.label).width + 20;
    });
    const real = series[0].points;
    this._hover(canvas, real.map((v, i) => ({ x: X(i), y: Y(v), i })),
      p => series.map(s => s.label + ': ' + s.points[p.i].toFixed(0)).join(' · '));
  },
  fan(canvas, bands, real) { // abanico Montecarlo p5-p95 + mediana + curva real
    const ctx = this._setup(canvas); if (!ctx) return;
    const { c, w, h } = ctx;
    const all = [...bands.p5, ...bands.p95, ...(real || [])];
    if (all.length < 2) return this._empty(ctx, 'Sin datos todavía: sube tu archivo o carga el ejemplo.');
    const { min, max, Y } = this._scale(all, w, h);
    const n = bands.p50.length;
    const X = i => 48 + i / (n - 1) * (w - 62);
    this._frame(ctx, min, max, Y);
    const grad = c.createLinearGradient(0, 10, 0, h - 20);
    grad.addColorStop(0, 'rgba(124,108,255,.38)');
    grad.addColorStop(1, 'rgba(34,211,238,.08)');
    c.fillStyle = grad; c.beginPath();
    bands.p95.forEach((v, i) => i ? c.lineTo(X(i), Y(v)) : c.moveTo(X(i), Y(v)));
    [...bands.p5].reverse().forEach((v, i) => c.lineTo(X(n - 1 - i), Y(v)));
    c.closePath(); c.fill();
    const draw = (pts, color, dash, glow) => {
      c.strokeStyle = color; c.lineWidth = 2.3; c.lineJoin = 'round';
      c.setLineDash(dash || []);
      if (glow) { c.shadowColor = color; c.shadowBlur = 8; }
      c.beginPath();
      pts.forEach((v, i) => i ? c.lineTo(X(i), Y(v)) : c.moveTo(X(i), Y(v)));
      c.stroke(); c.setLineDash([]); c.shadowBlur = 0;
    };
    draw(bands.p95, 'rgba(124,108,255,.65)');
    draw(bands.p5, 'rgba(124,108,255,.65)');
    draw(bands.p50, '#a89bff', [6, 5]);
    if (real && real.length > 1) draw(real, '#00e887', null, true);
    c.font = '12px Inter, system-ui, sans-serif'; c.textAlign = 'left';
    c.fillStyle = '#a89bff'; c.fillText('— Mediana Montecarlo (banda 5-95 %)', 48, 12);
    if (real && real.length > 1) { c.fillStyle = '#00e887'; c.fillText('— Tu curva real', 48, 29); }
    this._hover(canvas, bands.p50.map((v, i) => ({ x: X(i), y: Y(v), i })),
      p => 'p5 ' + bands.p5[p.i].toFixed(0) + ' · mediana ' + bands.p50[p.i].toFixed(0) + ' · p95 ' + bands.p95[p.i].toFixed(0));
  },
  bars(canvas, items) { // items: [{key, pnl}]
    const ctx = this._setup(canvas); if (!ctx) return;
    const { c, w, h } = ctx;
    if (!items.length) return this._empty(ctx, 'Sin datos todavía.');
    const max = Math.max(...items.map(i => Math.abs(i.pnl)), 1);
    const bw = (w - 24) / items.length;
    const zeroY = h / 2;
    c.strokeStyle = 'rgba(148,170,205,.16)'; c.lineWidth = 1;
    [0.25, 0.75].forEach(f => {
      c.beginPath(); c.moveTo(8, h * f); c.lineTo(w - 8, h * f); c.stroke();
    });
    c.strokeStyle = 'rgba(148,170,205,.4)';
    c.beginPath(); c.moveTo(8, zeroY); c.lineTo(w - 8, zeroY); c.stroke();
    const pts = [];
    items.forEach((it, i) => {
      const bh = Math.max(Math.abs(it.pnl) / max * (h / 2 - 30), it.pnl ? 3 : 0);
      const x = 12 + i * bw + 3, bwv = Math.max(bw - 7, 4);
      const y = it.pnl >= 0 ? zeroY - bh : zeroY;
      const grad = c.createLinearGradient(0, y, 0, y + bh);
      if (it.pnl >= 0) { grad.addColorStop(0, '#00e887'); grad.addColorStop(1, 'rgba(0,179,104,.55)'); }
      else { grad.addColorStop(0, 'rgba(214,31,66,.55)'); grad.addColorStop(1, '#ff3b5c'); }
      c.fillStyle = grad;
      c.shadowColor = it.pnl >= 0 ? 'rgba(0,232,135,.6)' : 'rgba(255,59,92,.6)';
      c.shadowBlur = 8;
      c.beginPath(); c.roundRect(x, y, bwv, bh, 4); c.fill();
      c.shadowBlur = 0;
      c.fillStyle = '#93a3ba'; c.font = '11px Inter, system-ui, sans-serif'; c.textAlign = 'center';
      c.fillText(String(it.key), 12 + i * bw + bw / 2, h - 7);
      pts.push({ x: 12 + i * bw + bw / 2, y: it.pnl >= 0 ? y : y + bh, it });
    });
    this._hover(canvas, pts, p => p.it.key + ': ' + (p.it.pnl >= 0 ? '+' : '') + p.it.pnl.toFixed(2));
  },
  _setup(canvas) {
    if (!canvas) return null;
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth, h = canvas.height;
    canvas.width = w * dpr; canvas.height = h * dpr; canvas.style.height = h + 'px';
    const c = canvas.getContext('2d'); c.scale(dpr, dpr);
    return { c, w, h };
  },
  _empty(ctx, txt) {
    const { c, w, h } = ctx;
    c.fillStyle = '#64748e'; c.font = '14px Inter, system-ui, sans-serif'; c.textAlign = 'center';
    c.fillText(txt, w / 2, h / 2);
  }
};
