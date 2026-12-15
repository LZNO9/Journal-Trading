// Apartado IA «trae tu propia clave» (BYOK).
// La clave del usuario se guarda SOLO en su navegador (localStorage, clave
// separada del journal) y solo se envía al proveedor que él elige, en la
// petición que él lanza. Nunca viaja a ningún otro sitio: no hay servidor.
// A los proveedores se les manda un resumen compacto de agregados del
// journal, no el historial operación a operación.
const AI = {
  KEY: 'journalTradingAI',
  PROVIDERS: {
    openai: { label:'OpenAI', baseUrl:'https://api.openai.com/v1', model:'gpt-4o-mini',
      models:['gpt-4o-mini','gpt-4o','gpt-4.1-mini'],
      help:'Clave en platform.openai.com → API keys. Necesitas saldo; el coste corre de tu cuenta.' },
    anthropic: { label:'Anthropic (Claude)', baseUrl:'https://api.anthropic.com/v1', model:'claude-sonnet-4-5',
      models:['claude-sonnet-4-5','claude-haiku-4-5','claude-opus-4-5'],
      help:'Clave en console.anthropic.com → API keys. Necesitas saldo; el coste corre de tu cuenta.' },
    gemini: { label:'Google Gemini', baseUrl:'https://generativelanguage.googleapis.com/v1beta/openai', model:'gemini-2.5-flash',
      models:['gemini-2.5-flash','gemini-2.5-pro'],
      help:'Clave gratuita o de pago en Google AI Studio (aistudio.google.com → Get API key). Endpoint compatible con OpenAI de Google.' },
    xai: { label:'xAI (Grok)', baseUrl:'https://api.x.ai/v1', model:'grok-4',
      models:['grok-4','grok-4-fast','grok-3-mini'],
      help:'Clave en console.x.ai → API Keys. Necesitas saldo; el coste corre de tu cuenta.' },
    deepseek: { label:'DeepSeek', baseUrl:'https://api.deepseek.com', model:'deepseek-chat',
      models:['deepseek-chat','deepseek-reasoner'],
      help:'Clave en platform.deepseek.com → API keys. Ojo: su URL base va sin /v1.' },
    mistral: { label:'Mistral', baseUrl:'https://api.mistral.ai/v1', model:'mistral-large-latest',
      models:['mistral-large-latest','mistral-medium-latest','mistral-small-latest'],
      help:'Clave en console.mistral.ai → API Keys. Necesitas saldo o plan; el coste corre de tu cuenta.' },
    groq: { label:'Groq', baseUrl:'https://api.groq.com/openai/v1', model:'llama-3.3-70b-versatile',
      models:['llama-3.3-70b-versatile','llama-3.1-8b-instant'],
      help:'Clave en console.groq.com → API Keys. Tiene nivel gratuito con límites.' },
    openrouter: { label:'OpenRouter', baseUrl:'https://openrouter.ai/api/v1', model:'openai/gpt-4o-mini',
      models:['openai/gpt-4o-mini','anthropic/claude-sonnet-4.5','google/gemini-2.5-flash','deepseek/deepseek-chat'],
      help:'Una clave para muchos modelos: openrouter.ai → Keys. El modelo se escribe como proveedor/modelo.' },
    together: { label:'Together AI', baseUrl:'https://api.together.xyz/v1', model:'meta-llama/Llama-3.3-70B-Instruct-Turbo',
      models:['meta-llama/Llama-3.3-70B-Instruct-Turbo','deepseek-ai/DeepSeek-V3'],
      help:'Clave en api.together.xyz → API Keys. Necesitas saldo; el coste corre de tu cuenta.' },
    perplexity: { label:'Perplexity (Sonar)', baseUrl:'https://api.perplexity.ai', model:'sonar',
      models:['sonar','sonar-pro','sonar-reasoning-pro'],
      help:'Clave en perplexity.ai → Settings → API. Modelos Sonar con búsqueda web; su URL base va sin /v1.' },
    cohere: { label:'Cohere', baseUrl:'https://api.cohere.com/compatibility/v1', model:'command-a-03-2025',
      models:['command-a-03-2025','command-r-plus-08-2024','command-r-08-2024'],
      help:'Clave en dashboard.cohere.com → API Keys. Usa su endpoint de compatibilidad con OpenAI.' },
    ollama: { label:'Ollama (local, en tu ordenador)', baseUrl:'http://localhost:11434/v1', model:'llama3.1',
      models:['llama3.1','qwen2.5','mistral'], keyOptional:true, local:true,
      help:'Sin clave y sin coste: Ollama debe estar corriendo en tu ordenador con el modelo descargado (ollama pull llama3.1). Si el navegador bloquea localhost, arranca Ollama con OLLAMA_ORIGINS=*.' },
    lmstudio: { label:'LM Studio (local, en tu ordenador)', baseUrl:'http://localhost:1234/v1', model:'',
      models:[], keyOptional:true, local:true,
      help:'Sin clave y sin coste: en LM Studio carga un modelo, arranca el servidor local y escribe aquí su nombre exacto. Activa CORS en el servidor si el navegador lo bloquea.' },
    compatible: { label:'Personalizada (compatible con OpenAI)', baseUrl:'', model:'',
      models:[],
      help:'Cualquier otro proveedor o pasarela compatible con la API de OpenAI: escribe su URL base, tu clave y el modelo tal como lo pide.' }
  },

  load() {
    try {
      const raw = localStorage.getItem(this.KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) { /* corrupto: empezar de cero */ }
    return { provider: 'openai', apiKey: '', baseUrl: '', model: '' };
  },
  save(cfg) { localStorage.setItem(this.KEY, JSON.stringify(cfg)); },
  wipe() { localStorage.removeItem(this.KEY); },

  // --- Resumen compacto de agregados (nunca miles de operaciones) ---
  buildSummary(state, Stats) {
    const trades = state.trades || [];
    const s = Stats.summary(trades);
    const cur = (state.settings && state.settings.currency) || '€';
    const r2 = v => Math.round(v * 100) / 100;
    const group = keyFn => Stats.groupBy(trades, keyFn).slice(0, 12).map(g => ({
      clave: g.key, operaciones: g.n, pnl: r2(g.pnl),
      winrate_pct: g.n ? Math.round(g.wins / g.n * 100) : 0
    }));
    const daily = Object.values(Stats.dailyPnl(trades)).sort((a, b) => a.date < b.date ? -1 : 1);
    const psyEntries = Object.entries(state.psychology || {}).sort();
    const tagStats = {};
    psyEntries.forEach(([d, p]) => (p.tags || []).forEach(tag => {
      tagStats[tag] = tagStats[tag] || { etiqueta: tag, dias: 0, pnl_esos_dias: 0 };
      tagStats[tag].dias++;
      tagStats[tag].pnl_esos_dias += (daily.find(x => x.date === d) || { pnl: 0 }).pnl;
    }));
    Object.values(tagStats).forEach(t => t.pnl_esos_dias = r2(t.pnl_esos_dias));
    const moods = {}, plans = {};
    psyEntries.forEach(([, p]) => {
      if (p.mood) moods[p.mood] = (moods[p.mood] || 0) + 1;
      if (p.plan) plans[p.plan] = (plans[p.plan] || 0) + 1;
    });
    // Últimos 7 días con operativa, agregados por día (no operación a operación)
    const lastDays = daily.slice(-7).map(d => ({ fecha: d.date, pnl: r2(d.pnl), operaciones: d.n }));
    const capital = (state.settings && state.settings.capital) || 0;
    return {
      moneda: cur,
      capital_inicial: capital,
      capital_actual: r2(capital + s.pnl),
      riesgo_objetivo_pct: (state.settings && state.settings.riskPct) || null,
      operaciones: s.n,
      dias_operados: daily.length,
      periodo: daily.length ? { desde: daily[0].date, hasta: daily[daily.length - 1].date } : null,
      pnl_total: r2(s.pnl),
      winrate_pct: r2(s.winrate),
      profit_factor: isFinite(s.profitFactor) ? r2(s.profitFactor) : null,
      ganancia_media: r2(s.avgWin),
      perdida_media: r2(s.avgLoss),
      r_medio: r2(s.rMultiple),
      esperanza_por_operacion: r2(s.expectancy),
      mejor_operacion: r2(s.best),
      peor_operacion: r2(s.worst),
      mejor_racha: s.bestStreak,
      peor_racha: s.worstStreak,
      drawdown_maximo_pct: r2(Stats.drawdown(trades, capital)),
      por_instrumento: group(t => t.symbol),
      por_estrategia: group(t => t.strategy || '(sin estrategia)'),
      por_direccion: group(t => t.direction || '(sin dirección)'),
      por_hora: group(t => new Date(t.date).getHours() + 'h'),
      ultimos_dias: lastDays,
      psicologia: {
        dias_registrados: psyEntries.length,
        estados: moods,
        plan_seguido: plans,
        errores: Object.values(tagStats).sort((a, b) => a.pnl_esos_dias - b.pnl_esos_dias),
        notas_recientes: psyEntries.slice(-5).map(([d, p]) => ({
          fecha: d, estado: p.mood || null, plan: p.plan || null,
          etiquetas: p.tags || [], nota: (p.note || '').slice(0, 280)
        }))
      }
    };
  },

  // Solo la última semana (lunes a hoy), mismo formato compacto
  buildWeekSummary(state, Stats) {
    const now = new Date(); const monday = new Date(now);
    monday.setDate(now.getDate() - ((now.getDay() + 6) % 7)); monday.setHours(0, 0, 0, 0);
    const weekState = {
      trades: (state.trades || []).filter(t => new Date(t.date) >= monday),
      psychology: Object.fromEntries(Object.entries(state.psychology || {})
        .filter(([d]) => new Date(d) >= monday)),
      settings: state.settings
    };
    return this.buildSummary(weekState, Stats);
  },

  SYSTEM: 'Eres un analista de operativa para un journal de trading. Respondes en español, ' +
    'directo y concreto, separando hechos (de los datos) de inferencias. Nada de recomendaciones ' +
    'de compra o venta ni promesas de rentabilidad: analizas proceso, riesgo, patrones y psicología. ' +
    'Si la muestra es pequeña, dilo. Usa cifras de los datos que se te dan, no inventes.',

  PROMPTS: {
    operativa: 'Analiza mi operativa con estos agregados de mi journal: qué funciona, qué no, ' +
      'riesgo real frente a mi objetivo, y las 3 mejoras de proceso con más impacto.',
    semana: 'Revisa mi semana de operativa con estos agregados: cómo fue, qué se repitió, ' +
      'disciplina y un solo foco concreto para la semana que viene.',
    patrones: 'Detecta patrones de errores en estos agregados: qué etiquetas de psicología, ' +
      'instrumentos, horas o direcciones me cuestan más, y qué regla simple cortaría cada patrón.'
  },

  // --- Construcción de payloads por proveedor (testeable sin red) ---
  buildRequest(cfg, system, userText) {
    const provider = cfg.provider || 'openai';
    const preset = this.PROVIDERS[provider] || this.PROVIDERS.openai;
    const base = (cfg.baseUrl || preset.baseUrl || '').replace(/\/+$/, '');
    const model = cfg.model || preset.model;
    if (!base) throw new Error('Falta la URL base de tu pasarela.');
    if (!model) throw new Error('Falta el nombre del modelo.');
    if (provider === 'anthropic') {
      return {
        url: base + '/messages',
        options: {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': cfg.apiKey,
            'anthropic-version': '2023-06-01',
            // Permite la llamada directa desde el navegador (CORS de Anthropic)
            'anthropic-dangerous-direct-browser-access': 'true'
          },
          body: JSON.stringify({
            model, max_tokens: 1500, system,
            messages: [{ role: 'user', content: userText }]
          })
        }
      };
    }
    // OpenAI y compatibles: /chat/completions
    return {
      url: base + '/chat/completions',
      options: {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ' + (cfg.apiKey || 'local')
        },
        body: JSON.stringify({
          model, max_tokens: 1500,
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: userText }
          ]
        })
      }
    };
  },

  extractText(provider, data) {
    if (provider === 'anthropic') {
      const blocks = (data && data.content) || [];
      return blocks.filter(b => b.type === 'text').map(b => b.text).join('\n').trim();
    }
    const msg = data && data.choices && data.choices[0] && data.choices[0].message;
    return ((msg && msg.content) || '').trim();
  },

  friendlyError(status, data, providerLabel) {
    const detail = (data && ((data.error && (data.error.message || data.error.type)) || data.message)) || '';
    if (status === 401 || status === 403)
      return 'Clave rechazada por ' + providerLabel + ' (error ' + status + '). Revisa que la clave sea correcta, esté activa y tenga saldo/permisos.' + (detail ? ' Detalle: ' + detail : '');
    if (status === 404)
      return 'No encontrado (404): revisa el nombre del modelo y, si usas pasarela, la URL base.' + (detail ? ' Detalle: ' + detail : '');
    if (status === 429)
      return 'Límite alcanzado en ' + providerLabel + ' (429): sin saldo, cuota agotada o demasiadas peticiones seguidas. Espera un poco o revisa tu cuenta.' + (detail ? ' Detalle: ' + detail : '');
    if (status >= 500)
      return providerLabel + ' ha devuelto un error de servidor (' + status + '). Prueba de nuevo en unos minutos.';
    return 'Error ' + status + ' de ' + providerLabel + '.' + (detail ? ' Detalle: ' + detail : '');
  },

  async ask(cfg, system, userText, fetchFn) {
    const preset0 = this.PROVIDERS[cfg.provider] || {};
    if (!cfg.apiKey && !preset0.keyOptional) throw new Error('Sin clave: pega tu clave de API arriba y guarda. Sin clave no se envía nada a ningún sitio.');
    const { url, options } = this.buildRequest(cfg, system, userText);
    const label = (this.PROVIDERS[cfg.provider] || {}).label || 'tu proveedor';
    let res;
    try {
      res = await (fetchFn || fetch)(url, options);
    } catch (e) {
      throw new Error('No se pudo contactar con ' + label + ' desde el navegador. Puede ser tu conexión o que el proveedor bloquee llamadas directas desde navegador (CORS). En ese caso usa una pasarela compatible con OpenAI con tu propia URL base, que suele permitirlo.');
    }
    let data = null;
    try { data = await res.json(); } catch (e) { /* respuesta no JSON */ }
    if (!res.ok) throw new Error(this.friendlyError(res.status, data, label));
    const text = this.extractText(cfg.provider, data);
    if (!text) throw new Error(label + ' respondió sin texto. Prueba con otro modelo.');
    return text;
  }
};
if (typeof module !== 'undefined') module.exports = AI;
