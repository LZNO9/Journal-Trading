# Journal de Trading

Journal de trading gratuito, sencillo y completo, pensado para comunidades de traders.
Sube el archivo del día de tu bróker y analiza tu operativa, tu riesgo y tu psicología.

**Privacidad total:** no hay servidor ni cuentas. Tus datos se guardan solo en tu
navegador (localStorage). Nadie más los ve. Puedes exportar una copia en JSON
cuando quieras y borrarlo todo con un botón.

## Qué incluye

- **Importador CSV flexible** — detecta las columnas habituales de MT4/MT5,
  cTrader, TradingView y otros brókers; si no las detecta, las mapeas a mano.
  Vista previa antes de guardar y sin duplicados al reimportar.
- **Día** — P&L del día, ganadoras/perdedoras, winrate, mejor y peor
  operación, racha y tabla de operaciones.
- **Análisis** — curva de capital, profit factor, R medio, esperanza por
  operación, resultado por instrumento, por hora y por día de la semana, y
  ranking de errores más caros.
- **Riesgo y dinero** — capital, drawdown máximo, pérdida media real, peor
  día y calculadora de tamaño de posición.
- **Psicología** — estado antes de operar, si seguiste tu plan, etiquetas de
  error (FOMO, revancha, mover stop, sobreoperar…) y nota del día.
- **Mes (v2)** — calendario mensual con los días tradeados en verde/rojo
  neón según el P&L diario, intensidad según la magnitud, total del mes,
  mejor/peor día y clic en un día para ver su detalle.
- **Tendencia (v2)** — curva real de capital, dónde iba (proyección con tu
  esperanza media por operación), dónde acabó y dónde podría haber llevado
  sin los errores etiquetados en Psicología: excluye las operaciones de los
  días con etiquetas de error y pone precio aproximado a esos errores.
- **Montecarlo (v2)** — miles de simulaciones sorteando tus operaciones con
  reemplazo (bootstrap) para ver el rango probable de capital final y
  drawdown (percentiles 5/50/95), abanico de curvas y probabilidad de acabar
  en positivo. Puedes filtrar por estrategia (columna `estrategia`/`strategy`
  en el CSV, opcional) o por instrumento. Con menos de 30 operaciones avisa
  de que la muestra no es fiable.
- **IA con tu propia clave (BYOK)** — apartado opcional: eliges proveedor,
  modelo y URL base (todo editable, con presets), pegas tu clave y se guarda
  **solo en tu navegador**; solo se envía al proveedor elegido, en el
  análisis que tú lances, y el coste corre de tu cuenta. Funciones:
  analizar tu operativa, revisar tu semana, detectar patrones de errores y
  pregunta libre. A la IA se le manda un **resumen compacto de agregados**
  (P&L, winrate, errores, psicología…), no tu historial operación a
  operación. Sin clave no se envía nada (salvo modelos locales, que no la
  necesitan) y el resto del journal funciona igual. Botón para borrar la
  clave; «Borrar mis datos» también la borra, y la copia JSON exportada
  **no** la incluye.

  Proveedores con preset (URL base y modelos sugeridos editables):

  | Proveedor | URL base | Clave |
  |---|---|---|
  | OpenAI | `https://api.openai.com/v1` | Sí |
  | Anthropic (Claude) | `https://api.anthropic.com/v1` | Sí |
  | Google Gemini | `https://generativelanguage.googleapis.com/v1beta/openai` | Sí |
  | xAI (Grok) | `https://api.x.ai/v1` | Sí |
  | DeepSeek | `https://api.deepseek.com` | Sí |
  | Mistral | `https://api.mistral.ai/v1` | Sí |
  | Groq | `https://api.groq.com/openai/v1` | Sí |
  | OpenRouter | `https://openrouter.ai/api/v1` | Sí |
  | Together AI | `https://api.together.xyz/v1` | Sí |
  | Perplexity (Sonar) | `https://api.perplexity.ai` | Sí |
  | Cohere | `https://api.cohere.com/compatibility/v1` | Sí |
  | Ollama (local) | `http://localhost:11434/v1` | No |
  | LM Studio (local) | `http://localhost:1234/v1` | No |
  | Personalizada | la tuya | Según proveedor |

  Nota honesta: algunos proveedores pueden bloquear llamadas directas desde
  el navegador (CORS); si te pasa con uno, prueba otro o una pasarela como
  OpenRouter. En local (Ollama/LM Studio) activa CORS en tu servidor si el
  navegador lo bloquea (Ollama: `OLLAMA_ORIGINS=*`).
- **Revisión semanal automática** — resumen de la semana con un foco para la
  siguiente.
- **Ajustes** — capital inicial, riesgo objetivo y moneda.
- Datos de ejemplo con un botón, para probarlo sin archivo.
- **Diseño (v3)** — rediseño visual completo: barra lateral con iconos
  (en móvil se convierte en navegación superior deslizable), tarjetas KPI
  grandes con acento verde/rojo según el signo, tema oscuro premium con
  acentos neón coherentes con el calendario, gráficos con rejilla suave,
  relleno degradado y tooltip al pasar el ratón o tocar, zona de subida
  con arrastrar y soltar, estados vacíos cuidados y micro-interacciones
  sutiles. Sin librerías ni CDN: sigue funcionando offline y tus datos
  guardados de versiones anteriores se conservan tal cual.

## Cómo usarlo

1. Abre la página del journal.
2. Exporta el historial de operaciones de tu bróker a CSV
   (si es Excel `.xlsx`, ábrelo y guárdalo como CSV).
3. Pulsa **«Elegir archivo CSV»**, revisa las columnas y la vista previa,
   y guarda.
4. Al cerrar el día, rellena **Psicología** en un minuto.
5. El domingo, lee tu **Revisión semanal**.

Columnas que entiende (en español o inglés): fecha, instrumento, dirección,
entrada, salida, volumen, beneficio/P&L y, opcionalmente, estrategia. Solo fecha y beneficio son
obligatorias. En `examples/operaciones-ejemplo.csv` tienes un archivo de
muestra.

## Publicarlo en GitHub Pages (para administradores)

1. Crea un repositorio nuevo en GitHub, por ejemplo `journal-trading`.
2. Sube todo el contenido de esta carpeta a la rama `main`
   (botón *Add file → Upload files*, o `git push` si usas Git).
3. En el repositorio ve a **Settings → Pages** y en *Branch* elige
   `main` y carpeta `/ (root)`. Guarda.
4. En un minuto tu journal estará en
   `https://TU-USUARIO.github.io/journal-trading/` — comparte ese enlace
   con tu comunidad.

No necesita instalación, ni build, ni dependencias: HTML, CSS y JavaScript
vanilla. Funciona también abriendo `index.html` directamente en el ordenador.

## Estructura del proyecto

```
index.html          Página principal y vistas
css/styles.css      Diseño (oscuro, responsive)
js/storage.js       Guardado local en el navegador
js/importer.js      Importador CSV flexible
js/stats.js         Cálculos: P&L, winrate, profit factor, drawdown…
js/charts.js        Gráficos con canvas, sin librerías
js/app.js           Interfaz y lógica de las vistas
examples/           CSV de ejemplo
```

## Limitaciones conocidas

- Los datos viven en un solo navegador: si cambias de dispositivo, exporta la
  copia JSON e impórtala allí. Borrar los datos del navegador los elimina.
- Excel `.xlsx` no se lee directamente: expórtalo a CSV primero.
- No hay cuentas ni sincronización entre usuarios; cada uno ve solo lo suyo.

## Licencia

MIT — úsalo, compártelo y modifícalo libremente. Ver `LICENSE`.
