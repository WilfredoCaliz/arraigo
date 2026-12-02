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
  const forecast = (sel, s, hist) => {
    const base = p0(s, hist);
    let z = lg(base);
    const contribs = PARAMS.map((k) => {
      const p = pk(k, sel[k], s, hist), known = p != null;
      const d = known ? W[k] * (lg(p) - lg(base)) : 0;
      z += d;
      return { k, name: NAMES[k], known, d, p };
    });
    return { P: 1 / (1 + Math.exp(-z)), contribs, base };
  };
  const suggest = (sel, s, hist, places) => {
    const now = forecast(sel, s, hist).P, opts = [];
    DUR.keys.forEach((dk) => places.forEach((pl) => {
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
  const DEFAULT_W = { ...W };
  const setWeights = (w) => { Object.assign(W, DEFAULT_W, w || {}); };
  return { W, backtest, tune, setWeights, DEFAULT_W, verbOf, verbAuto, setVerbs: (m) => { OVR = { ...(m || {}) }; }, bare, THRESHOLD, W, PARAMS, NAMES, STATES, DUR, bucket, TAGS, DEMO_PLACES, HOURS, VERBS, SPECIES, BASE, counts, global, p0, pk, forecast, suggest, usage, totals, setSeed: (v) => { SEED = !!v; }, seed: () => SEED };
})();
