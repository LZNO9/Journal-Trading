// Persistencia local: todo vive en el navegador del usuario.
const Store = {
  KEY: 'journalTradingV1',
  load() {
    try {
      const raw = localStorage.getItem(this.KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) { /* datos corruptos: empezar de cero */ }
    return { trades: [], psychology: {}, settings: { capital: 1000, riskPct: 1, currency: '€' } };
  },
  save(state) { localStorage.setItem(this.KEY, JSON.stringify(state)); },
  wipe() { localStorage.removeItem(this.KEY); }
};
if (typeof module !== 'undefined') module.exports = Store;
