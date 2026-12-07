'use strict';
/* Arraigo · Modelo de Markov (fuente única). Sin pantalla ni guardado: todo lo que necesita llega por parámetro,
   así se puede probar por separado. Lo usa app.js, que se carga después. */

const AR = (() => {
  const M = 5, THRESHOLD = 0.6;
  const W = { tag: 1, dur: 1, place: 0.7, hour: 0.7 };
  const G = { E: [21, 30], F: [13, 29], R: [11, 20] };
  const C = {
    tag: {
      Estudiando: { E: [15, 20], F: [4, 7], R: [5, 8] }, Aprendiendo: { E: [12, 15], F: [6, 9], R: [4, 6] },
      Leyendo: { E: [14, 17], F: [5, 6], R: [5, 7] }, Negociando: { E: [6, 10], F: [1, 4], R: [2, 5] },
      Entrenando: { E: [18, 20], F: [7, 8], R: [6, 7] }, Construyendo: { E: [9, 13], F: [3, 7], R: [3, 6] }
    },
    dur: { '25': { E: [20, 23], F: [14, 28], R: [7, 9] }, '45': { E: [16, 20], F: [5, 7], R: [5, 8] }, '60': { E: [13, 20], F: [1, 5], R: [3, 7] }, '90': { E: [5, 10], F: [0, 3], R: [1, 4] } },
    place: { Biblioteca: { E: [19, 22], F: [4, 5], R: [6, 8] }, Oficina: { E: [12, 17], F: [3, 6], R: [3, 6] }, Escritorio: { E: [13, 17], F: [3, 5], R: [4, 6] }, 'Sofá': { E: [7, 13], F: [1, 6], R: [2, 7] } },
    hour: { Madrugada: { E: [17, 20], F: [5, 6], R: [5, 6] }, 'Mañana': { E: [15, 19], F: [4, 6], R: [4, 6] }, Tarde: { E: [14, 19], F: [7, 9], R: [4, 7] }, Noche: { E: [8, 14], F: [2, 6], R: [2, 6] } }
  };
  const USAGE = {
    Biblioteca: { Estudiando: 18, Leyendo: 11, Aprendiendo: 9, Construyendo: 4, Negociando: 1 },
    Oficina: { Negociando: 14, Construyendo: 10, Aprendiendo: 6, Estudiando: 3, Leyendo: 2 },
    Escritorio: { Construyendo: 12, Estudiando: 9, Aprendiendo: 7, Leyendo: 3, Negociando: 2 },
    'Sofá': { Leyendo: 15, Aprendiendo: 5, Estudiando: 3, Construyendo: 1 }
  };
  const BASE = { focusMin: 174, periods: { 'Día': [4, 2, 174], 'Mes': [128, 22, 4370], 'Año': [1411, 229, 50049] } };
  let SEED = true;
  const PARAMS = ['tag', 'dur', 'place', 'hour'];
  const NAMES = { tag: 'Etiqueta', dur: 'Duración', place: 'Lugar', hour: 'Hora' };
  const STATES = { E: 'éxito', F: 'abandono', R: 'reinicio (más de 24\u00A0h)' };
  const DUR = { keys: ['25', '45', '60', '90'], label: { '25': '10–25 min', '45': '30–45 min', '60': '50–60 min', '90': '65–120 min' }, rep: { '25': 25, '45': 45, '60': 60, '90': 90 } };
  const bucket = (d) => (d <= 25 ? '25' : d <= 45 ? '45' : d <= 60 ? '60' : '90');
  const TAGS = Object.keys(C.tag), DEMO_PLACES = Object.keys(C.place), HOURS = Object.keys(C.hour);
  const VERBS = { Estudiando: 'estudia', Aprendiendo: 'aprende', Leyendo: 'lee', Negociando: 'negocia', Entrenando: 'entrena', Construyendo: 'construye' };
  const SPECIES = { Roble: '#6FCF7F', Ceiba: '#9FDDB0', 'Guayacán': '#F2C94C', 'Frailejón': '#C3D9A6' };
  // Quita emojis y símbolos al principio y al final («📖 Leyendo», «Leyendo 📖»), pero conserva letras y cifras.
  const bare = (tag) => String(tag || '').replace(/^[^\p{L}]+/u, '').replace(/[^\p{L}\p{N}]+$/u, '').trim();
  /* Gerundios irregulares o con tilde: la regla general («-ando» → «-a», «-iendo» → «-e») no los resuelve bien. */
  const IRR = {
    pensando: 'piensa', jugando: 'juega', durmiendo: 'duerme', entendiendo: 'entiende', recordando: 'recuerda', probando: 'prueba',
    sintiendo: 'siente', volviendo: 'vuelve', soñando: 'sueña', contando: 'cuenta', empezando: 'empieza', comenzando: 'comienza',
    teniendo: 'tiene', viniendo: 'viene', estando: 'está', siendo: 'es', oyendo: 'oye', riendo: 'ríe', sonriendo: 'sonríe', friendo: 'fríe',
    yendo: 'va', queriendo: 'quiere', pudiendo: 'puede', muriendo: 'muere', despertando: 'despierta', cerrando: 'cierra', mostrando: 'muestra',
    moviendo: 'mueve', encontrando: 'encuentra', almorzando: 'almuerza', volando: 'vuela', perdiendo: 'pierde', defendiendo: 'defiende',
    atendiendo: 'atiende', extendiendo: 'extiende', prefiriendo: 'prefiere', sugiriendo: 'sugiere', divirtiendo: 'divierte', mintiendo: 'miente',
    advirtiendo: 'advierte', convirtiendo: 'convierte', invirtiendo: 'invierte', hiriendo: 'hiere', refiriendo: 'refiere', requiriendo: 'requiere',
    adquiriendo: 'adquiere', acostando: 'acuesta', sentando: 'sienta', regando: 'riega', negando: 'niega', colgando: 'cuelga', soltando: 'suelta',
    costando: 'cuesta', mordiendo: 'muerde', oliendo: 'huele', resolviendo: 'resuelve', devolviendo: 'devuelve', envolviendo: 'envuelve',
    recomendando: 'recomienda', confesando: 'confiesa', calentando: 'calienta', apretando: 'aprieta', gobernando: 'gobierna', merendando: 'merienda',
    tropezando: 'tropieza', enviando: 'envía', confiando: 'confía', guiando: 'guía', criando: 'cría', variando: 'varía', ampliando: 'amplía',
    esquiando: 'esquía', fotografiando: 'fotografía', vaciando: 'vacía', desafiando: 'desafía', continuando: 'continúa', actuando: 'actúa',
    evaluando: 'evalúa', graduando: 'gradúa', situando: 'sitúa', efectuando: 'efectúa', reuniendo: 'reúne', prohibiendo: 'prohíbe', aislando: 'aísla'
  };
  const VERBS_LC = Object.fromEntries(Object.entries(VERBS).map(([k, v]) => [k.toLowerCase(), v]));
  let OVR = {};
  // «Leyendo la Biblia» → «lee la Biblia». Sin gerundio al principio, devuelve null y la app usa la etiqueta tal cual.
  const verbAuto = (tag) => {
    const w = bare(tag);
    if (!w) return null;
    const [first, ...rest] = w.split(/\s+/), l = first.toLocaleLowerCase('es');
    let v = IRR[l] || VERBS_LC[l] || null;
    if (!v && l.length >= 5) {
      if (/yendo$/.test(l)) { const st = l.slice(0, -5); v = /[uo]$/.test(st) ? st + 'ye' : st + 'e'; }
      else if (/iendo$/.test(l)) v = l.slice(0, -5) + 'e';
      else if (/ando$/.test(l)) v = l.slice(0, -4) + 'a';
    }
    return v ? [v, ...rest].join(' ') : null;
  };
  // Lo que tú escribiste en «Se lee como» manda sobre la regla.
  const verbOf = (tag) => (tag && OVR[tag]) || verbAuto(tag);
  const lg = (p) => Math.log(p / (1 - p));
  const key = (k, v) => (k === 'dur' ? bucket(v) : v);
  const same = (k, a, b) => a != null && b != null && key(k, a) === key(k, b);
  const counts = (k, v, s, hist) => {
    if (v == null) return null;
    const row = SEED && C[k] && C[k][key(k, v)];
    let e = row ? row[s][0] : 0, n = row ? row[s][1] : 0;
    (hist || []).forEach((h) => { if (h.from === s && same(k, h.sel[k], v)) { e += h.ok ? 1 : 0; n += 1; } });
    return n ? [e, n] : null;
  };
  const global = (s, hist) => {
    let [e, n] = SEED ? G[s] : [0, 0];
    (hist || []).forEach((h) => { if (h.from === s) { e += h.ok ? 1 : 0; n += 1; } });
    return [e, n];
  };
  const p0 = (s, hist) => { const [e, n] = global(s, hist); return (e + 2.5) / (n + 5); };
  const pk = (k, v, s, hist) => { const c = counts(k, v, s, hist); if (!c) return null; return (c[0] + M * p0(s, hist)) / (c[1] + M); };
  const markov = (sel, s, hist) => {
    const base = p0(s, hist);
    let z = lg(base);
    const contribs = PARAMS.map((k) => {
      const p = pk(k, sel[k], s, hist), known = p != null;
      const d = known ? W[k] * (lg(p) - lg(base)) : 0;
      z += d;
      return { k, name: NAMES[k], known, d, p };
    });
    return { P: 1 / (1 + Math.exp(-z)), contribs, base, engine: 'markov' };
  };
  // El pronóstico lo da el motor en uso: la regresión logística cuando tu historial alcanza y acierta más; si no, Markov.
  const forecast = (sel, s, hist) => {
    const e = engine(hist);
    return e.mode === 'logit' ? lrForecast(e.model, sel, s) : markov(sel, s, hist);
  };
  /* Un lugar solo se recomienda para una etiqueta que ya ocurre allí: al menos PLACE_MIN sesiones de esa etiqueta en
     ese lugar (con los datos de ejemplo activados, cuentan también los de ejemplo). Así el consejo no manda a leer al
     gimnasio porque allí siempre completas el entrenamiento. Sin etiqueta, cuentan todas las sesiones del lugar. */
  const PLACE_MIN = 10;
  const placeFits = (tag, place, hist) => {
    if (!place) return false;
    const u = usage(place, hist);
    return (tag ? u[tag] || 0 : Object.values(u).reduce((a, b) => a + b, 0)) >= PLACE_MIN;
  };
  const suggest = (sel, s, hist, places) => {
    const now = forecast(sel, s, hist).P, opts = [];
    const fit = places.filter((pl) => pl === sel.place || placeFits(sel.tag, pl, hist));
    DUR.keys.forEach((dk) => fit.forEach((pl) => {
      const changes = [];
      if (bucket(sel.dur) !== dk) changes.push({ k: 'dur', v: DUR.rep[dk], label: DUR.label[dk] });
      if (sel.place !== pl) changes.push({ k: 'place', v: pl, label: pl });
      if (!changes.length) return;
      const P = forecast({ ...sel, dur: DUR.rep[dk], place: pl }, s, hist).P;
      if (Math.round(P * 100) > Math.round(now * 100)) opts.push({ changes, P });
    }));
    if (!opts.length) return null;
    const ok = opts.filter((o) => o.P >= THRESHOLD), pool = ok.length ? ok : opts;
    const fewest = Math.min(...pool.map((o) => o.changes.length));
    return pool.filter((o) => o.changes.length === fewest).sort((a, b) => b.P - a.P)[0];
  };
  const usage = (place, hist) => {
    const u = { ...((SEED && USAGE[place]) || {}) };
    (hist || []).forEach((h) => { if (place && h.sel.place === place && h.sel.tag) u[h.sel.tag] = (u[h.sel.tag] || 0) + 1; });
    return u;
  };
  // Votos: cada sesión completada (en Arraigo o importada de Forest) es un voto por la identidad de su etiqueta.
  // Valen uno, dure lo que dure. Los datos de ejemplo no cuentan como votos: los votos son tuyos.
  const totals = (hist) => {
    const ok = (hist || []).filter((h) => h.ok), today = new Date().toDateString();
    const todayOk = ok.filter((h) => new Date(h.at).toDateString() === today);
    return {
      votesToday: todayOk.length,
      // Como los votos, los minutos de hoy son solo tuyos: los datos de ejemplo no los inflan.
      focusMin: todayOk.reduce((a, h) => a + (h.sel.dur || 0), 0)
    };
  };
  /* ¿Acierta el pronóstico? Recorre el historial en orden y pronostica cada sesión solo con las anteriores, con la misma
     fórmula de forecast() y sin datos de ejemplo. Puntuación de Brier = promedio de (pronóstico − resultado)²: más bajo es mejor.
     «base» es el pronóstico que solo mira el estado de partida (E, F o R), sin etiqueta, duración, lugar ni hora. */
  const backtest = (list, w = W, from = 0, to = Infinity) => {
    const tab = { tag: {}, dur: {}, place: {}, hour: {} }, glob = { E: [0, 0], F: [0, 0], R: [0, 0] }, preds = [];
    list.forEach((h, i) => {
      const s = h.from;
      if (!s || !glob[s]) return;
      if (i >= from && i < to) {
        const base = (glob[s][0] + 2.5) / (glob[s][1] + 5);
        let z = lg(base);
        PARAMS.forEach((k) => {
          const v = h.sel[k];
          if (v == null) return;
          const c = (tab[k][s] || {})[key(k, v)];
          if (c && c[1]) z += w[k] * (lg((c[0] + M * base) / (c[1] + M)) - lg(base));
        });
        preds.push([1 / (1 + Math.exp(-z)), h.ok ? 1 : 0, base]);
      }
      glob[s][0] += h.ok ? 1 : 0; glob[s][1] += 1;
      PARAMS.forEach((k) => {
        const v = h.sel[k];
        if (v == null) return;
        const t = (tab[k][s] = tab[k][s] || {}), kk = key(k, v);
        t[kk] = t[kk] || [0, 0]; t[kk][0] += h.ok ? 1 : 0; t[kk][1] += 1;
      });
    });
    const n = preds.length, avg = (f) => (n ? preds.reduce((a, x) => a + f(x), 0) / n : null);
    const bins = [0, 0.2, 0.4, 0.6, 0.8].map((lo) => {
      const xs = preds.filter(([p]) => p >= lo && (lo === 0.8 ? p <= 1 : p < lo + 0.2));
      return { lo, hi: lo + 0.2, n: xs.length, said: xs.length ? xs.reduce((a, x) => a + x[0], 0) / xs.length : null, got: xs.length ? xs.reduce((a, x) => a + x[1], 0) / xs.length : null };
    });
    return { n, brier: avg(([p, y]) => (p - y) ** 2), base: avg(([, y, b]) => (b - y) ** 2), bins };
  };
  /* Ajusta los pesos con el 70 % más antiguo y los juzga en el 30 % más reciente, para no premiar un ajuste que solo memoriza. */
  const GRID = [0, 0.35, 0.7, 1, 1.4];
  const tune = (list) => {
    const idx = list.map((h, i) => (h.from ? i : -1)).filter((i) => i >= 0);
    if (idx.length < 80) return null;
    const cut = idx[Math.floor(idx.length * 0.7)];
    let best = null;
    GRID.forEach((a) => GRID.forEach((b) => GRID.forEach((c) => GRID.forEach((d) => {
      const w = { tag: a, dur: b, place: c, hour: d }, r = backtest(list, w, 0, cut);
      if (r.n && (!best || r.brier < best.train)) best = { w, train: r.brier };
    }))));
    const now = backtest(list, W, cut), tuned = backtest(list, best.w, cut);
    return { w: best.w, test: tuned.brier, current: now.brier, base: now.base, n: now.n };
  };
  /* ───────── Regresión logística ─────────
     Estima a la vez el peso de cada valor (estado de partida, etiqueta, duración, lugar y hora) con todo tu historial:
     no parte las sesiones por estado ni calcula cada parámetro por separado, así que un lugar que casi siempre va con la
     misma etiqueta no cuenta dos veces la misma evidencia. La regularización (LR.lambda) acerca a cero el peso de lo que
     tiene pocas sesiones, y un valor con menos de LR.levelMin sesiones no tiene peso propio. «lugar:?» separa las sesiones
     con lugar de las que no lo tienen (las de Forest): así el peso de cada lugar lo compara con tus otros lugares.
     Solo usa sesiones reales, nunca los datos de ejemplo.
     Se activa cuando (1) hay al menos LR.epv casos del resultado menos frecuente por cada peso que estima y (2) en el 30 %
     más reciente de tu historial su error (Brier) es menor que el de Markov con los pesos en uso. En esa prueba se ajusta
     solo con las sesiones anteriores a cada tramo, como hace backtest(). Si no se cumple, el pronóstico sigue con Markov. */
  const LR = { lambda: 1, levelMin: 10, epv: 10, minN: 100, minTest: 50, iters: 30 };
  const LR_VARS = ['from', ...PARAMS];
  const sigm = (z) => 1 / (1 + Math.exp(-z));
  const lrVal = (h, k) => (k === 'from' ? h.from || null : h.sel && h.sel[k] != null ? key(k, h.sel[k]) : null);
  // Columnas activas de una sesión: la base, «valor conocido» si el parámetro lo tiene y el valor, si tiene peso propio.
  const lrCols = (m, get) => {
    const out = [0];
    LR_VARS.forEach((k) => {
      const v = get(k);
      if (v == null) return;
      if (m.col[k + ':?'] != null) out.push(m.col[k + ':?']);
      if (m.col[k + ':' + v] != null) out.push(m.col[k + ':' + v]);
    });
    return out;
  };
  const solve = (A, v) => {
    const n = v.length, T = A.map((r, i) => [...r, v[i]]);
    for (let c = 0; c < n; c++) {
      let piv = c;
      for (let r = c + 1; r < n; r++) if (Math.abs(T[r][c]) > Math.abs(T[piv][c])) piv = r;
      if (Math.abs(T[piv][c]) < 1e-12) return null;
      [T[c], T[piv]] = [T[piv], T[c]];
      for (let r = c + 1; r < n; r++) { const f = T[r][c] / T[c][c]; if (f) for (let k = c; k <= n; k++) T[r][k] -= f * T[c][k]; }
    }
    const x = new Array(n).fill(0);
    for (let r = n - 1; r >= 0; r--) { let s = T[r][n]; for (let k = r + 1; k < n; k++) s -= T[r][k] * x[k]; x[r] = s / T[r][r]; }
    return x;
  };
  // Newton (IRLS) con penalización L2 en todos los pesos menos la base.
  const lrFit = (rows, lambda = LR.lambda) => {
    const cnt = {}, miss = {};
    LR_VARS.forEach((k) => { cnt[k] = {}; miss[k] = 0; });
    rows.forEach((h) => LR_VARS.forEach((k) => { const v = lrVal(h, k); if (v == null) miss[k] += 1; else cnt[k][v] = (cnt[k][v] || 0) + 1; }));
    const names = ['(base)'], col = {};
    LR_VARS.forEach((k) => {
      if (k !== 'from' && miss[k] && miss[k] < rows.length) { col[k + ':?'] = names.length; names.push(k + ':?'); }
      Object.keys(cnt[k]).sort().forEach((v) => { if (cnt[k][v] >= LR.levelMin) { col[k + ':' + v] = names.length; names.push(k + ':' + v); } });
    });
    const m = { col, names, p: names.length, dof: names.length - 1, n: rows.length }, p = m.p;
    const X = rows.map((h) => lrCols(m, (k) => lrVal(h, k))), y = rows.map((h) => (h.ok ? 1 : 0));
    const b = new Array(p).fill(0), ybar = y.reduce((a, v) => a + v, 0) / Math.max(1, y.length);
    b[0] = lg(Math.min(0.99, Math.max(0.01, ybar)));
    for (let it = 0; it < LR.iters; it++) {
      const H = Array.from({ length: p }, () => new Array(p).fill(0)), g = new Array(p).fill(0);
      X.forEach((xs, i) => {
        let z = 0;
        xs.forEach((j) => { z += b[j]; });
        const mu = sigm(z), w = Math.max(mu * (1 - mu), 1e-9), r = y[i] - mu;
        xs.forEach((j) => { g[j] += r; xs.forEach((l) => { H[j][l] += w; }); });
      });
      for (let j = 1; j < p; j++) { g[j] -= lambda * b[j]; H[j][j] += lambda; }
      const d = solve(H, g);
      if (!d) break;
      let mx = 0;
      d.forEach((v, j) => { b[j] += v; mx = Math.max(mx, Math.abs(v)); });
      if (mx < 1e-7) break;
    }
    m.b = b;
    return m;
  };
  const lrProb = (m, h) => sigm(lrCols(m, (k) => lrVal(h, k)).reduce((z, j) => z + m.b[j], 0));
  // Mismo formato que Markov: «base» es el estado de partida (y tener lugar); cada parámetro suma su peso en log-odds.
  const lrForecast = (m, sel, s) => {
    let z0 = m.b[0] + (m.col['from:' + s] != null ? m.b[m.col['from:' + s]] : 0);
    PARAMS.forEach((k) => { if (sel[k] != null && m.col[k + ':?'] != null) z0 += m.b[m.col[k + ':?']]; });
    let z = z0;
    const contribs = PARAMS.map((k) => {
      const v = sel[k] == null ? null : key(k, sel[k]), j = v == null ? null : m.col[k + ':' + v], known = j != null;
      const d = known ? m.b[j] : 0;
      z += d;
      return { k, name: NAMES[k], known, d, p: known ? sigm(z0 + d) : null, few: !known && v != null };
    });
    return { P: sigm(z), contribs, base: sigm(z0), engine: 'logit' };
  };
  const lrGate = (list) => {
    const idx = list.map((h, i) => (h.from && G[h.from] && h.sel ? i : -1)).filter((i) => i >= 0), n = idx.length;
    if (n < LR.minN) return { ok: false, why: 'n', n };
    const rows = idx.map((i) => list[i]), model = lrFit(rows), y1 = rows.filter((h) => h.ok).length;
    const minority = Math.min(y1, n - y1), epv = minority / Math.max(1, model.dof), out = { n, minority, dof: model.dof, epv, model };
    if (epv < LR.epv) return { ...out, ok: false, why: 'epv' };
    const test = idx.slice(Math.floor(n * 0.7)), step = Math.max(25, Math.ceil(test.length / 5));
    let se = 0, k = 0;
    for (let a = 0; a < test.length; a += step) {
      const m = lrFit(idx.filter((i) => i < test[a]).map((i) => list[i]));
      test.slice(a, a + step).forEach((i) => { se += (lrProb(m, list[i]) - (list[i].ok ? 1 : 0)) ** 2; k += 1; });
    }
    const mk = backtest(list, W, test[0]), lr = k ? se / k : null, ok = k >= LR.minTest && lr < mk.brier;
    return { ...out, lr, mk: mk.brier, nTest: k, ok, why: ok ? null : k < LR.minTest ? 'n' : 'brier' };
  };
  // Motor en uso. Se recalcula solo cuando cambia el historial, los pesos o los datos de ejemplo.
  let ENG = { sig: null };
  const wKey = () => `${W.tag},${W.dur},${W.place},${W.hour}`;
  const histSig = (list) => {
    let h = 2166136261;
    const mix = (s) => { for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } };
    list.forEach((x) => mix(`${x.from || ''}${x.ok ? 1 : 0}${x.sel ? `${x.sel.tag || ''}|${x.sel.dur || ''}|${x.sel.place || ''}|${x.sel.hour || ''}` : ''}|${x.start || x.at || ''};`));
    return `${list.length}:${h}:${SEED ? 1 : 0}:${wKey()}`;
  };
  const engine = (hist) => {
    const h = hist || [];
    if (ENG.ref === h && ENG.len === h.length && ENG.seed === SEED && ENG.w === wKey()) return ENG;
    const list = [...h].sort((a, b) => (a.start || a.at || 0) - (b.start || b.at || 0)), sig = histSig(list);
    if (ENG.sig !== sig) {
      // Con los datos de ejemplo activados sigue Markov: la regresión no puede mezclarlos con tus sesiones.
      const gate = SEED ? { ok: false, why: 'seed', n: list.length } : lrGate(list);
      ENG = { sig, gate, mode: gate.ok ? 'logit' : 'markov', model: gate.ok ? gate.model : null };
    }
    Object.assign(ENG, { ref: h, len: h.length, seed: SEED, w: wKey() });
    return ENG;
  };
  const DEFAULT_W = { ...W };
  const setWeights = (w) => { Object.assign(W, DEFAULT_W, w || {}); };
  return { W, backtest, tune, setWeights, DEFAULT_W, verbOf, verbAuto, setVerbs: (m) => { OVR = { ...(m || {}) }; }, bare, THRESHOLD, W, PARAMS, NAMES, STATES, DUR, bucket, TAGS, DEMO_PLACES, HOURS, VERBS, SPECIES, BASE, counts, global, p0, pk, forecast, markov, suggest, usage, placeFits, PLACE_MIN, engine, lrFit, lrProb, LR, totals, setSeed: (v) => { SEED = !!v; }, seed: () => SEED };
})();
