'use strict';
/* Arraigo · Tú decides quién eres — app web instalable (PWA). Todo funciona en el dispositivo. */

/* ───────── Modelo de Markov (fuente única) ───────── */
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

/* ───────── Almacenamiento local ───────── */
const K = { cfg: 'arraigo.cfg', hist: 'arraigo.hist', last: 'arraigo.last', active: 'arraigo.active', result: 'arraigo.result', settings: 'arraigo.settings', places: 'arraigo.places', sync: 'arraigo.sync', syncSigs: 'arraigo.syncSigs', laws: 'arraigo.laws' };
const read = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
// Si el teléfono no deja guardar (almacenamiento lleno o bloqueado), se avisa en pantalla en vez de perder datos en silencio.
let storageFail = null;
const write = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { storageFail = (e && e.name) || 'error'; } if (k === K.hist) scheduleSync(); };
// Inicio de una sesión: las de Arraigo lo guardan desde ahora; las antiguas se estiman con fin menos duración.
const startOf = (h) => h.start || (h.at - (h.elapsed || 0));

const DEFAULT_CFG = { tag: 'Estudiando', dur: 60, sp: 'Guayacán', place: 'Biblioteca', placeAuto: true, firstTag: null, customTags: [], deep: true };
let cfg = { ...DEFAULT_CFG, ...read(K.cfg, {}) };
let settings = { seed: true, installHidden: false, ...read(K.settings, {}) };
let places = read(K.places, null) || AR.DEMO_PLACES.map((name) => ({ name }));
AR.setSeed(settings.seed);
AR.setVerbs(cfg.verbs);
AR.setWeights(settings.weights);
if (!cfg.tag && cfg.firstTag) cfg.tag = cfg.firstTag;
const hist = () => read(K.hist, []);
const saveCfg = (patch) => { cfg = { ...cfg, ...patch }; write(K.cfg, cfg); };
const saveSettings = (patch) => { settings = { ...settings, ...patch }; write(K.settings, settings); AR.setSeed(settings.seed); };
const savePlaces = (list) => { places = list; write(K.places, places); };
const placeNames = () => places.map((p) => p.name);

/* ───────── GPS real ───────── */
const gps = { status: 'pending', lat: null, lng: null, acc: null, at: 0 };
const RADIUS = 150;
const meters = (a, b) => {
  const R = 6371000, toR = (x) => (x * Math.PI) / 180;
  const dLat = toR(b.lat - a.lat), dLng = toR(b.lng - a.lng);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(toR(a.lat)) * Math.cos(toR(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
};
const fmtDist = (m) => (m < 1000 ? Math.max(10, Math.round(m / 10) * 10) + ' m' : (m / 1000).toFixed(1).replace('.', ',') + ' km');
function locate(force) {
  if (!('geolocation' in navigator)) { gps.status = 'off'; return; }
  if (!force && gps.status === 'ok' && Date.now() - gps.at < 120000) return;
  if (gps.status !== 'ok') gps.status = 'pending';
  navigator.geolocation.getCurrentPosition(
    (p) => { Object.assign(gps, { status: 'ok', lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy, at: Date.now() }); render(); },
    () => { gps.status = 'off'; render(); },
    { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 }
  );
}
// Una lectura con margen de error mayor que el radio no sirve para reconocer lugares.
const gpsPrecise = () => gps.status === 'ok' && (gps.acc == null || gps.acc <= RADIUS);
function gpsMatch() {
  if (!gpsPrecise()) return null;
  let best = null;
  places.forEach((p) => {
    if (p.lat == null) return;
    const d = meters(gps, p);
    if (d <= RADIUS && (!best || d < best.d)) best = { name: p.name, d };
  });
  return best;
}
// ¿El GPS confirma que estás en este lugar guardado?
function gpsAt(name) {
  const p = places.find((x) => x.name === name);
  return !!(p && p.lat != null && gpsPrecise() && meters(gps, p) <= RADIUS);
}
function activePlace() {
  if (!cfg.placeAuto) return { place: cfg.place, label: 'Elegido: ' + cfg.place, manual: true };
  if (gps.status === 'ok' && !gpsPrecise()) return { place: cfg.place, label: 'Ubicación imprecisa (±' + fmtDist(gps.acc) + ') · ' + (cfg.place || 'elige un lugar') };
  if (gps.status === 'ok') {
    const m = gpsMatch();
    return m ? { place: m.name, label: 'GPS: ' + m.name + ' a ' + fmtDist(m.d) } : { place: null, label: 'GPS: lugar nuevo' };
  }
  if (gps.status === 'pending') return { place: cfg.place, label: 'Buscando ubicación…' };
  return { place: cfg.place, label: 'Sin GPS · ' + (cfg.place || 'elige un lugar') };
}

/* ───────── Tiempo y estado de partida ───────── */
// Franjas: Madrugada 0:00–4:59 · Mañana 5:00–11:59 · Tarde 12:00–17:59 · Noche 18:00–23:59.
const band = (d) => { const h = d.getHours(); return h < 5 ? 'Madrugada' : h < 12 ? 'Mañana' : h < 18 ? 'Tarde' : 'Noche'; };
const hhmm = (d) => String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
// «2 h 54 min» (símbolos h y min, separados del número con espacio que no se parte).
const hm = (min) => (min >= 60 ? Math.floor(min / 60) + '\u00A0h ' + String(min % 60).padStart(2, '0') : String(min % 60)) + '\u00A0min';
const pct = (p) => Math.round(p * 100);
const startState = () => { const last = read(K.last, null); if (!last) return 'R'; return Date.now() - last.at > 24 * 3600 * 1000 ? 'R' : last.state; };

/* ───────── Utilidades de interfaz ───────── */
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const I = {
  menu: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h10M4 17h16"/></svg>',
  back: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>',
  clock: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#7DDB8B" stroke-width="2.2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  vote: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#7DDB8B" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="10" width="18" height="11" rx="2"/><path d="M8 10V4h8v6"/><path d="M10 7l1.5 1.5L14 6"/></svg>',
  comeback: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#7DDB8B" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.3-5.6"/><path d="M4 4v4h4"/></svg>',
  pin: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>',
  lock: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#7DDB8B" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
  bookmark: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4z"/></svg>',
  check: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5L20 7"/></svg>',
  cycle: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11a8 8 0 0 0-14.9-3"/><path d="M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.9 3"/><path d="M20 20v-4h-4"/></svg>',
  root: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v9"/><path d="M12 12c-3 1-5 4-6 8"/><path d="M12 12c3 1 5 4 6 8"/><path d="M12 12v9"/></svg>',
  share: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#7DDB8B" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 3v12M8 7l4-4 4 4"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg>'
};
/* Flecha dibujada: el subconjunto latino de Inter y Space Grotesk no trae «→». */
const ARW = '<svg width="0.9em" height="0.9em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="a" style="vertical-align:-0.1em"><path d="M4 12h15M13 6l6 6-6 6"/></svg>';
const arw = (s) => esc(s).replace(/→/g, ARW);
/* Íconos de los sonidos de sesión (trazo, color del texto). */
const svgS = (d, size = 26) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const SND_ICON = {
  lluvia: '<path d="M7 14a4 4 0 0 1-.6-7.96A5.5 5.5 0 0 1 17 7a3.5 3.5 0 0 1 .5 7H7z"/><path d="M8 17l-1 3M12 17l-1 3M16 17l-1 3"/>',
  viento: '<path d="M3 8h11a3 3 0 1 0-3-3"/><path d="M3 12h16a3 3 0 1 1-3 3"/><path d="M3 16h7"/>',
  olas: '<path d="M2 9c2 0 2-2 4-2s2 2 4 2 2-2 4-2 2 2 4 2 2-2 4-2"/><path d="M2 14c2 0 2-2 4-2s2 2 4 2 2-2 4-2 2 2 4 2 2-2 4-2"/><path d="M2 19c2 0 2-2 4-2s2 2 4 2 2-2 4-2 2 2 4 2 2-2 4-2"/>',
  fuego: '<path d="M12 3c1 3 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5 0 2 1 3 2 3 0-3-1-5 1-8.5z"/><path d="M5 21h14"/>',
  tormenta: '<path d="M7 13a4 4 0 0 1-.6-7.96A5.5 5.5 0 0 1 17 6a3.5 3.5 0 0 1 .5 7"/><path d="M13 11l-3 5h4l-3 5"/>',
  arroyo: '<path d="M4 20c4-2 2-6 6-8s4-4 2-8"/><path d="M11 20c4-2 2-6 6-8s4-4 2-8"/><circle cx="7" cy="9" r="1"/><circle cx="16" cy="17" r="1"/>',
  wave: '<path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 11v2"/>',
  play: '<path d="M7 5v14l11-7z" fill="currentColor" stroke="none"/>',
  pause: '<rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none"/><rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none"/>',
  next: '<path d="M9 6l6 6-6 6"/>'
};
const chip = (label, on, act, arg, extra = '') => `<button class="chip ${on ? 'on' : ''} ${extra}" data-act="${act}" data-arg="${esc(arg)}" aria-pressed="${on}">${esc(label)}</button>`;
const tree = (color, color2, size, label) => `<svg width="${size}" height="${size}" viewBox="0 0 220 220" role="img" aria-label="${esc(label)}"><rect x="0" y="128" width="220" height="92" fill="#1E3026"/><path d="M0 128 H220" stroke="#3B5A48" stroke-width="2"/><path d="M110 128 C108 150 96 162 80 176 M110 128 C112 152 126 164 142 180 M110 128 V196 M102 150 C92 156 84 152 74 160 M118 150 C130 158 140 152 150 160" stroke="#5E7F6B" stroke-width="2" fill="none" stroke-linecap="round"/><rect x="105" y="84" width="10" height="44" rx="3" fill="#8A6A4A"/><circle cx="110" cy="72" r="30" fill="${color}"/><circle cx="88" cy="88" r="18" fill="${color}"/><circle cx="132" cy="88" r="18" fill="${color2}"/></svg>`;
const identity = (tag, lead = ['Hoy decides quién eres', 'Hoy eres alguien que ', 'Hoy eliges: ']) => {
  const v = tag && AR.verbOf(tag);
  return !tag ? esc(lead[0]) + '.' : v ? esc(lead[1]) + `<span style="color:var(--ok);font-weight:600">${esc(v)}</span>.` : esc(lead[2]) + `<span style="color:var(--ok);font-weight:600">${esc(tag)}</span>.`;
};

/* ───────── Estado de la sesión de configuración ───────── */
const ui = { screen: 'c1', menu: false, creatingTag: false, creatingPlace: false, draft: '', showAll: false, confirmQuit: false, confirmClear: false, per: 'Mes', par: 'Lugar', val: 'Biblioteca', reason: null, notice: '', sndPreview: false };

function context() {
  const h = hist(), from = startState(), ap = activePlace();
  const u = ap.place ? AR.usage(ap.place, h) : {};
  // «Primera vez» solo cuando no hay ningún historial; un lugar nuevo con historial usa tus etiquetas de siempre.
  const first = !h.length && Object.keys(u).length === 0;
  const tag = cfg.tag && allTags().includes(cfg.tag) ? cfg.tag : null;
  const now = new Date();
  const sel = { tag, dur: cfg.dur, place: ap.place, hour: band(now) };
  const f = AR.forecast(sel, from, h);
  return { h, from, ap, u, first, tag, sel, f, pct: pct(f.P), now, placeName: ap.place || 'Lugar nuevo' };
}
const allTags = () => {
  const seen = new Set(), out = [];
  [...(AR.seed() ? AR.TAGS : []), ...hist().map((h) => h.sel.tag), ...(cfg.customTags || [])].forEach((t) => { if (t && !seen.has(t)) { seen.add(t); out.push(t); } });
  return out;
};

/* ───────── Consejo para subir el pronóstico ─────────
   La duración se aplica con botón. El lugar, solo si el GPS confirma que estás allí (y entonces el lugar vuelve a
   automático por GPS). Si no lo confirma, el lugar queda como texto y el botón aplica solo la duración, con su propio
   porcentaje. Seguir un consejo nunca copia coordenadas a otro lugar. */
const pc = (n) => n + '\u00A0%', TH = Math.round(AR.THRESHOLD * 100);
function advice(sel, from, h) {
  const nowP = AR.forecast(sel, from, h).P, sg = AR.suggest(sel, from, h, placeNames());
  if (!sg) return { nowP, sg: null, apply: null };
  const durCh = sg.changes.find((x) => x.k === 'dur'), placeCh = sg.changes.find((x) => x.k === 'place');
  const placeOk = !!placeCh && gpsAt(placeCh.v);
  let apply = null;
  if (!placeCh || placeOk) apply = { changes: sg.changes, P: sg.P };
  else if (durCh) { const P = AR.forecast({ ...sel, dur: durCh.v }, from, h).P; if (pct(P) > pct(nowP)) apply = { changes: [durCh], P }; }
  return { nowP, sg, durCh, placeCh, placeOk, apply };
}
const changeText = (changes) => changes.map((x) => (x.k === 'dur' ? 'la duración a ' + x.label : 'el lugar a ' + esc(x.label))).join(' y ');
function applyAdvice(adv) {
  if (!adv || !adv.apply) return;
  const patch = {};
  adv.apply.changes.forEach((x) => { if (x.k === 'dur') patch.dur = x.v; else { patch.place = x.v; patch.placeAuto = true; } });
  saveCfg(patch);
}
// Texto del consejo: «Para subir a…» si todo se puede aplicar; si el lugar no está confirmado, el lugar va como dato.
function adviceHtml(adv, strong) {
  const b = (p) => `<strong${strong ? ` style="color:${strong(p)}"` : ''}>${pc(pct(p))}</strong>`;
  if (!adv.sg) return '';
  if (adv.apply && adv.apply.changes.length === adv.sg.changes.length) return `Para subir a ${b(adv.sg.P)}, cambia ${changeText(adv.sg.changes)}.`;
  const where = 'En ' + esc(adv.placeCh.label) + (adv.durCh ? ' y con ' + adv.durCh.label : '');
  const out = `${where}, tu pronóstico sería ${b(adv.sg.P)}${adv.placeCh.v && places.some((p) => p.name === adv.placeCh.v && p.lat != null) ? '' : ' (ese lugar aún no tiene ubicación guardada)'}.`;
  return adv.apply ? out + ` Sin cambiar de lugar, con ${adv.durCh.label} sube a ${b(adv.apply.P)}.` : out;
}

/* ───────── Pantallas ───────── */
function screenC1() {
  const c = context(), tot = AR.totals(c.h);
  const tags = allTags();
  const uu = Object.keys(c.u).length ? c.u : c.h.reduce((m, x) => { if (x.sel.tag) m[x.sel.tag] = (m[x.sel.tag] || 0) + 1; return m; }, {});
  const order = c.first ? [...tags].sort((a, b) => a.localeCompare(b, 'es')) : [...tags].sort((a, b) => (uu[b] || 0) - (uu[a] || 0));
  const chips = order.map((t) => chip(t, c.tag === t, 'pickTag', t)).join('');
  const standalone = navigator.standalone || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);
  const fromColor = c.from === 'E' ? 'var(--ok)' : c.from === 'F' ? 'var(--ko)' : 'var(--tx2)';
  const color = AR.SPECIES[cfg.sp] || '#7DDB8B';
  return `<section class="screen">
  <div class="row" style="position:relative">
    <button class="iconbtn" data-act="menu" aria-label="Menú" aria-expanded="${ui.menu}">${I.menu}</button>
    <div class="grow"></div>
    <div class="pill">${I.clock}${hm(tot.focusMin)}</div>
    <div class="pill" aria-label="${tot.votesToday} ${tot.votesToday === 1 ? 'voto' : 'votos'} hoy">${I.vote}${tot.votesToday} ${tot.votesToday === 1 ? 'voto' : 'votos'} hoy</div>
    <div class="avatar" role="img" aria-label="Perfil">W</div>
    ${ui.menu ? menuHtml() : ''}
  </div>
  ${ui.notice ? `<div class="banner" role="status"><div class="grow">${ui.notice}</div><button class="iconbtn" style="width:44px;height:44px;border:none;background:transparent" data-act="hideNotice" aria-label="Cerrar aviso">×</button></div>` : ''}
  ${!standalone && !settings.installHidden ? `<div class="banner">${I.share}<div class="grow">Instala Arraigo: en Safari toca <b>Compartir</b> y luego <b>Agregar a pantalla de inicio</b>.</div><button class="iconbtn" style="width:44px;height:44px;border:none;background:transparent" data-act="hideInstall" aria-label="Cerrar aviso">×</button></div>` : ''}
  <div class="col" style="gap:4px">
    <div class="eyebrow">Arraigo · Configurar sesión · 1 de 2</div>
    <h1 class="h1">Tú decides quién eres</h1>
    <div style="font-size:15px;color:var(--tx2)">${identity(c.tag)}</div>
  </div>
  <div class="row" style="gap:18px">
    <div style="flex-shrink:0;width:140px;height:140px;border-radius:50%;background:var(--s1);border:1px solid var(--line);overflow:hidden">${tree(color, cfg.sp === 'Guayacán' ? '#E7B93A' : color, 140, cfg.sp)}</div>
    <div class="col" style="gap:4px;min-width:0"><div class="big-num" style="font-size:48px">${cfg.dur}:00</div><div class="muted" style="font-size:13px">${esc(cfg.sp)} · ${esc(c.tag || 'Sin etiqueta')}<br>${esc(c.placeName)}</div></div>
  </div>
  <div class="col" style="gap:8px">
    <div class="row" style="justify-content:space-between"><span class="label">Etiqueta</span><span class="ctx">${I.pin}${esc(c.ap.label)}</span></div>
    ${ui.creatingTag ? createRow('saveTag', 'Nombre de la nueva etiqueta', 'Ej.: Escribiendo') : c.first ? `
    <div class="card dashed">
      <div class="col" style="gap:2px"><span style="font-size:14px;font-weight:600">Primera vez en este lugar</span><span class="muted">Aún no hay historial aquí. ¿Qué vas a hacer?</span></div>
      <div class="grid2"><button class="btn" data-act="startCreateTag">+ Crear etiqueta</button><button class="btn ghost" data-act="toggleAll" aria-expanded="${ui.showAll}">${ui.showAll ? 'Ocultar lista' : 'Usar una existente'}</button></div>
    </div>
    ${ui.showAll ? `<div class="scroller">${chips}</div>` : ''}` : `<div class="scroller">${chips}<button class="chip add" data-act="startCreateTag">+ Crear etiqueta</button></div>`}
  </div>
  <div class="card">
    <div class="row" style="justify-content:space-between;align-items:flex-start;gap:12px">
      <div class="col" style="gap:4px"><div class="label">Pronóstico de Markov</div><div class="muted">Vienes de <span style="color:${fromColor};font-weight:600">${c.from} · ${AR.STATES[c.from]}</span></div></div>
      <div style="text-align:right"><div class="big-num" style="font-size:40px;font-weight:700;color:${c.pct >= TH ? 'var(--ok)' : 'var(--ko)'}">${pc(c.pct)}</div><div class="muted" style="margin-top:4px">de éxito · ${pc(100 - c.pct)} de abandono</div></div>
    </div>
    <div class="bar"><div style="width:${c.pct}%;background:${c.pct >= TH ? 'var(--ok)' : 'var(--ko)'}"></div></div>
    <div class="col" style="gap:4px">${c.f.contribs.map((x) => { const w = Math.min(Math.round(Math.abs(x.d) * 55), 60); return `<div class="contrib"><div style="color:var(--tx2)">${x.name}</div><div class="diverge"><div class="half" style="justify-content:flex-end"><div style="height:8px;border-radius:4px 0 0 4px;width:${x.d < 0 ? w : 0}px;background:var(--ko)"></div></div><div class="axis"></div><div class="half"><div style="height:8px;border-radius:0 4px 4px 0;width:${x.d > 0 ? w : 0}px;background:var(--ok)"></div></div></div><div class="v">${x.known ? pc(pct(x.p)) : 'sin historial'}</div></div>`; }).join('')}</div>
    <div class="muted">Verde ayuda · naranja resta · umbral ${pc(TH)}${AR.seed() ? ' · incluye datos de ejemplo' : ''}</div>
  </div>
  <button class="btn big cta" data-act="go" data-arg="c2">Continuar</button>
</section>`;
}

function menuHtml() {
  return `<div class="menu" role="menu">
    <button data-act="go" data-arg="forest" role="menuitem">Bosque y estadísticas</button>
    <button data-act="go" data-arg="tags" role="menuitem">Editar etiquetas</button>
    <button data-act="go" data-arg="places" role="menuitem">Lugares</button>
    <button data-act="go" data-arg="journal" role="menuitem">Bitácora de leyes</button>
    <button data-act="importForest" role="menuitem">Importar historial de Forest (CSV)…</button>
    <button data-act="go" data-arg="sync" role="menuitem">Sincronizar con Google Drive: ${syncCfg() ? (syncCfg().lastError ? 'con error' : 'activa') : 'desactivada'}</button>
    <button data-act="exportBackup" role="menuitem">Exportar copia de seguridad</button>
    <button data-act="importBackup" role="menuitem">Restaurar una copia…</button>
    <button data-act="toggleSeed" role="menuitem">Datos de ejemplo: ${settings.seed ? 'activados' : 'desactivados'}</button>
    ${ui.confirmClear ? `<button data-act="clearHist" role="menuitem" style="color:var(--ko)">Confirmar: borrar mi historial</button>` : `<button data-act="askClear" role="menuitem">Borrar mi historial…</button>`}
    <button data-act="relocate" role="menuitem">Volver a detectar ubicación</button>
  </div>`;
}

function createRow(act, aria, ph, max) {
  return `<form class="row" data-form="${act}" onsubmit="return false"><input class="input" id="draft" value="${esc(ui.draft)}" aria-label="${aria}" placeholder="${ph}" autocomplete="off" enterkeyhint="done"${max ? ` maxlength="${max}"` : ''}><button type="submit" class="btn" data-act="${act}">Guardar</button><button type="button" class="iconbtn" style="border-radius:999px;background:transparent;color:var(--mut)" data-act="cancelCreate" aria-label="Cancelar">×</button></form>`;
}

function screenC2() {
  const c = context();
  const adv = c.pct < TH ? advice(c.sel, c.from, c.h) : null, sg = adv && adv.sg;
  const showNew = cfg.placeAuto && gps.status === 'ok' && !c.ap.place;
  const chips = placeNames().map((p) => chip(p, c.ap.place === p, 'pickPlace', p)).join('');
  return `<section class="screen" style="gap:14px">
  <div class="row" style="gap:12px"><button class="iconbtn" data-act="go" data-arg="c1" aria-label="Volver al paso 1">${I.back}</button><div class="eyebrow">Configurar sesión · 2 de 2</div></div>
  <div class="col" style="gap:8px">
    <div class="row" style="justify-content:space-between"><span class="label">Duración</span><span style="font-size:13px"><strong id="durMin" style="color:var(--ok)">${cfg.dur} min</strong> · tramo <span id="durRange">${AR.DUR.label[AR.bucket(cfg.dur)]}</span></span></div>
    <input type="range" id="dur" min="10" max="120" step="5" value="${cfg.dur}" aria-label="Duración de la sesión en minutos">
    <div class="row muted" style="justify-content:space-between;font-size:12px"><span>10 min</span><span>Pasos de 5 min</span><span>120 min</span></div>
  </div>
  <div class="col" style="gap:8px">
    <div class="label">Especie</div>
    <div class="grid4">${Object.keys(AR.SPECIES).map((s) => `<button class="sp ${cfg.sp === s ? 'on' : ''}" data-act="pickSp" data-arg="${esc(s)}" aria-pressed="${cfg.sp === s}"><span class="dot" style="background:${AR.SPECIES[s]}"></span>${esc(s)}</button>`).join('')}</div>
  </div>
  <div class="col" style="gap:8px">
    <div class="row" style="justify-content:space-between"><span class="label">Lugar</span><span class="ctx">${I.pin}${esc(c.ap.label)}</span></div>
    ${ui.creatingPlace ? createRow('savePlace', 'Nombre del nuevo lugar', 'Ej.: Casa de mamá') : showNew ? `
      <div class="card dashed"><div class="col" style="gap:2px"><span style="font-size:14px;font-weight:600">Lugar nuevo detectado</span><span class="muted">Aún no tiene nombre ni historial.</span></div><button class="btn" data-act="startCreatePlace">+ Crear lugar aquí</button></div>
      <div class="muted">o elige uno guardado (se recordará esta ubicación):</div><div class="scroller">${chips}</div>` : `<div class="scroller">${chips}<button class="chip add" data-act="startCreatePlace">+ Crear lugar</button>${!cfg.placeAuto ? `<button class="chip add" data-act="useGps">Usar GPS</button>` : ''}</div>`}
  </div>
  <div class="card" style="flex-direction:row;align-items:center;gap:12px;border-radius:14px;padding:12px 14px">${I.clock.replace('width="14" height="14"', 'width="18" height="18"')}<div class="col grow" style="gap:2px"><span style="font-size:13px;font-weight:600">Hora de inicio: ${hhmm(c.now)} · ${band(c.now)}</span><span class="muted">Se registra sola al plantar</span></div></div>
  ${soundCard()}
  ${sg ? `<div class="card warn"><div style="font-size:14px;line-height:1.45;color:#F5D9CF">Pronóstico de <strong>${pc(c.pct)}</strong>. ${adviceHtml(adv)}</div>${adv.apply ? `<button class="btn warn" data-act="applyFix">${adv.apply.changes.length === sg.changes.length ? 'Aplicar sugerencia' : 'Aplicar duración · ' + pc(pct(adv.apply.P))}</button>` : ''}</div>` : ''}
  <button class="btn big cta" data-act="plant">${c.pct >= TH ? 'Plantar · ' + pc(c.pct) + ' de éxito' : 'Plantar de todos modos'}</button>
</section>`;
}

const GRACE = 10, AWAY = 10, PAUSE = 300;
/* Pausa de 5 min: una por sesión. Mientras dura, el reloj se detiene y salir de la app no seca el árbol.
   a.pauseAt = inicio de la pausa en curso · a.pausedMs = tiempo ya pausado · a.pauseUsed · a.pauseEnd = cuándo terminó. */
const pauseLimit = (a) => a.pauseAt + PAUSE * 1000;
const isPaused = (a, now) => !!a.pauseAt && now < pauseLimit(a);
const pausedMs = (a, now) => (a.pausedMs || 0) + (a.pauseAt ? Math.min(now, pauseLimit(a)) - a.pauseAt : 0);
const runMs = (a, now) => Math.max(0, now - a.startAt - pausedMs(a, now));
const endPause = (a, now) => (a.pauseAt ? { ...a, pausedMs: pausedMs(a, now), pauseAt: null, pauseUsed: true, pauseEnd: Math.min(now, pauseLimit(a)) } : a);
const mmss = (s) => String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
function pauseBanner() {
  return `<div class="row pausebar">
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#F4BE4F" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M9 6v12M15 6v12"/></svg>
    <div class="col grow" style="gap:2px;min-width:0"><span style="font-size:13px;font-weight:600;color:var(--amber)">En pausa · el árbol descansa</span><span class="muted" style="color:#D9CDA8">Puedes salir de la app sin que se seque. Vuelve antes de que termine la pausa: después tienes ${AWAY} s.</span></div>
  </div>`;
}
function pauseSwitch(paused, used, leftS) {
  const sub = paused ? mmss(leftS) : used ? 'usada' : '5 min';
  const aria = paused ? 'Pausa activa. Toca para reanudar' : used ? 'Pausa ya usada en esta sesión' : 'Pausar la sesión 5 minutos';
  return `<button class="pausebtn ${paused ? 'on' : ''}" data-act="togglePause" role="switch" aria-checked="${paused}" aria-label="${aria}" ${used ? 'disabled' : ''}>
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" aria-hidden="true"><path d="M8 5v14M16 5v14"/></svg>
    <span class="col grow" style="gap:1px;align-items:flex-start;min-width:0"><span class="t">Pausa</span><span class="s" id="plPauseSub">${sub}</span></span>
    <span class="track"></span>
  </button>`;
}
const deepSub = (a, v) => (v.inGrace ? `Puedes cambiarlo durante ${GRACE - v.el} s` : a.deep !== false ? `Salir más de ${AWAY} s seca el árbol` : 'Puedes usar otras apps sin secar el árbol');
function deepBanner(a, v) {
  const deep = a.deep !== false, locked = !v.inGrace;
  const shackle = deep ? 'M8 11V7a4 4 0 0 1 8 0v4' : 'M8 11V7a4 4 0 0 1 7.5-2';
  return `<div class="row" style="width:100%;gap:10px;padding:6px 6px 6px 14px;border-radius:14px;background:var(--s1);border:1px solid var(--line)">
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="${deep ? '#7DDB8B' : '#9FB5A7'}" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="${shackle}"/></svg>
    <div class="col grow" style="gap:2px;min-width:0"><span style="font-size:13px;font-weight:600">${deep ? 'Enfoque profundo activo' : 'Enfoque profundo desactivado'}</span><span class="muted" id="plDeepSub">${deepSub(a, v)}</span></div>
    <button class="switch ${deep ? 'on' : ''}" data-act="toggleDeep" role="switch" aria-checked="${deep}" aria-label="Enfoque profundo" aria-disabled="${locked}" ${locked ? 'disabled' : ''}><span></span></button>
  </div>`;
}
/* Valores de la sesión en curso. `key` resume lo que cambia la estructura de la pantalla: si no cambia,
   cada segundo solo se actualizan el reloj, el anillo y la planta (VoiceOver no relee todo y no se pierden toques). */
const CIRC = 2 * Math.PI * 140, CIRC2 = 2 * Math.PI * 124;
function plantVals(a, now) {
  const total = a.sel.dur * 60, el = Math.min(total, Math.floor(runMs(a, now) / 1000)), left = total - el, prog = el / total;
  const paused = isPaused(a, now), used = !!a.pauseUsed && !paused, inGrace = el < GRACE;
  const pauseLeft = paused ? Math.max(0, Math.ceil((pauseLimit(a) - now) / 1000)) : 0;
  const snd = hasSound() ? Sonido.settings().on + ':' + Sonido.status() : '';
  const key = [inGrace, paused, used, ui.confirmQuit, a.deep !== false, !!a.sndOff, snd, wakeFail && a.deep !== false].join('|');
  return { total, el, left, prog, paused, used, inGrace, pauseLeft, key,
    ring: (CIRC * prog).toFixed(1) + ' ' + CIRC.toFixed(1), roots: (0.25 + 0.75 * prog).toFixed(2),
    grow: `translate(150 176) scale(${(0.55 + 0.45 * prog).toFixed(3)}) translate(-150 -176)`, pring: (CIRC2 * pauseLeft / PAUSE).toFixed(1) + ' ' + CIRC2.toFixed(1) };
}
function patchPlant() {
  const a = read(K.active, null);
  if (!a) return;
  const v = plantVals(a, Date.now());
  if (v.key !== ui._plantKey) { render(); return; }
  const set = (id, fn) => { const el = document.getElementById(id); if (el) fn(el); };
  set('plTime', (el) => { el.textContent = mmss(v.paused ? v.pauseLeft : v.left); });
  set('plLeft', (el) => { el.textContent = mmss(v.left); });
  set('plRing', (el) => el.setAttribute('stroke-dasharray', v.ring));
  set('plRoots', (el) => el.setAttribute('opacity', v.roots));
  set('plGrow', (el) => el.setAttribute('transform', v.grow));
  set('plPRing', (el) => el.setAttribute('stroke-dasharray', v.pring));
  set('plGraceN', (el) => { el.textContent = GRACE - v.el; });
  set('plDeepSub', (el) => { el.textContent = deepSub(a, v); });
  set('plPauseSub', (el) => { el.textContent = v.paused ? mmss(v.pauseLeft) : v.used ? 'usada' : '5 min'; });
  syncSound();
}
function screenPlant() {
  const a = read(K.active, null);
  if (!a) return screenC1();
  const vv = plantVals(a, Date.now()), { left, prog, paused, used, inGrace, pauseLeft } = vv;
  ui._plantKey = vv.key;
  const v = a.sel.tag && AR.verbOf(a.sel.tag);
  const quitRow = `<div class="row" style="width:100%;gap:10px;align-items:stretch"><button class="btn danger big quit" data-act="askQuit"><span>Rendirme</span><small>el árbol se seca</small></button>${pauseSwitch(paused, used, pauseLeft)}</div>`;
  const wakeNote = wakeFail && a.deep !== false && !paused ? `<div class="card warn" style="gap:4px;padding:10px 14px;width:100%"><span style="font-size:13px;line-height:1.45;color:#F5D9CF">La pantalla no se mantiene encendida (hace falta iOS 18.4 o posterior). Si se apaga, cuenta como salir: sube el bloqueo automático en Ajustes o desactiva Enfoque profundo en los primeros ${GRACE}\u00A0s.</span></div>` : '';
  return `<section class="screen" style="align-items:center;gap:16px">
  ${paused ? pauseBanner() : deepBanner(a, vv)}
  ${wakeNote}
  <div class="row" style="flex-wrap:wrap;justify-content:center">
    <span class="pill">${esc(a.sel.tag || 'Sin etiqueta')}</span><span class="pill">${esc(a.sel.placeName)}</span><span class="pill">${esc(a.sel.hour)}</span><span class="pill" style="background:var(--s2);color:${a.pct >= TH ? 'var(--ok)' : 'var(--ko)'};font-weight:600">Pronóstico ${pc(a.pct)}</span>
  </div>
  <svg width="280" height="280" viewBox="0 0 300 300" role="img" aria-label="${paused ? 'Sesión en pausa' : 'Árbol de la sesión'}">
    <circle cx="150" cy="150" r="140" fill="#16241C" stroke="#2B4235" stroke-width="8"/>
    <circle id="plRing" cx="150" cy="150" r="140" fill="none" stroke="#7DDB8B" stroke-width="8" stroke-linecap="round" stroke-dasharray="${vv.ring}" transform="rotate(-90 150 150)" opacity="${paused ? 0.35 : 1}"/>
    <defs><clipPath id="orb"><circle cx="150" cy="150" r="136"/></clipPath></defs><g clip-path="url(#orb)">
    <rect x="10" y="176" width="280" height="120" fill="#1E3026"/><path d="M10 176 H290" stroke="#3B5A48" stroke-width="2"/>
    <g opacity="${paused ? 0.6 : 1}">
    <g id="plRoots" opacity="${vv.roots}"><path d="M150 176 C146 198 130 212 108 226 M150 176 C154 200 172 214 194 230 M150 176 V248 M140 202 C124 210 112 204 98 214 M160 202 C178 212 190 204 204 214" stroke="#5E7F6B" stroke-width="2.4" fill="none" stroke-linecap="round"/></g>
    <g id="plGrow" transform="${vv.grow}"><path d="M150 176 V120" stroke="#8A6A4A" stroke-width="6" stroke-linecap="round"/><path d="M150 136 C130 128 118 110 120 92 C138 96 150 112 150 136 Z" fill="#7DDB8B"/><path d="M150 124 C168 114 182 96 180 80 C160 84 150 100 150 124 Z" fill="#A6EBB0"/></g></g></g>
    ${paused ? `<circle id="plPRing" cx="150" cy="150" r="124" fill="none" stroke="#F4BE4F" stroke-width="4" stroke-linecap="round" stroke-dasharray="${vv.pring}" transform="rotate(-90 150 150)"/>` : ''}
  </svg>
  ${paused
    ? `<div class="big-num" id="plTime" style="font-size:64px;color:var(--amber)" role="timer" aria-label="Tiempo que queda de pausa">${mmss(pauseLeft)}</div>
  <div class="col" style="align-items:center;gap:4px;text-align:center;max-width:310px"><span style="font-size:15px;color:var(--tx2);line-height:1.5">La sesión sigue en <b class="big-num" id="plLeft" style="font-size:15px;color:var(--tx)">${mmss(left)}</b> cuando vuelvas.</span><span class="muted" style="font-size:13px">Al terminar la pausa, la sesión se reanuda sola.</span></div>`
    : `<div class="big-num" id="plTime" style="font-size:64px" role="timer" aria-label="Tiempo restante">${mmss(left)}</div>
  <div style="font-size:15px;color:var(--tx2);text-align:center;line-height:1.5;max-width:300px">${!a.sel.tag ? 'Cada minuto confirma quién decides ser.' : v ? `Cada minuto confirma que eres alguien que <span style="color:var(--ok);font-weight:600">${esc(v)}</span>.` : `Cada minuto confirma que eliges: <span style="color:var(--ok);font-weight:600">${esc(a.sel.tag)}</span>.`}</div>`}
  <div class="col" style="width:100%;gap:10px;margin-top:auto">
    ${soundBar(a, paused)}
    ${inGrace ? `<button class="btn ghost big" data-act="cancelGrace">Cancelar sin penalización (<span id="plGraceN">${GRACE - vv.el}</span>)</button>`
      : ui.confirmQuit ? `<div class="card warn" style="gap:10px"><div style="font-size:14px;color:#F5D9CF">¿Seguro? Si te rindes, el árbol se seca.</div><div class="grid2"><button class="btn ghost" data-act="keepGoing">Seguir enfocado</button><button class="btn" style="background:var(--ko);color:#2A1F1A" data-act="confirmQuit">Rendirme</button></div></div>`
      : quitRow}
  </div>
</section>`;
}

function resultData() {
  const r = read(K.result, null);
  if (!r) return null;
  const all = hist(), before = all.slice(0, r.idx);
  return { r, run: r.run, sel: r.run.sel, s: r.run.from, before };
}
/* ───────── Votos de identidad ───────── */
const BASE_FEELS = ['Calma', 'Claridad', 'Ligereza', 'Energía'], LAST_FEEL = 'Nada especial';
const feelList = () => [...BASE_FEELS, ...(cfg.customFeels || []).filter((f) => f !== LAST_FEEL && !BASE_FEELS.includes(f)), LAST_FEEL];
const whoLabel = (tag) => (tag ? AR.verbOf(tag) || AR.bare(tag) || tag : 'sin etiqueta');
const whoPhrase = (tag) => { const v = tag && AR.verbOf(tag); return v ? 'alguien que ' + v : tag ? AR.bare(tag) || tag : 'quien decides ser'; };
const inPeriod = (t, per, now = new Date()) => { const d = new Date(t); return per === 'Día' ? d.toDateString() === now.toDateString() : per === 'Mes' ? d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear() : d.getFullYear() === now.getFullYear(); };
const periodName = (per, now = new Date()) => (per === 'Día' ? 'hoy' : per === 'Mes' ? now.toLocaleDateString('es-CO', { month: 'long' }) : String(now.getFullYear()));
function votesByIdentity(list) {
  const m = {};
  list.forEach((h) => {
    const k = h.sel.tag || '', r = (m[k] = m[k] || { tag: h.sel.tag, a: 0, f: 0, n: 0 });
    r.n++;
    if (h.ok) { if (h.src === 'forest') r.f++; else r.a++; }
  });
  return Object.values(m).sort((x, y) => (y.a + y.f) - (x.a + x.f) || y.n - x.n);
}
const isComeback = (h) => h.ok && h.from === 'F';
// Recuperación real (sin datos de ejemplo): de las sesiones que siguieron a un abandono, cuántas se completaron.
const recovery = (list) => { const fromF = list.filter((h) => h.from === 'F'); return { n: fromF.length, ok: fromF.filter((h) => h.ok).length }; };

function screenWin() {
  const d = resultData();
  if (!d) return screenC1();
  const { sel, s, before, r } = d;
  const upto = hist().slice(0, r.idx + 1), entry = upto[r.idx] || {};
  const month = upto.filter((h) => inPeriod(h.at, 'Mes') && (h.sel.tag || '') === (sel.tag || ''));
  const mv = month.filter((h) => h.ok).length, mn = month.length, mp = mn ? Math.round(100 * mv / mn) : 0;
  const comeback = s === 'F';
  const feels = feelList();
  const row = (k, v, name) => { const c = AR.counts(k, v, s, before) || [0, 0]; return [name + ', desde ' + s, c[0] + '/' + c[1], (c[0] + 1) + '/' + (c[1] + 1)]; };
  const [ge, gn] = AR.global(s, before);
  const rows = [row('tag', sel.tag, sel.tag || 'Sin etiqueta'), ...(sel.place ? [row('place', sel.place, sel.placeName)] : []), [s === 'E' ? 'Continuidad P(E→E)' : s === 'F' ? 'Recuperación P(F→E)' : 'Reinicio P(R→E)', gn ? pc(Math.round(100 * ge / gn)) : '—', pc(Math.round(100 * (ge + 1) / (gn + 1)))]];
  const color = AR.SPECIES[sel.sp] || '#7DDB8B', v = sel.tag && AR.verbOf(sel.tag);
  return `<section class="screen">
  <div class="col" style="align-items:center;gap:6px;text-align:center"><div class="eyebrow" style="color:var(--ok)">Sesión completada · ${sel.dur} min</div><h1 class="h1" style="font-size:30px">Tu árbol echó raíces</h1></div>
  <div style="align-self:center;width:140px;height:140px;border-radius:50%;background:var(--s1);border:1px solid var(--line);overflow:hidden">${tree(color, sel.sp === 'Guayacán' ? '#E7B93A' : color, 140, sel.sp + ' adulto con raíces')}</div>
  <div class="card vote">
    <div class="row" style="justify-content:space-between;gap:8px"><span class="row" style="gap:8px">${I.vote.replace(/14/g, '20')}<span class="label">Un voto más por</span></span>${comeback ? '<span class="pill ok-outline">Voto de regreso</span>' : ''}</div>
    <div class="who">${esc(whoPhrase(sel.tag))}</div>
    <div class="col" style="gap:6px">
      <div class="row" style="justify-content:space-between;font-size:13px;font-variant-numeric:tabular-nums"><span style="color:var(--tx2)">Este mes: <b style="color:var(--tx)">${mv} ${mv === 1 ? 'voto' : 'votos'}</b> en ${mn} ${mn === 1 ? 'sesión' : 'sesiones'}</span><span style="color:var(--ok);font-weight:600">${pc(mp)}</span></div>
      <div class="bar"><div style="width:${mp}%;background:var(--ok)"></div></div>
      <div class="muted">No necesitas unanimidad: necesitas mayoría.</div>
      ${comeback ? `<div class="muted" style="color:var(--tx2)">Volviste justo después de abandonar: esto es lo que sube tu recuperación P(F${ARW}E).</div>` : ''}
    </div>
  </div>
  <div class="col" style="gap:8px">
    <div class="row" style="justify-content:space-between;align-items:baseline"><span class="label">¿Qué notas en el cuerpo ahora?</span><span class="muted">Opcional</span></div>
    ${ui.creatingFeel ? createRow('saveFeel', 'Nombre del nuevo registro', 'Ej.: Gratitud', 24) : ''}
    <div class="row" style="flex-wrap:wrap;gap:8px">${feels.map((f) => chip(f, entry.feel === f, 'pickFeel', f)).join('')}${ui.creatingFeel ? '' : '<button class="chip add" data-act="startCreateFeel">+ Crear registro</button>'}</div>
  </div>
  <div class="card" style="border-radius:16px;padding:14px 16px">
    <div class="row" style="justify-content:space-between"><span class="label">Tu grafo aprendió</span><span class="pill" style="padding:4px 10px;background:var(--s2);color:var(--ok);font-size:12px;font-weight:600">Nuevo estado: E</span></div>
    <div style="display:grid;grid-template-columns:1fr auto auto;gap:6px 12px;font-size:13px;font-variant-numeric:tabular-nums">${rows.map(([a, b, c]) => `<span style="color:var(--tx2)">${arw(a)}</span><span style="color:var(--mut)">${b}</span><span style="color:var(--ok);font-weight:600">${ARW} ${c}</span>`).join('')}</div>
  </div>
  <div class="muted" style="text-align:center">${esc(sel.placeName)} · ${esc(d.r.startTime || '')} · ${esc(sel.sp || '')}${entry.paused ? ' · con pausa' : ''}</div>
  <div class="grid2 cta"><button class="btn ghost big" data-act="seeVotes">Ver mis votos</button><button class="btn big" data-act="go" data-arg="law">Continuar</button></div>
</section>`;
}
function screenLose() {
  const d = resultData();
  if (!d) return screenC1();
  const { r, sel, s, before } = d, min = Math.floor(r.elapsed / 60000);
  const row = (k, v, name) => { const c = AR.counts(k, v, s, before) || [0, 0]; return [name + ', desde ' + s, c[0] + '/' + c[1], c[0] + '/' + (c[1] + 1)]; };
  const after = hist().slice(0, r.idx + 1);
  const adv = advice(sel, 'F', after), sg = adv.sg, P = adv.nowP;
  const ap = adv.apply, apPlace = ap && ap.changes.find((x) => x.k === 'place'), apDur = ap && ap.changes.find((x) => x.k === 'dur');
  const okCol = (p) => (pct(p) >= TH ? 'var(--ok)' : 'var(--ko)');
  const reasons = ['Notificación', 'Cansancio', 'Interrupción', 'Otra app', 'Otro'];
  const rec = recovery(hist().slice(0, r.idx)), recP = rec.n ? Math.round(100 * rec.ok / rec.n) : null;
  return `<section class="screen">
  <div class="col" style="align-items:center;gap:6px;text-align:center"><div class="eyebrow" style="color:var(--ko)">Sesión abandonada · ${min < 1 ? 'menos de 1 min' : min + ' min'} de ${sel.dur}</div><h1 class="h1" style="font-size:30px">El árbol se secó</h1></div>
  <div style="align-self:center;width:180px;height:180px;border-radius:50%;background:#1A1714;border:1px solid #3A302A;overflow:hidden"><svg width="180" height="180" viewBox="0 0 240 240" role="img" aria-label="Árbol seco con raíces cortas"><rect x="0" y="140" width="240" height="100" fill="#221D19"/><path d="M0 140 H240" stroke="#4A3D34" stroke-width="2"/><path d="M120 140 C116 152 106 160 94 166 M120 140 C124 154 134 160 146 166 M120 140 V172" stroke="#6E5A4C" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M120 140 V92 M120 112 L98 90 M120 104 L144 82 M98 90 L90 74 M144 82 L156 70 M120 92 L112 70" stroke="#7A6352" stroke-width="5" fill="none" stroke-linecap="round"/></svg></div>
  <div style="font-size:15px;color:var(--tx2);text-align:center;line-height:1.5">No es un voto en contra de quien eres.<br>Es información sobre qué te sacó.</div>
  <div class="col" style="gap:8px"><div class="label">¿Qué te sacó de la sesión?</div><div class="row" style="flex-wrap:wrap">${reasons.map((x) => chip(x, r.reason === x, 'pickReason', x, 'ko')).join('')}</div></div>
  <div class="card vote" style="gap:8px">
    <div class="row" style="gap:8px">${I.comeback}<span class="label">Tu regreso</span></div>
    <div style="font-size:15px;line-height:1.45">${recP != null && rec.n >= 5 ? `Después de abandonar, completas la siguiente sesión el <b style="color:var(--ok)">${pc(recP)}</b> de las veces.` : 'Después de abandonar, lo que más pesa es la siguiente sesión.'}</div>
    <div class="muted">Nunca falles dos veces. La próxima sesión vale un voto de regreso.${recP != null && rec.n >= 5 ? ` · ${rec.n.toLocaleString('es-CO')} veces en tu historial` : ''}</div>
  </div>
  <div class="card" style="border-radius:16px;padding:14px 16px">
    <div class="row" style="justify-content:space-between"><span class="label">Tu grafo aprendió</span><span class="pill" style="padding:4px 10px;background:#2A1F1A;color:var(--ko);font-size:12px;font-weight:600">Nuevo estado: F</span></div>
    <div style="display:grid;grid-template-columns:1fr auto auto;gap:6px 12px;font-size:13px;font-variant-numeric:tabular-nums">${[row('dur', sel.dur, AR.DUR.label[AR.bucket(sel.dur)]), ...(sel.place ? [row('place', sel.place, sel.placeName)] : [])].map(([a, b, c]) => `<span style="color:var(--tx2)">${esc(a)}</span><span style="color:var(--mut)">${b}</span><span style="color:var(--ko);font-weight:600">${ARW} ${c}</span>`).join('')}</div>
    <div style="font-size:13px;line-height:1.45;padding-top:8px;border-top:1px solid var(--line)">Próxima sesión: con la misma configuración, tu pronóstico es <strong style="color:${okCol(P)}">${pc(pct(P))}</strong>.${sg ? ' ' + adviceHtml(adv, okCol) : ''}</div>
  </div>
  <div class="grid2 cta"><button class="btn ghost big" data-act="seeVotes">Ver mis votos</button><button class="btn big" style="font-size:14px;padding:0 10px" data-act="retry">${!ap ? 'Volver a intentar' : apPlace ? 'Intentar en ' + esc(apPlace.label) : 'Probar con ' + apDur.v + ' min'}</button></div>
</section>`;
}

/* ───────── La ley que te arraiga ─────────
   Al terminar una sesión, Arraigo publica una ley de «El Código del Poder» según la etiqueta.
   Cada etiqueta tiene cuatro leyes (LEYES.POOLS): primero las que no has visto y, agotadas, la que menos has visto.
   Sesión abandonada → leyes de regreso. Sin etiqueta asociada → la ley del día del libro. */
const lawStore = () => ({ seen: {}, journal: [], ...read(K.laws, {}) });
const lawKey = (tag) => (tag ? AR.bare(tag).toLowerCase() : '');
function lawPool(tag, ok) {
  if (!ok) return { kind: 'regreso', key: '__regreso', pool: LEYES.REGRESO };
  const k = lawKey(tag);
  if (LEYES.POOLS[k]) return { kind: 'tag', key: k, pool: LEYES.POOLS[k] };
  return { kind: 'dia', key: null, pool: [LEYES.ofDay(new Date()).n] };
}
function leastSeen(info) {
  const seen = lawStore().seen[info.key] || {};
  return info.pool.reduce((best, n) => ((seen[n] || 0) < (seen[best] || 0) ? n : best), info.pool[0]);
}
function markSeen(key, n) {
  if (!key) return;
  const st = lawStore(), row = { ...(st.seen[key] || {}) };
  row[n] = (row[n] || 0) + 1;
  write(K.laws, { ...st, seen: { ...st.seen, [key]: row } });
}
/* La ley de este resultado: se elige una sola vez y queda guardada con el resultado. */
function resultLaw(d) {
  const info = lawPool(d.sel.tag, d.r.ok);
  if (d.r.law && info.pool.includes(d.r.law)) return { info, n: d.r.law };
  const n = info.kind === 'dia' ? info.pool[0] : leastSeen(info);
  markSeen(info.key, n);
  write(K.result, { ...d.r, law: n });
  d.r.law = n;
  return { info, n };
}
const sessionId = (d) => { const h = hist()[d.r.idx]; return h ? h.at : d.r.idx; };
function screenLaw() {
  const d = resultData();
  if (!d) return screenC1();
  const { r, sel } = d, { info, n } = resultLaw(d), law = LEYES.byN(n);
  const ok = !!r.ok, tag = sel.tag, name = tag ? AR.bare(tag) || tag : 'Sin etiqueta', v = tag && AR.verbOf(tag);
  const accent = ok ? 'var(--ok)' : '#F2C94C', side = ui.lawSide === 'ng' ? 'ng' : 'vp';
  const min = Math.floor((r.elapsed || 0) / 60000);
  const saved = lawStore().journal.find((j) => j.session === sessionId(d) && j.n === n);
  const idx = info.pool.indexOf(n), seen = lawStore().seen[info.key] || {};
  let heading, lead, why;
  if (!ok) {
    heading = !tag ? 'Sigues decidiendo quién eres' : v ? 'Sigues siendo alguien que ' + esc(v) : 'Sigues eligiendo: ' + esc(tag);
    lead = 'Un abandono no borra quién eres. Es información, y esta ley es para volver.';
    why = 'Ley de regreso ' + (idx + 1) + ' de ' + info.pool.length;
  } else if (info.kind === 'tag') {
    heading = 'La ley de alguien que ' + esc(v || name);
    lead = 'Acabas de votar por esa identidad. Esto es lo que haría hoy.';
    why = 'Ley ' + (idx + 1) + ' de ' + info.pool.length + ' de «' + esc(name) + '»';
  } else {
    heading = 'Tu ley de hoy';
    lead = tag ? '«' + esc(tag) + '» aún no tiene leyes asignadas, así que Arraigo publica la ley de hoy en el libro.' : 'La sesión no tiene etiqueta asociada, así que Arraigo publica la ley de hoy en el libro.';
    why = 'Ley del día · ' + LEYES.dateOf(law);
  }
  const dots = info.pool.length > 1 ? `<div class="row" style="gap:5px" aria-hidden="true">${info.pool.map((x, i) => `<span class="lawdot" style="${i === idx ? 'background:' + accent + ';border-color:' + accent : seen[x] ? 'background:var(--line2)' : ''}"></span>`).join('')}</div>` : '';
  const segBtn = (k, label) => `<button class="seg ${side === k ? 'on' : ''}" style="${side === k ? 'background:' + accent : ''}" data-act="lawSide" data-arg="${k}" aria-pressed="${side === k}">${label}</button>`;
  return `<section class="screen" style="gap:14px">
  <div class="col" style="gap:6px">
    <div class="row" style="gap:8px;color:${accent}">${I.root}<span class="eyebrow" style="color:${accent}">${ok ? 'Sesión completada' : 'Sesión abandonada'} · ${esc(name)} · ${ok ? sel.dur + ' min' : (min < 1 ? 'menos de 1 min' : min + ' min') + ' de ' + sel.dur}</span></div>
    <h1 class="h1">${heading}</h1>
    <div style="font-size:14px;color:var(--tx2);line-height:1.45">${lead}</div>
  </div>
  <article class="card" style="padding:18px;gap:12px" aria-label="Ley ${law.n}: ${esc(law.t)}">
    <div class="row" style="flex-wrap:wrap"><span class="pill" style="padding:4px 10px;background:transparent;border:1px solid ${accent};color:${accent};font-size:12px;font-weight:600">Ley ${law.n}</span><span class="muted">${esc(LEYES.dateOf(law))} · ${esc(LEYES.cycleOf(law))}</span></div>
    <h2 class="h2" style="font-size:21px;line-height:1.2">${esc(law.t)}</h2>
    <p style="margin:0;font-family:'Space Grotesk',sans-serif;font-size:19px;font-weight:500;line-height:1.3;color:${accent}">${esc(law.q)}</p>
    <p style="margin:0;font-size:14px;color:var(--tx2);line-height:1.5">${esc(law.b)}</p>
    <div style="height:1px;background:var(--line)"></div>
    <div class="segs" role="group" aria-label="Aplicar la ley en">${segBtn('vp', 'Vida personal')}${segBtn('ng', 'Negocios')}</div>
    <p style="margin:0;font-size:14px;line-height:1.5" aria-live="polite">${esc(side === 'vp' ? law.vp : law.ng)}</p>
    <div class="muted">Fuente: ${esc(law.src)}</div>
  </article>
  <div class="row" style="justify-content:space-between;gap:10px">
    <div class="row" style="gap:8px;min-width:0">${dots}<span class="muted">${why}</span></div>
    ${info.pool.length > 1 ? `<button class="btn link" style="gap:6px;padding:0 6px;color:var(--tx2);font-weight:600" data-act="otherLaw" aria-label="Mostrar otra ley de este grupo">${I.cycle}Otra ley</button>` : ''}
  </div>
  <div class="col cta" style="gap:10px">
    ${saved
      ? `<button class="btn big ghost" style="gap:8px;border-color:${accent};color:${accent};background:var(--s2);font-weight:600" data-act="saveLaw" aria-pressed="true">${I.check}En tu bitácora · ${saved.side === 'ng' ? 'negocios' : 'vida personal'}</button>`
      : `<button class="btn big ghost" style="gap:8px;font-weight:600" data-act="saveLaw" aria-pressed="false">${I.bookmark}Guardar en mi bitácora</button>`}
    <div class="grid2"><button class="btn ghost big" data-act="go" data-arg="forest">Ver mi bosque</button><button class="btn big" style="background:${accent}" data-act="newSession">${ok ? 'Plantar otro' : 'Plantar de nuevo'}</button></div>
  </div>
</section>`;
}
function screenJournal() {
  const list = [...lawStore().journal].sort((a, b) => b.at - a.at);
  return `<section class="screen">
  <div class="row" style="gap:10px"><button class="iconbtn" data-act="go" data-arg="c1" aria-label="Volver a configurar sesión">${I.back}</button><h1 class="h2">Bitácora de leyes</h1></div>
  <div class="muted" style="font-size:13px">Las leyes que guardaste al terminar tus sesiones, con la acción que elegiste.</div>
  ${list.length ? list.map((j) => { const law = LEYES.byN(j.n); return `<div class="card" style="gap:8px">
    <div class="row" style="justify-content:space-between;gap:8px"><span class="muted">${esc(new Date(j.at).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' }))} · ${esc(j.tag || 'Sin etiqueta')}</span><button class="btn link" style="min-height:36px;padding:0 4px" data-act="dropLaw" data-arg="${j.at}" aria-label="Quitar la ley ${law.n} de la bitácora">Quitar</button></div>
    <div style="font-family:'Space Grotesk',sans-serif;font-size:17px;font-weight:600;line-height:1.25">Ley ${law.n} · ${esc(law.t)}</div>
    <div style="font-size:14px;color:var(--ok);line-height:1.4">${esc(law.q)}</div>
    <div style="font-size:14px;line-height:1.5"><span class="label">${j.side === 'ng' ? 'Negocios' : 'Vida personal'}:</span> ${esc(j.side === 'ng' ? law.ng : law.vp)}</div>
  </div>`; }).join('') : '<div class="muted">Aún no has guardado leyes. Al terminar una sesión, toca «Guardar en mi bitácora».</div>'}
</section>`;
}

function screenForest() {
  const h = hist(), now = new Date();
  const ph = h.filter((x) => inPeriod(x.at, ui.per, now)), base = AR.seed() ? AR.BASE.periods[ui.per] : [0, 0, 0];
  const v = base[0] + ph.filter((x) => x.ok).length, s = base[1] + ph.filter((x) => !x.ok).length, min = base[2] + ph.filter((x) => x.ok).reduce((a, x) => a + x.sel.dur, 0);
  const total = 72, nd = v + s ? Math.round(total * s / (v + s)) : 0, nv = v + s ? total - nd : 0;
  let cells = '';
  for (let i = 0; i < total; i++) { const k = (i * 37) % total; const dead = k < nd, alive = !dead && k < nd + nv; cells += `<i><b style="width:${dead ? 10 : alive ? 14 + ((i * 7) % 3) * 2 : 6}px;height:${dead ? 10 : alive ? 14 + ((i * 7) % 3) * 2 : 6}px;background:${dead ? '#8C6B4F' : alive ? (i % 3 ? '#7DDB8B' : i % 5 ? '#5FB870' : '#F2C94C') : '#2B4235'}"></b></i>`; }
  const PAR = { Etiqueta: 'tag', 'Duración': 'dur', Lugar: 'place', Hora: 'hour' }, k = PAR[ui.par];
  const keys = k === 'tag' ? allTags() : k === 'dur' ? AR.DUR.keys : k === 'place' ? placeNames() : AR.HOURS;
  const lab = (x) => (k === 'dur' ? AR.DUR.label[x] : x);
  const val = keys.includes(ui.val) ? ui.val : keys[0];
  const pr = (x, st) => { const p = AR.pk(k, k === 'dur' ? AR.DUR.rep[x] : x, st, h); return p == null ? null : pct(p); };
  const f = (p) => (p == null ? '—' : pc(p)), cf = (p) => (p == null ? '—' : pc(100 - p));
  const ee = pr(val, 'E'), fe = pr(val, 'F'), re = pr(val, 'R');
  let best = null, worst = null;
  keys.forEach((x) => { const a = pr(x, 'E'), b = pr(x, 'F'); if (a != null && (best == null || a > pr(best, 'E'))) best = x; if (b != null && (worst == null || b < pr(worst, 'F'))) worst = x; });
  const T = (x, y, a, c, txt) => `<text x="${x}" y="${y}" text-anchor="${a}" fill="${c}" font-size="13" font-weight="600" font-family="Inter">${txt}</text>`;
  return `<section class="screen">
  <div class="row" style="gap:10px"><button class="iconbtn" data-act="go" data-arg="c1" aria-label="Volver a configurar sesión">${I.back}</button><h1 class="h2">Bosque y estadísticas</h1></div>
  <div class="tabs">${['Día', 'Mes', 'Año'].map((p) => `<button class="tab ${ui.per === p ? 'on' : ''}" data-act="per" data-arg="${p}" aria-pressed="${ui.per === p}">${p}</button>`).join('')}</div>
  <div class="forest" role="img" aria-label="Bosque: ${v} árboles vivos y ${s} secos">${cells}</div>
  <div class="tiles"><div class="tile"><b style="color:var(--ok)">${v.toLocaleString('es-CO')}</b><span>vivos</span></div><div class="tile"><b style="color:var(--ko)">${s}</b><span>secos</span></div><div class="tile"><b>${pc(v + s ? Math.round(100 * v / (v + s)) : 0)}</b><span>éxito</span></div><div class="tile"><b>${ui.per === 'Año' ? Math.floor(min / 60).toLocaleString('es-CO') + '\u00A0h' : hm(min)}</b><span>enfoque</span></div></div>
  ${votesSection(ph)}
  <div class="col" style="gap:4px"><h2 class="h2" style="font-size:20px">Grafo de Markov por parámetro</h2><div class="muted" style="font-size:13px">Elige parámetro y valor · mismo modelo del pronóstico</div></div>
  <div class="grid4" style="gap:6px">${Object.keys(PAR).map((p) => `<button class="chip ${ui.par === p ? 'on' : ''}" style="width:100%;padding:0;font-size:13px;border-radius:12px" data-act="par" data-arg="${p}">${p}</button>`).join('')}</div>
  <div class="scroller">${keys.map((x) => chip(lab(x), val === x, 'val', x)).join('')}</div>
  <div class="card" style="padding:12px 10px;align-items:center"><svg width="100%" viewBox="0 0 350 246" style="max-width:330px" role="img" aria-label="Transiciones de ${esc(lab(val))}">
    <defs><marker id="ah" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M2 1L8 5L2 9" fill="none" stroke="context-stroke" stroke-width="1.6" stroke-linecap="round"/></marker></defs>
    <path d="M64 82 C 50 30, 110 30, 96 82" fill="none" stroke="#7DDB8B" stroke-width="1.8" marker-end="url(#ah)"/><path d="M254 82 C 240 30, 300 30, 286 82" fill="none" stroke="#EE8A6B" stroke-width="1.8" marker-end="url(#ah)"/>
    <line x1="114" y1="99" x2="234" y2="99" stroke="#EE8A6B" stroke-width="1.8" marker-end="url(#ah)"/><line x1="236" y1="121" x2="116" y2="121" stroke="#7DDB8B" stroke-width="1.8" marker-end="url(#ah)"/>
    <line x1="154" y1="184" x2="106" y2="136" stroke="#7DDB8B" stroke-width="1.8" marker-end="url(#ah)"/><line x1="196" y1="184" x2="244" y2="136" stroke="#EE8A6B" stroke-width="1.8" marker-end="url(#ah)"/>
    ${T(80, 22, 'middle', '#7DDB8B', f(ee))}${T(270, 22, 'middle', '#EE8A6B', cf(fe))}${T(175, 90, 'middle', '#EE8A6B', cf(ee))}${T(175, 142, 'middle', '#7DDB8B', f(fe))}${T(124, 176, 'end', '#7DDB8B', f(re))}${T(226, 176, 'start', '#EE8A6B', cf(re))}
    <circle cx="80" cy="110" r="34" fill="#1E3026" stroke="#7DDB8B" stroke-width="1.5"/><circle cx="270" cy="110" r="34" fill="#2A1F1A" stroke="#EE8A6B" stroke-width="1.5"/><circle cx="175" cy="208" r="30" fill="#1E2621" stroke="#5E7F6B" stroke-width="1.5"/>
    <text x="80" y="108" text-anchor="middle" fill="#EDF3EE" font-size="18" font-weight="700" font-family="Space Grotesk">E</text><text x="80" y="125" text-anchor="middle" fill="#9FB5A7" font-size="12">éxito</text>
    <text x="270" y="108" text-anchor="middle" fill="#EDF3EE" font-size="18" font-weight="700" font-family="Space Grotesk">F</text><text x="270" y="125" text-anchor="middle" fill="#9FB5A7" font-size="12">abandono</text>
    <text x="175" y="206" text-anchor="middle" fill="#EDF3EE" font-size="18" font-weight="700" font-family="Space Grotesk">R</text><text x="175" y="222" text-anchor="middle" fill="#9FB5A7" font-size="12">reinicio</text>
  </svg></div>
  <div class="card" style="padding:16px;gap:12px"><div class="row label" style="justify-content:space-between"><span>P(éxito) por ${ui.par.toLowerCase()}</span><span>desde E · desde F</span></div>
    ${keys.map((x) => { const a = pr(x, 'E'), b = pr(x, 'F'); return `<div class="prow"><div style="font-weight:${x === val ? 600 : 400}">${esc(lab(x))}</div><div class="bar" style="height:10px"><div style="height:10px;width:${a || 0}%;background:${x === val ? '#7DDB8B' : '#5E7F6B'}"></div></div><div class="v">${f(a)} · ${f(b)}</div></div>`; }).join('')}
  </div>
  ${best != null ? `<div class="card" style="background:var(--s2);border:none;border-radius:16px;gap:6px"><div class="eyebrow" style="color:var(--ok)">Tu 20 % que rinde</div><div style="font-size:14px;line-height:1.5">Por ${ui.par.toLowerCase()}: <strong>${esc(lab(best))}</strong> es tu mejor valor (${pc(pr(best, 'E'))} tras un éxito).${worst != null && worst !== best ? ` <strong>${esc(lab(worst))}</strong> es el más frágil: tras un abandono solo llegas al ${pc(pr(worst, 'F'))}.` : ''}</div></div>` : `<div class="muted">Aún no hay historial para este parámetro. Cada sesión que termines llenará este grafo.</div>`}
  <div class="card" style="padding:16px"><div class="row label" style="justify-content:space-between"><span>Tu matriz global</span><span>éxito · abandono · sesiones</span></div>
    ${['E', 'F', 'R'].map((st) => { const [e, n] = AR.global(st, h); const p = n ? Math.round(100 * e / n) : null; return `<div class="prow" style="grid-template-columns:70px 1fr 132px"><div>Desde ${st}</div><div class="bar" style="height:10px;background:#4A3A33"><div style="height:10px;width:${p || 0}%;background:#7DDB8B"></div></div><div class="v">${p == null ? '—' : pc(p) + ' · ' + pc(100 - p)} · ${n}</div></div>`; }).join('')}
    <div class="muted">Probabilidad de que la siguiente sesión termine en éxito según cómo terminó la anterior. Se actualiza con cada árbol.</div>
  </div>
  ${accuracyCard()}
</section>`;
}

/* ───────── ¿Acierta el pronóstico? ───────── */
const dec = (x, d = 3) => x.toLocaleString('es-CO', { minimumFractionDigits: d, maximumFractionDigits: d });
const wTxt = (w) => AR.PARAMS.map((k) => AR.NAMES[k] + ' ' + dec(w[k], 2).replace(/,?0+$/, '').replace(/,$/, '')).join(' · ');
let btCache = null;
function accuracyCard() {
  const list = [...hist()].sort((a, b) => startOf(a) - startOf(b)), sig = list.length + ':' + JSON.stringify(AR.W);
  if (!btCache || btCache.sig !== sig) btCache = { sig, r: AR.backtest(list) };
  const r = btCache.r, custom = !!settings.weights, tn = ui.tuned;
  const head = '<div class="row label" style="justify-content:space-between"><span>¿Acierta el pronóstico?</span><span>con tu historial real</span></div>';
  if (r.n < 50) return `<div class="card" style="padding:16px;gap:8px">${head}<div class="muted" style="font-size:13px">Hace falta más historial: hay ${r.n.toLocaleString('es-CO')} ${r.n === 1 ? 'sesión' : 'sesiones'} con estado de partida y se necesitan al menos 50. Importa tu historial de Forest o sigue plantando.</div></div>`;
  const better = r.brier < r.base;
  const g4 = 'display:grid;grid-template-columns:1.3fr 1fr 1fr 1fr;gap:8px;font-size:13px;font-variant-numeric:tabular-nums;align-items:baseline';
  const rows = r.bins.filter((b) => b.n).map((b) => `<div style="${g4}"><span>${Math.round(b.lo * 100)}–${pc(Math.round(b.hi * 100))}</span><span style="text-align:right;color:var(--tx2)">${pc(Math.round(b.said * 100))}</span><b style="text-align:right;color:${Math.abs(b.got - b.said) <= 0.1 ? 'var(--ok)' : 'var(--amber)'}">${pc(Math.round(b.got * 100))}</b><span style="text-align:right;color:var(--mut)">${b.n.toLocaleString('es-CO')}</span></div>`).join('');
  const tuneBox = !tn ? `<button class="btn ghost" data-act="tuneW">Ajustar los pesos con mi historial</button>`
    : tn === 'few' ? '<div class="muted">Hacen falta al menos 80 sesiones para ajustar los pesos sin engañarse.</div>'
    : tn.test < tn.current - 0.001 ? `<div class="card dashed" style="gap:8px"><div style="font-size:13px;line-height:1.5">Con pesos ajustados (${esc(wTxt(tn.w))}), el error en tus ${tn.n.toLocaleString('es-CO')} sesiones más recientes baja de ${dec(tn.current)} a <b style="color:var(--ok)">${dec(tn.test)}</b>. Se ajustaron con el 70&nbsp;% más antiguo de tu historial.</div><div class="grid2"><button class="btn ghost" data-act="dropTune">Dejarlos así</button><button class="btn" data-act="useTune">Usar estos pesos</button></div></div>`
    : `<div class="muted">Tus pesos actuales ya funcionan igual o mejor que cualquier ajuste en tus sesiones más recientes (error ${dec(tn.current)}).</div>`;
  return `<div class="card" style="padding:16px;gap:10px">${head}
    <div style="font-size:14px;line-height:1.5">Probé el pronóstico con tus ${r.n.toLocaleString('es-CO')} sesiones, cada una pronosticada solo con las anteriores. Error medio (Brier): <b style="color:${better ? 'var(--ok)' : 'var(--ko)'}">${dec(r.brier)}</b>; sin etiqueta, duración, lugar ni hora sería ${dec(r.base)}. Más bajo es mejor.</div>
    <div class="col" style="gap:6px"><div class="label" style="${g4};font-size:12px"><span>Tramo</span><span style="text-align:right">Dijo</span><span style="text-align:right">Pasó</span><span style="text-align:right">Sesiones</span></div>${rows}</div>
    <div class="muted">Un pronóstico bien calibrado acierta en la misma proporción que promete (verde: a 10 puntos o menos).</div>
    <div class="muted">Pesos en uso: ${esc(wTxt(AR.W))}${custom ? ' (ajustados)' : ''}.</div>
    ${custom ? '<button class="btn link" data-act="resetW" style="align-self:flex-start;padding:0">Volver a los pesos originales</button>' : ''}
    ${tuneBox}
  </div>`;
}

function votesSection(ph) {
  const ids = votesByIdentity(ph), max = Math.max(1, ...ids.map((x) => x.n));
  const votes = ids.reduce((a, x) => a + x.a + x.f, 0), sessions = ph.length, fromForest = ids.reduce((a, x) => a + x.f, 0);
  const comebacks = ph.filter(isComeback).length;
  const fc = {}; ph.forEach((h) => { if (h.feel) fc[h.feel] = (fc[h.feel] || 0) + 1; });
  const feels = Object.keys(fc).sort((a, b) => fc[b] - fc[a]);
  const w = (n) => (100 * n / max).toFixed(1) + '%';
  const decl = settings.declaration || '';
  const sw = (c) => `<span class="sw" style="background:${c}"></span>`;
  return `<section class="col" id="votos" style="gap:12px;scroll-margin-top:12px" aria-labelledby="votosT">
    <div class="col" style="gap:4px"><h2 class="h2" id="votosT" style="font-size:20px">Tus votos · ${periodName(ui.per)}</h2><div class="muted" style="font-size:13px">Cada sesión completada es un voto por quien eliges ser, en Arraigo o en tu historial de Forest. Dure lo que dure, vale uno.</div></div>
    ${sessions ? `<div class="card" style="gap:9px">
      <div class="row label" style="justify-content:space-between;font-size:12px"><span>Alguien que…</span><span>votos / sesiones</span></div>
      <div class="row" style="flex-wrap:wrap;gap:4px 12px;font-size:12px;color:var(--tx2)"><span class="row" style="gap:6px">${sw('#7DDB8B')}Arraigo</span><span class="row" style="gap:6px">${sw('#3F8A50')}Forest</span><span class="row" style="gap:6px">${sw('#6B4A3C')}Sin voto</span></div>
      ${ids.map((x) => `<div class="vrow"><span class="vwho">${esc(whoLabel(x.tag))}</span><span class="vbar" role="img" aria-label="${x.a + x.f} votos (${x.a} en Arraigo, ${x.f} de Forest) en ${x.n} sesiones"><i style="width:${w(x.a)};background:#7DDB8B"></i><i style="width:${w(x.f)};background:#3F8A50"></i><i style="width:${w(x.n - x.a - x.f)};background:#6B4A3C"></i></span><span class="v">${(x.a + x.f).toLocaleString('es-CO')}/${x.n.toLocaleString('es-CO')}</span></div>`).join('')}
    </div>
    <div class="grid2">
      <div class="tile" style="text-align:left;padding:12px"><b style="color:var(--ok);font-size:24px">${pc(Math.round(100 * votes / sessions))}</b><span style="font-size:12px;line-height:1.35;display:block">Tu mayoría: ${votes.toLocaleString('es-CO')} ${votes === 1 ? 'voto' : 'votos'} en ${sessions.toLocaleString('es-CO')} ${sessions === 1 ? 'sesión' : 'sesiones'}${fromForest ? ' · ' + fromForest.toLocaleString('es-CO') + ' de Forest' : ''}</span></div>
      <div class="tile" style="text-align:left;padding:12px"><b style="font-size:24px">${comebacks.toLocaleString('es-CO')}</b><span style="font-size:12px;line-height:1.35;display:block">Votos de regreso: volviste justo después de abandonar</span></div>
    </div>
    <div class="card" style="gap:8px"><span class="label">Lo que notaste al terminar</span>${feels.length ? `<div class="row" style="flex-wrap:wrap;gap:6px">${feels.map((f) => `<span class="pill" style="background:var(--s2);font-size:13px">${esc(f)} <b style="color:var(--ok);font-variant-numeric:tabular-nums">${fc[f]}</b></span>`).join('')}</div>` : '<div class="muted">Al terminar una sesión puedes anotar qué notas en el cuerpo. Aquí verás lo que más se repite.</div>'}</div>`
    : `<div class="card dashed"><div class="muted" style="font-size:13px">Aún no hay votos ${ui.per === 'Día' ? 'hoy' : 'en este periodo'}. Cada sesión que completes, o que importes de Forest, suma uno.${AR.seed() ? ' Los datos de ejemplo no cuentan como votos.' : ''}</div></div>`}
    ${ui.editingDecl ? `<div class="card dashed" style="gap:10px"><label class="label" for="decl">Tu declaración</label><textarea class="input" id="decl" rows="3" maxlength="280" placeholder="Soy una persona que…">${esc(ui.declDraft)}</textarea><div class="grid2"><button class="btn ghost" data-act="cancelDecl">Cancelar</button><button class="btn" data-act="saveDecl">Guardar</button></div></div>`
    : `<div class="card dashed" style="flex-direction:row;align-items:center;gap:12px"><div class="col grow" style="gap:2px;min-width:0"><span class="label">Tu declaración</span><span style="font-size:14px;color:var(--tx2);line-height:1.4;overflow-wrap:anywhere;white-space:pre-line">${decl ? esc(decl) : 'Soy una persona que… (la escribes tú)'}</span></div><button class="btn ghost" style="flex-shrink:0" data-act="editDecl">${decl ? 'Editar' : 'Escribir'}</button></div>`}
  </section>`;
}

/* ───────── Render y navegación ───────── */
/* ───────── Editar etiquetas ───────── */
function tagCounts() {
  const n = {};
  hist().forEach((h) => { if (h.sel.tag) n[h.sel.tag] = (n[h.sel.tag] || 0) + 1; });
  (cfg.customTags || []).forEach((t) => { if (!(t in n)) n[t] = 0; });
  return n;
}
function screenTags() {
  const n = tagCounts(), list = Object.keys(n).sort((a, b) => n[b] - n[a] || a.localeCompare(b, 'es'));
  const seedOnly = AR.seed() ? AR.TAGS.filter((t) => !(t in n)) : [];
  const row = (t) => {
    if (ui.editTag === t) {
      const target = (ui.draft || '').trim(), merge = target && target !== t && target in n;
      return `<div class="card" style="gap:10px">
        <form class="row" data-form="renameTag" onsubmit="return false"><input class="input" id="draft" value="${esc(ui.draft)}" aria-label="Nuevo nombre para ${esc(t)}" autocomplete="off" enterkeyhint="done"></form>
        <label class="col" style="gap:6px" for="verbDraft"><span class="label">Se lee como: alguien que…</span><input class="input" id="verbDraft" value="${esc(ui.verbDraft || '')}" placeholder="${esc(AR.verbAuto(ui.draft || t) || 'ej.: lee la Biblia')}" autocomplete="off" enterkeyhint="done" style="flex:none"></label>
        ${ui.tagError ? `<div class="muted" style="color:var(--ko)">${esc(ui.tagError)}</div>` : ''}
        ${ui.confirmMerge && merge ? `<div class="card warn" style="gap:10px"><div style="font-size:14px;line-height:1.45;color:#F5D9CF">«${esc(target)}» ya existe con ${n[target] === 1 ? '1 sesión' : n[target].toLocaleString('es-CO') + ' sesiones'}. Si continúas, ${n[t] === 1 ? 'la sesión' : 'las ' + n[t].toLocaleString('es-CO') + ' sesiones'} de «${esc(t)}» ${n[t] === 1 ? 'se suma' : 'se suman'} a ella y «${esc(t)}» desaparece.</div><div class="grid2"><button class="btn ghost" data-act="cancelRename">Cancelar</button><button class="btn" style="background:var(--ko);color:#2A1F1A" data-act="renameTag" data-arg="merge">Fusionar</button></div></div>`
        : `<div class="grid2"><button class="btn ghost" data-act="cancelRename">Cancelar</button><button class="btn" data-act="renameTag">Guardar</button></div>`}
      </div>`;
    }
    return `<div class="row" style="padding:10px 0;border-bottom:1px solid var(--line)"><div class="col grow" style="gap:2px;min-width:0"><span style="font-size:15px;overflow-wrap:anywhere">${esc(t)}</span><span class="muted">${AR.verbOf(t) ? 'Se lee: alguien que ' + esc(AR.verbOf(t)) + ' · ' : ''}${n[t] === 1 ? '1 sesión' : n[t].toLocaleString('es-CO') + ' sesiones'}</span></div><button class="btn ghost" data-act="editTag" data-arg="${esc(t)}" aria-label="Editar ${esc(t)}">Editar</button></div>`;
  };
  return `<section class="screen">
  <div class="row" style="gap:10px"><button class="iconbtn" data-act="go" data-arg="c1" aria-label="Volver a configurar sesión">${I.back}</button><h1 class="h2">Editar etiquetas</h1></div>
  ${ui.notice ? `<div class="banner" role="status"><div class="grow">${ui.notice}</div><button class="iconbtn" style="width:44px;height:44px;border:none;background:transparent" data-act="hideNotice" aria-label="Cerrar aviso">×</button></div>` : ''}
  <div class="muted" style="font-size:13px">Al cambiar el nombre, se corrige en todas tus sesiones; así, la etiqueta conserva su historial y su pronóstico. Si el nombre nuevo ya existe, las dos se fusionan.</div>
  <div class="col">${list.length ? list.map(row).join('') : '<div class="muted">Aún no tienes etiquetas propias ni sesiones registradas.</div>'}</div>
  ${seedOnly.length ? `<div class="muted">Las etiquetas de ejemplo (${seedOnly.map(esc).join(', ')}) no se editan: desaparecen al desactivar los datos de ejemplo.</div>` : ''}
</section>`;
}
function renameTag(from, to) {
  const h = hist();
  let changed = 0;
  h.forEach((x) => { if (x.sel.tag === from) { x.sel.tag = to; changed++; } });
  write(K.hist, h);
  const custom = [...new Set((cfg.customTags || []).map((t) => (t === from ? to : t)))];
  const verbs = { ...(cfg.verbs || {}) };
  if (verbs[from] && !verbs[to]) verbs[to] = verbs[from];
  delete verbs[from];
  saveCfg({ customTags: custom, tag: cfg.tag === from ? to : cfg.tag, firstTag: null, verbs });
  AR.setVerbs(verbs);
  const a = read(K.active, null); if (a && a.sel.tag === from) write(K.active, { ...a, sel: { ...a.sel, tag: to } });
  const r = read(K.result, null); if (r && r.run && r.run.sel.tag === from) write(K.result, { ...r, run: { ...r.run, sel: { ...r.run.sel, tag: to } } });
  return changed;
}

/* ───────── Lugares ─────────
   Renombrar, borrar y fijar o quitar la ubicación de cada lugar. Las sesiones registradas se conservan. */
const placeSessions = (name) => hist().filter((h) => h.sel.place === name).length;
function screenPlaces() {
  const gpsLine = gps.status === 'pending' ? 'Buscando tu ubicación…' : gps.status !== 'ok' ? 'Sin GPS: activa la ubicación para fijar lugares.' : gpsPrecise() ? 'Tu ubicación ahora: margen de ±' + fmtDist(gps.acc || 0) + '.' : 'Ubicación imprecisa (±' + fmtDist(gps.acc) + '): acércate a una ventana o espera para fijar lugares.';
  const row = (p) => {
    const n = placeSessions(p.name), has = p.lat != null, dist = has && gps.status === 'ok' ? meters(gps, p) : null;
    const sub = (has ? 'Con ubicación' + (dist != null ? ' · a ' + fmtDist(dist) + ' de ti' : '') : 'Sin ubicación') + ' · ' + (n === 1 ? '1 sesión' : n.toLocaleString('es-CO') + ' sesiones');
    if (ui.editPlace !== p.name) return `<div class="row" style="padding:10px 0;border-bottom:1px solid var(--line)"><div class="col grow" style="gap:2px;min-width:0"><span style="font-size:15px;overflow-wrap:anywhere">${esc(p.name)}</span><span class="muted">${sub}</span></div><button class="btn ghost" data-act="editPlace" data-arg="${esc(p.name)}" aria-label="Editar ${esc(p.name)}">Editar</button></div>`;
    const near = gpsPrecise() ? places.filter((q) => q.name !== p.name && q.lat != null && meters(gps, q) <= RADIUS).map((q) => q.name) : [];
    return `<div class="card" style="gap:10px;margin:6px 0">
      <form class="row" data-form="renamePlace" onsubmit="return false"><input class="input" id="draft" value="${esc(ui.draft)}" aria-label="Nombre de ${esc(p.name)}" autocomplete="off" enterkeyhint="done"></form>
      ${ui.placeError ? `<div class="muted" style="color:var(--ko)">${esc(ui.placeError)}</div>` : ''}
      <div class="muted">${sub}</div>
      <div class="grid2"><button class="btn ghost" data-act="pinPlace" ${gpsPrecise() ? '' : 'disabled'}>Fijar aquí</button><button class="btn ghost" data-act="unpinPlace" ${has ? '' : 'disabled'}>Quitar ubicación</button></div>
      ${near.length ? `<div class="muted" style="color:var(--amber)">Cerca de aquí ya está «${near.map(esc).join('», «')}»: el GPS elegirá el más cercano.</div>` : ''}
      ${ui.confirmDelPlace ? `<div class="card warn" style="gap:10px"><div style="font-size:14px;line-height:1.45;color:#F5D9CF">¿Borrar «${esc(p.name)}»? ${n ? (n === 1 ? 'La sesión registrada allí se conserva' : 'Las ' + n.toLocaleString('es-CO') + ' sesiones registradas allí se conservan') + ' con ese nombre.' : 'No tiene sesiones.'}</div><div class="grid2"><button class="btn ghost" data-act="keepPlace">Cancelar</button><button class="btn" style="background:var(--ko);color:#2A1F1A" data-act="delPlace">Borrar</button></div></div>`
        : `<div class="grid2"><button class="btn ghost" data-act="askDelPlace">Borrar lugar</button><button class="btn" data-act="renamePlace">Guardar</button></div>`}
      <button class="btn link" data-act="cancelPlace">Cancelar</button>
    </div>`;
  };
  return `<section class="screen">
  <div class="row" style="gap:10px"><button class="iconbtn" data-act="go" data-arg="c1" aria-label="Volver a configurar sesión">${I.back}</button><h1 class="h2">Lugares</h1></div>
  ${ui.notice ? `<div class="banner" role="status"><div class="grow">${ui.notice}</div><button class="iconbtn" style="width:44px;height:44px;border:none;background:transparent" data-act="hideNotice" aria-label="Cerrar aviso">×</button></div>` : ''}
  <div class="muted" style="font-size:13px;line-height:1.5">Arraigo reconoce cada lugar por GPS en un radio de ${RADIUS}\u00A0m. «Fijar aquí» guarda tu ubicación actual para ese lugar; «Quitar ubicación» hace que deje de reconocerse solo.</div>
  <div class="muted">${gpsLine}</div>
  <div class="col">${places.length ? places.map(row).join('') : '<div class="muted">Aún no tienes lugares. Créalos en el paso 2 de «Configurar sesión».</div>'}</div>
</section>`;
}
function renamePlace(from, to) {
  savePlaces(places.map((p) => (p.name === from ? { ...p, name: to } : p)));
  const h = hist(); let changed = 0;
  h.forEach((x) => { if (x.sel.place === from) { x.sel.place = to; x.sel.placeName = to; changed++; } });
  if (changed) write(K.hist, h);
  if (cfg.place === from) saveCfg({ place: to });
  const a = read(K.active, null); if (a && a.sel.place === from) write(K.active, { ...a, sel: { ...a.sel, place: to, placeName: to } });
  const r = read(K.result, null); if (r && r.run && r.run.sel.place === from) write(K.result, { ...r, run: { ...r.run, sel: { ...r.run.sel, place: to, placeName: to } } });
  return changed;
}

/* ───────── Copia de seguridad ─────────
   Un archivo JSON con todo lo de Arraigo en este teléfono, salvo la URL del receptor (lleva tu clave) y la sesión en curso. */
const BACKUP_SKIP = new Set([K.sync, K.syncSigs, K.active]);
function backupData() {
  const data = {};
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith('arraigo.') && !BACKUP_SKIP.has(k)) data[k] = localStorage.getItem(k); }
  return { app: 'arraigo', v: 1, at: Date.now(), data };
}
async function exportBackup() {
  const json = JSON.stringify(backupData()), name = 'arraigo-copia-' + new Date().toISOString().slice(0, 10) + '.json';
  const blob = new Blob([json], { type: 'application/json' });
  try {
    const file = new File([blob], name, { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: 'Copia de Arraigo' }); return; }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
function importBackupText(text) {
  let obj;
  try { obj = JSON.parse(text); } catch (e) { obj = null; }
  if (!obj || obj.app !== 'arraigo' || !obj.data || typeof obj.data !== 'object') { ui.notice = 'Ese archivo no es una copia de Arraigo.'; go('c1'); return; }
  let n = 0; try { n = JSON.parse(obj.data[K.hist] || '[]').length; } catch (e) {}
  const m = hist().length, when = obj.at ? new Date(obj.at).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' }) : 'sin fecha';
  ui.restore = obj;
  ui.notice = `La copia del ${esc(when)} tiene <b>${n.toLocaleString('es-CO')}</b> ${n === 1 ? 'sesión' : 'sesiones'}. Si la restauras, reemplaza el historial de este teléfono (${m.toLocaleString('es-CO')} ${m === 1 ? 'sesión' : 'sesiones'}) y tus ajustes. La conexión con tu hoja de Google se mantiene.<div class="grid2" style="margin-top:10px"><button class="btn ghost" data-act="hideNotice">Cancelar</button><button class="btn" data-act="restoreBackup">Restaurar</button></div>`;
  go('c1');
}
function restoreBackup(obj) {
  const keep = new Set([K.sync]), drop = [];
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith('arraigo.') && !keep.has(k)) drop.push(k); }
  try {
    drop.forEach((k) => localStorage.removeItem(k));
    Object.entries(obj.data).forEach(([k, v]) => { if (k.startsWith('arraigo.') && !BACKUP_SKIP.has(k) && typeof v === 'string') localStorage.setItem(k, v); });
  } catch (e) { storageFail = (e && e.name) || 'error'; render(); return; }
  location.reload();
}

/* ───────── Sincronizar con Google Drive ─────────
   Cada sesión se envía a una hoja de Google del propio usuario (receptor en Apps Script).
   La URL del receptor se guarda solo en este dispositivo; el repositorio no la contiene. */
var syncTimer = null, syncing = false;
const syncCfg = () => { const s = read(K.sync, null); return s && s.url ? s : null; };
const syncId = (h) => (h.src === 'forest' ? 'f' : 'a') + Math.round(startOf(h));
function syncRow(h) {
  return {
    id: syncId(h), start: Math.round(startOf(h)), end: h.at,
    tag: h.sel.tag || '', plan: h.sel.dur || '', real: Math.round((h.elapsed || 0) / 60000), ok: !!h.ok,
    src: h.src || 'arraigo', sp: h.sel.sp || '', place: h.sel.placeName || h.sel.place || '', band: h.sel.hour || '',
    from: h.from || '', reason: h.reason || '', feel: h.feel || '', paused: !!h.paused,
    deep: h.src === 'forest' ? '' : h.deep !== false ? 'sí' : 'no', note: h.note || ''
  };
}
const sig = (o) => { const t = JSON.stringify(o); let x = 5381; for (let i = 0; i < t.length; i++) x = ((x << 5) + x + t.charCodeAt(i)) | 0; return (x >>> 0).toString(36); };
function pendingRows() { const sigs = read(K.syncSigs, {}); return hist().map(syncRow).filter((r) => sigs[r.id] !== sig(r)); }
function scheduleSync(delay = 2500) { if (!syncCfg()) return; clearTimeout(syncTimer); syncTimer = setTimeout(() => syncNow(false), delay); }
async function postSync(url, body) {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), redirect: 'follow' });
  let j; try { j = await res.json(); } catch (e) { throw new Error('El receptor no respondió como se esperaba (¿la URL es la de la implementación web?).'); }
  if (!j.ok) throw new Error(j.error === 'token' ? 'La clave de la URL no coincide con la del receptor.' : j.error || 'Respuesta inválida del receptor.');
  return j;
}
async function syncNow(manual) {
  const s = syncCfg();
  if (!s || syncing) return;
  if (!navigator.onLine) { if (manual) { write(K.sync, { ...s, lastError: 'Sin conexión: se enviará cuando vuelva el internet.', lastTry: Date.now() }); render(); } return; }
  syncing = true; if (ui.screen === 'sync') render();
  try {
    const rows = pendingRows(); let added = 0, updated = 0;
    for (let i = 0; i < rows.length; i += 400) {
      const chunk = rows.slice(i, i + 400);
      const j = await postSync(s.url, { app: 'arraigo', v: 1, rows: chunk });
      added += j.added || 0; updated += j.updated || 0;
      const sigs = read(K.syncSigs, {}); chunk.forEach((r) => { sigs[r.id] = sig(r); }); write(K.syncSigs, sigs);
    }
    write(K.sync, { ...syncCfg(), lastAt: Date.now(), lastError: null, lastAdded: added, lastUpdated: updated });
  } catch (e) {
    const c = syncCfg(); if (c) write(K.sync, { ...c, lastError: e.message || String(e), lastTry: Date.now() });
  } finally {
    syncing = false;
    if (ui.screen === 'sync' || ui.menu) render();
  }
}
const fmtWhen = (t) => new Date(t).toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
function screenSync() {
  const s = syncCfg(), pend = s ? pendingRows().length : 0;
  const status = !s ? '' : syncing ? 'Enviando sesiones…'
    : s.lastError ? `<span style="color:var(--ko)">${esc(s.lastError)}</span>`
    : s.lastAt ? `Última sincronización: ${fmtWhen(s.lastAt)}${s.lastAdded || s.lastUpdated ? ` · ${(s.lastAdded || 0).toLocaleString('es-CO')} nuevas, ${(s.lastUpdated || 0).toLocaleString('es-CO')} actualizadas` : ''}.` : 'Aún no se ha enviado nada.';
  return `<section class="screen">
  <div class="row" style="gap:10px"><button class="iconbtn" data-act="go" data-arg="c1" aria-label="Volver a configurar sesión">${I.back}</button><h1 class="h2">Sincronizar con Google Drive</h1></div>
  <div class="muted" style="font-size:13px;line-height:1.5">Arraigo envía cada sesión (las tuyas y las importadas de Forest) a tu hoja «Arraigo — historial de sesiones» en Google Drive. Así queda un respaldo y Claude puede leerla en tus revisiones mensuales. Sin internet, las sesiones esperan y se envían al volver la conexión. Si cambias una etiqueta, el chequeo o el motivo, la fila se actualiza.</div>
  ${s ? `<div class="card" style="gap:10px">
      <div class="row" style="gap:8px"><span class="dot" style="background:${s.lastError ? 'var(--ko)' : '#7DDB8B'}"></span><strong style="font-size:15px">${s.lastError ? 'Conectada, con error' : 'Conectada'}</strong></div>
      <div class="muted" style="font-size:13px;line-height:1.45">${status}</div>
      <div class="muted" style="font-size:13px">${pend ? `${pend.toLocaleString('es-CO')} ${pend === 1 ? 'sesión pendiente' : 'sesiones pendientes'} de enviar.` : 'Todo tu historial está en la hoja.'}</div>
      <div class="grid2"><button class="btn" data-act="syncNow" ${syncing ? 'disabled' : ''}>${syncing ? 'Enviando…' : 'Sincronizar ahora'}</button>${ui.confirmUnsync ? `<button class="btn" style="background:var(--ko);color:#2A1F1A" data-act="unsync">Confirmar</button>` : `<button class="btn ghost" data-act="askUnsync">Desconectar</button>`}</div>
      ${ui.confirmUnsync ? '<div class="muted" style="font-size:12px">Al desconectar, Arraigo deja de enviar sesiones. La hoja y tu historial en el teléfono no se borran.</div>' : ''}
    </div>`
  : `<div class="card" style="gap:10px">
      <label class="label" for="syncUrl">URL del receptor</label>
      <form class="col" style="gap:10px" data-form="connectSync" onsubmit="return false"><input class="input" id="syncUrl" value="${esc(ui.syncDraft || '')}" placeholder="https://script.google.com/macros/s/…/exec?k=…" autocomplete="off" autocapitalize="off" spellcheck="false" inputmode="url" enterkeyhint="go">
      <button type="submit" class="btn" data-act="connectSync" ${ui.syncBusy ? 'disabled' : ''}>${ui.syncBusy ? 'Comprobando…' : 'Conectar'}</button></form>
      ${ui.syncError ? `<div class="muted" style="color:var(--ko);font-size:13px">${esc(ui.syncError)}</div>` : ''}
      <div class="muted" style="font-size:12px">Pega la URL completa que te dio el receptor de Apps Script, incluida la parte <b>?k=</b>. Se guarda solo en este teléfono.</div>
    </div>`}
</section>`;
}

/* ───────── Sonidos de sesión (motor en sonido.js) ───────── */
const hasSound = () => typeof Sonido !== 'undefined';
// Decide qué debe sonar ahora: la sesión activa (salvo en pausa o silenciada) o la muestra de la pantalla de sonido.
function syncSound() {
  if (!hasSound()) return;
  const a = read(K.active, null), on = Sonido.settings().on;
  if (a) Sonido.setPlaying(on && !a.sndOff && !isPaused(a, Date.now()), a.sndSeed);
  else if (ui.screen === 'sound' && ui.sndPreview && on) Sonido.setPlaying(true);
  else Sonido.end();
}
function soundCard() {
  if (!hasSound()) return '';
  const st = Sonido.settings(), what = st.on ? Sonido.describe() : 'Apagado';
  return `<button class="card rowcard" data-act="openSound" aria-label="Sonido de la sesión: ${esc(what)}. Ajustar">
    <span style="display:flex;color:${st.on ? 'var(--ok)' : 'var(--mut)'}">${svgS(SND_ICON.wave, 18)}</span>
    <span class="col grow" style="gap:2px;min-width:0"><span style="font-size:13px;font-weight:600">Sonido de la sesión</span><span class="muted ell">${esc(what)}</span></span>
    <span style="display:flex;color:var(--mut)">${svgS(SND_ICON.next, 18)}</span>
  </button>`;
}
function soundBar(a, paused) {
  if (!hasSound()) return '';
  const st = Sonido.settings();
  if (!st.on) return `<div class="row sndbar"><span style="display:flex;color:var(--mut)">${svgS(SND_ICON.wave, 20)}</span><span class="muted grow" style="font-size:13px">Sonido apagado</span><button class="btn link" style="color:var(--ok)" data-act="openSound">Activar</button></div>`;
  const blocked = !paused && !a.sndOff && Sonido.status() === 'blocked';
  const on = !paused && !a.sndOff && !blocked;
  const line = paused ? 'En pausa con la sesión' : a.sndOff ? 'Sonido en pausa · la sesión sigue' : blocked ? 'Toca ' + svgS(SND_ICON.play, 12) + '<span class="sr">reproducir</span> para activar el sonido' : 'Sonando con tu sesión';
  return `<div class="row sndbar" role="group" aria-label="Sonido de la sesión">
    <span style="display:flex;color:${on ? 'var(--ok)' : 'var(--mut)'}">${svgS(SND_ICON.wave, 20)}</span>
    <span class="col grow" style="gap:2px;min-width:0"><span class="muted"${blocked ? ' style="color:var(--amber)"' : ''}>${line}</span><span class="ell" style="font-size:14px;font-weight:500">${esc(Sonido.describe())}</span></span>
    <button class="btn link" style="padding:0 8px;color:var(--ok)" data-act="openSound">Ajustar</button>
    <button class="iconbtn" data-act="sndMute" aria-label="${on ? 'Pausar sonido' : 'Reanudar sonido'}" ${paused ? 'disabled' : ''}>${svgS(on ? SND_ICON.pause : SND_ICON.play, 18)}</button>
  </div>`;
}
function screenSound() {
  if (!hasSound()) return screenC1();
  const st = Sonido.settings(), a = read(K.active, null), full = st.elems.length >= Sonido.MAX, off = !st.on;
  const tag = a ? a.sel.tag : context().tag;
  const tones = [null, ...Sonido.TONES].map((f) => `<button class="chip tone ${st.tone === f ? 'on' : ''}" data-act="sndTone" data-arg="${f || 0}" role="radio" aria-checked="${st.tone === f}">${f ? f + ' Hz' : 'Ninguno'}</button>`).join('');
  const tiles = Sonido.ELEMS.map((e) => {
    const on = st.elems.includes(e.id), dis = !on && full;
    return `<button class="snd ${on ? 'on' : ''}" data-act="sndElem" data-arg="${e.id}" aria-pressed="${on}" ${dis ? 'disabled' : ''}>${svgS(SND_ICON[e.id])}<span>${esc(e.name)}</span></button>`;
  }).join('');
  return `<section class="screen" style="gap:16px">
  <div class="row" style="gap:12px"><button class="iconbtn" data-act="sndBack" aria-label="${a ? 'Volver a la sesión' : 'Volver al paso 2'}">${I.back}</button><div class="col" style="gap:2px;min-width:0"><h1 class="h2">Sonido de la sesión</h1><span class="muted ell" style="font-size:13px">${a ? 'Sesión en curso · ' : 'Etiqueta: '}${esc(tag || 'Sin etiqueta')}</span></div></div>
  <div class="card" style="flex-direction:row;align-items:center;gap:12px">
    <div class="col grow" style="gap:4px"><span id="lblSnd" style="font-size:15px;font-weight:600">Sonar durante la sesión</span><span class="muted" style="font-size:13px">Los sonidos acompañan tu sesión de Arraigo y se apagan al terminar.</span></div>
    <button class="switch ${st.on ? 'on' : ''}" data-act="sndToggle" role="switch" aria-checked="${st.on}" aria-labelledby="lblSnd"><span></span></button>
  </div>
  <div class="col" style="gap:18px;transition:opacity .2s${off ? ';opacity:.4' : ''}"${off ? ' inert aria-disabled="true"' : ''}>
    <div class="col" style="gap:8px">
      <div class="row" style="justify-content:space-between"><span class="label">Tono de fondo</span><span class="muted">Opción estética · uno a la vez</span></div>
      <div class="grid4" role="radiogroup" aria-label="Tono de fondo">${tones}</div>
    </div>
    <div class="col" style="gap:8px">
      <div class="row" style="justify-content:space-between"><span class="label">Naturaleza</span><span class="muted">${st.elems.length} de ${Sonido.MAX}</span></div>
      <div class="grid3">${tiles}</div>
      ${full ? `<div class="muted" style="color:var(--amber)">Máximo ${Sonido.MAX} a la vez: quita uno para elegir otro.</div>` : ''}
    </div>
    <div class="col">
      <label class="row" for="sndVol" style="justify-content:space-between"><span class="label">Volumen de la mezcla</span><span id="sndVolLbl" style="font-size:13px;color:var(--tx2)">${pc(st.vol)}</span></label>
      <input type="range" id="sndVol" min="0" max="100" step="5" value="${st.vol}">
    </div>
  </div>
  <div class="col cta" style="gap:10px">
    ${a ? `<div class="muted" style="text-align:center">Los cambios suenan al instante en tu sesión.</div><button class="btn big" data-act="sndBack">Listo</button>`
      : `<div class="grid2"><button class="btn ghost big" data-act="sndPreview" aria-pressed="${ui.sndPreview}" ${off ? 'disabled' : ''}>${svgS(ui.sndPreview ? SND_ICON.pause : SND_ICON.play, 16)}<span style="margin-left:8px">${ui.sndPreview ? 'Detener' : 'Escuchar'}</span></button><button class="btn big" data-act="sndBack">Listo</button></div>`}
  </div>
</section>`;
}

const SCREENS = { c1: screenC1, c2: screenC2, plant: screenPlant, win: screenWin, lose: screenLose, forest: screenForest, tags: screenTags, sync: screenSync, sound: screenSound, law: screenLaw, journal: screenJournal, places: screenPlaces };
const app = document.getElementById('app');
function render() {
  const keepScroll = ui._lastScreen === ui.screen ? window.scrollY : 0;
  app.innerHTML = (storageFail ? `<div class="storefail" role="alert"><div class="grow">No pude guardar en este teléfono: el almacenamiento puede estar lleno. Exporta una copia de seguridad desde el menú para no perder tus sesiones.</div><button class="iconbtn" data-act="hideStorage" aria-label="Cerrar aviso">×</button></div>` : '') + SCREENS[ui.screen]();
  if (ui._lastScreen !== ui.screen) window.scrollTo(0, 0); else window.scrollTo(0, keepScroll);
  ui._lastScreen = ui.screen;
  const d = document.getElementById('draft');
  if (d && (ui.creatingTag || ui.creatingPlace || ui.creatingFeel || ui.editTag || ui.editPlace) && document.activeElement !== d) { d.focus(); d.setSelectionRange(d.value.length, d.value.length); }
  const dc = document.getElementById('decl');
  if (dc && ui.editingDecl && document.activeElement !== dc) { dc.focus(); dc.setSelectionRange(dc.value.length, dc.value.length); }
  if (ui.scrollTo) { const t = document.getElementById(ui.scrollTo); ui.scrollTo = null; if (t) t.scrollIntoView({ block: 'start' }); }
  syncSound();
}
function go(screen) {
  if ((ui.screen === 'tags' || ui.screen === 'places') && screen !== ui.screen) ui.notice = '';
  if (screen === 'law' && ui.screen !== 'law') ui.lawSide = 'vp';
  Object.assign(ui, { screen, menu: false, confirmUnsync: false, syncError: '', creatingTag: false, creatingPlace: false, creatingFeel: false, editingDecl: false, declDraft: '', showAll: false, confirmQuit: false, confirmClear: false, draft: '', editTag: null, confirmMerge: false, tagError: '', editPlace: null, placeError: '', confirmDelPlace: false, sndPreview: false });
  if (screen === 'c1' || screen === 'c2' || screen === 'places') locate(false);
  render();
}

/* ───────── Sesión en curso ───────── */
let wakeLock = null, ticker = null, wakeFail = false;
// Si iOS no deja mantener la pantalla encendida (antes de iOS 18.4 en apps de inicio), la sesión lo avisa.
async function holdScreen() {
  if (!('wakeLock' in navigator)) wakeFail = true;
  else try { if (!wakeLock && document.visibilityState === 'visible') { wakeLock = await navigator.wakeLock.request('screen'); wakeFail = false; wakeLock.addEventListener('release', () => { wakeLock = null; }); } } catch (e) { wakeLock = null; wakeFail = true; }
  if (ui.screen === 'plant') patchPlant();
}
function releaseScreen() { try { wakeLock && wakeLock.release(); } catch (e) {} wakeLock = null; }

function plant() {
  const c = context(), now = Date.now();
  const sel = { tag: c.tag, dur: cfg.dur, place: c.ap.place, hour: band(c.now), sp: cfg.sp, placeName: c.placeName };
  write(K.active, { from: c.from, sel, pct: c.pct, startAt: now, seen: now, hiddenAt: null, startTime: hhmm(c.now), deep: cfg.deep !== false, sndSeed: hasSound() ? Sonido.newSeed() : null });
  go('plant');
  startTicker();
  holdScreen();
}
// endAt = cuándo terminó de verdad (no cuándo volviste a la app).
function finish(ok, elapsedMs, endAt) {
  const a = read(K.active, null);
  if (!a) return;
  const at = Math.round(endAt || Date.now()), h = hist(), entry = { at, start: a.startAt, from: a.from, sel: a.sel, ok, elapsed: Math.round(elapsedMs), deep: a.deep !== false };
  if (a.pauseUsed || a.pauseAt) entry.paused = true;
  // Qué sonó en la sesión, con su semilla: permite repetirla y estudiar qué sonidos acompañan tus éxitos.
  if (hasSound() && a.sndSeed != null) { const st = Sonido.settings(); if (st.on && !a.sndOff) entry.snd = { tone: st.tone, elems: st.elems, seed: a.sndSeed }; }
  h.push(entry);
  write(K.hist, h);
  write(K.last, { state: ok ? 'E' : 'F', at });
  write(K.result, { idx: h.length - 1, run: a, ok, elapsed: elapsedMs, startTime: a.startTime, reason: null });
  write(K.active, null);
  stopTicker(); releaseScreen();
  saveCfg({ placeAuto: true });
  go(ok ? 'win' : 'lose');
}
function evaluate() {
  let a = read(K.active, null);
  if (!a) return false;
  const now = Date.now();
  // Durante la pausa se puede estar fuera de la app: no se seca ni avanza.
  if (isPaused(a, now)) { write(K.active, { ...a, hiddenAt: null, seen: now }); return false; }
  // La pausa terminó (sola o mientras estabas fuera): se cierra y la ausencia se cuenta desde su final.
  if (a.pauseAt) a = endPause(a, now);
  const dur = a.sel.dur * 60000, end = a.startAt + dur + (a.pausedMs || 0);
  let away = a.hiddenAt || (now - a.seen > 15000 ? a.seen : null);
  if (away != null && a.pauseEnd) away = Math.max(away, a.pauseEnd);
  if (a.deep === false) away = null;
  if (away != null) {
    if (away >= end) { write(K.active, a); finish(true, dur, end); return true; }
    if (now - away > AWAY * 1000) {
      const runAway = away - a.startAt - (a.pausedMs || 0);
      if (runAway < GRACE * 1000) { write(K.active, null); stopTicker(); releaseScreen(); go('c1'); return true; }
      write(K.active, a); finish(false, runAway, away); return true;
    }
  }
  if (now >= end) { write(K.active, a); finish(true, dur, end); return true; }
  write(K.active, { ...a, hiddenAt: null, seen: now });
  return false;
}
function startTicker() {
  stopTicker();
  ticker = setInterval(() => {
    if (document.visibilityState !== 'visible') return;
    if (evaluate()) return;
    if (ui.screen === 'plant') patchPlant(); else syncSound();
  }, 1000);
}
function stopTicker() { if (ticker) clearInterval(ticker); ticker = null; }
document.addEventListener('visibilitychange', () => {
  const a = read(K.active, null);
  if (document.visibilityState === 'hidden') {
    if (a && !a.hiddenAt) write(K.active, { ...a, hiddenAt: Date.now() });
  } else {
    if (a) { if (!evaluate()) { holdScreen(); render(); } }
    else if (ui.screen === 'c1' || ui.screen === 'c2') { locate(false); render(); }
    scheduleSync(1500);
  }
});
window.addEventListener('pagehide', () => { const a = read(K.active, null); if (a && !a.hiddenAt) write(K.active, { ...a, hiddenAt: Date.now() }); });

/* ───────── Importar historial de Forest ───────── */
function parseCsv(text) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
    else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c !== ''));
}
const parseTime = (s) => { const t = Date.parse(String(s).trim().replace(/([+-]\d{2})(\d{2})$/, '$1:$2')); return isNaN(t) ? null : t; };
function forestEntries(text) {
  const rows = parseCsv(text.replace(/^\uFEFF/, ''));
  if (!rows.length) throw new Error('El archivo está vacío.');
  const head = rows[0].map((h) => h.trim().toLowerCase());
  const col = (n) => head.indexOf(n);
  const iS = col('start time'), iE = col('end time'), iT = col('tag'), iTree = col('tree type'), iOk = col('is success'), iN = col('note');
  if (iS < 0 || iE < 0 || iT < 0 || iOk < 0) throw new Error('No parece una exportación de Forest: faltan columnas (Start Time, End Time, Tag, Is Success).');
  const raw = rows.slice(1).map((r) => ({ start: parseTime(r[iS]), end: parseTime(r[iE]), tag: (r[iT] || '').trim() || null, tree: iTree >= 0 ? r[iTree] : '', ok: String(r[iOk]).trim().toLowerCase() === 'true', note: iN >= 0 ? r[iN] : '' }))
    .filter((x) => x.start && x.end && x.end >= x.start).sort((a, b) => a.start - b.start);
  const typical = {};
  raw.forEach((x) => { if (x.ok) { const d = Math.round((x.end - x.start) / 60000); (typical[x.tag] = typical[x.tag] || {})[d] = ((typical[x.tag] || {})[d] || 0) + 1; } });
  const planned = (x) => {
    const el = (x.end - x.start) / 60000;
    if (x.ok) return { dur: Math.max(1, Math.round(el)), est: false };
    const opts = Object.entries(typical[x.tag] || {}).map(([d, n]) => [Number(d), n]).filter(([d]) => d >= el).sort((a, b) => b[1] - a[1] || a[0] - b[0]);
    return { dur: opts.length ? opts[0][0] : Math.min(120, Math.max(10, Math.ceil(el / 5) * 5)), est: true };
  };
  return raw.map((x) => { const p = planned(x); return { at: x.end, start: x.start, from: null, sel: { tag: x.tag, dur: p.dur, place: null, placeName: 'Sin ubicación', hour: band(new Date(x.start)), sp: x.tree }, ok: x.ok, elapsed: x.end - x.start, src: 'forest', durEst: p.est, note: x.note || undefined }; });
}
function recomputeFrom(list) {
  let prev = null;
  list.forEach((h) => {
    const start = startOf(h);
    if (h.src === 'forest') h.from = !prev ? 'R' : start - prev.at > 24 * 3600 * 1000 ? 'R' : prev.ok ? 'E' : 'F';
    prev = h;
  });
  return list;
}
function fixTag() {
  const tags = allTags();
  if (cfg.tag && tags.includes(cfg.tag)) return;
  const freq = {}; hist().forEach((h) => { if (h.sel.tag) freq[h.sel.tag] = (freq[h.sel.tag] || 0) + 1; });
  const top = Object.keys(freq).sort((a, b) => freq[b] - freq[a])[0] || tags[0] || null;
  saveCfg({ tag: top });
}
function pickFile(accept = '.csv,text/csv,text/plain', onText = importForestText) {
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = accept;
  inp.addEventListener('change', () => { const f = inp.files && inp.files[0]; if (f) f.text().then(onText).catch((e) => { ui.notice = 'No pude leer el archivo: ' + esc(e.message); render(); }); });
  inp.click();
}
function importForestText(text) {
  try {
    const incoming = forestEntries(text);
    const current = hist(), keys = new Set(current.filter((h) => h.src === 'forest').map((h) => h.start));
    const fresh = incoming.filter((h) => !keys.has(h.start));
    const merged = recomputeFrom([...current, ...fresh].sort((a, b) => startOf(a) - startOf(b)));
    write(K.hist, merged);
    const lastE = merged[merged.length - 1];
    const prevLast = read(K.last, null);
    if (lastE && (!prevLast || lastE.at > prevLast.at)) write(K.last, { state: lastE.ok ? 'E' : 'F', at: lastE.at });
    if (fresh.length) saveSettings({ seed: false });
    fixTag();
    const ok = fresh.filter((h) => h.ok).length, est = fresh.filter((h) => h.durEst).length;
    const first = fresh.length ? new Date(fresh[0].start).toLocaleDateString('es-CO', { month: 'short', year: 'numeric' }) : '';
    ui.notice = fresh.length
      ? `Importé <b>${fresh.length.toLocaleString('es-CO')}</b> sesiones de Forest desde ${first}: ${ok.toLocaleString('es-CO')} completadas y ${(fresh.length - ok).toLocaleString('es-CO')} abandonadas. Desactivé los datos de ejemplo. Forest no guarda ubicación ni la duración planeada de los abandonos (la estimé en ${est.toLocaleString('es-CO')} ${est === 1 ? 'sesión' : 'sesiones'}).`
      : 'Ese historial ya estaba importado: no agregué sesiones repetidas.';
  } catch (e) { ui.notice = 'No pude importar el archivo: ' + esc(e.message); }
  go('c1');
}

/* ───────── Acciones ───────── */
function attachCoords(name) {
  if (!gpsPrecise()) return;
  const list = places.map((p) => (p.name === name && p.lat == null ? { ...p, lat: gps.lat, lng: gps.lng } : p));
  savePlaces(list);
}
const A = {
  menu: () => { ui.menu = !ui.menu; ui.confirmClear = false; render(); },
  go: (s) => go(s),
  hideInstall: () => { saveSettings({ installHidden: true }); render(); },
  toggleSeed: () => { saveSettings({ seed: !settings.seed }); fixTag(); render(); },
  importForest: () => { ui.menu = false; render(); pickFile(); },
  hideNotice: () => { ui.notice = ''; ui.restore = null; render(); },
  hideStorage: () => { storageFail = null; render(); },
  exportBackup: () => { ui.menu = false; render(); exportBackup(); },
  importBackup: () => { ui.menu = false; render(); pickFile('.json,application/json', importBackupText); },
  restoreBackup: () => { if (ui.restore) restoreBackup(ui.restore); },
  editPlace: (p) => { Object.assign(ui, { editPlace: p, draft: p, placeError: '', confirmDelPlace: false }); locate(false); render(); },
  cancelPlace: () => { Object.assign(ui, { editPlace: null, draft: '', placeError: '', confirmDelPlace: false }); render(); },
  renamePlace: () => {
    const from = ui.editPlace, to = (ui.draft || '').trim();
    if (!from) return;
    if (!to) { ui.placeError = 'Escribe un nombre.'; render(); return; }
    if (to !== from && placeNames().includes(to)) { ui.placeError = 'Ya tienes un lugar con ese nombre.'; render(); return; }
    if (to !== from) { const n = renamePlace(from, to); ui.notice = `Renombré «${esc(from)}» como «${esc(to)}»${n ? ' en ' + n.toLocaleString('es-CO') + ' ' + (n === 1 ? 'sesión' : 'sesiones') : ''}.`; }
    A.cancelPlace();
  },
  pinPlace: () => {
    if (!ui.editPlace || !gpsPrecise()) return;
    savePlaces(places.map((p) => (p.name === ui.editPlace ? { ...p, lat: gps.lat, lng: gps.lng } : p)));
    ui.notice = `«${esc(ui.editPlace)}» queda fijado donde estás ahora.`; render();
  },
  unpinPlace: () => {
    if (!ui.editPlace) return;
    savePlaces(places.map((p) => { if (p.name !== ui.editPlace) return p; const { lat, lng, ...rest } = p; return rest; }));
    ui.notice = `«${esc(ui.editPlace)}» ya no tiene ubicación: elígelo a mano o fíjalo de nuevo.`; render();
  },
  askDelPlace: () => { ui.confirmDelPlace = true; render(); },
  keepPlace: () => { ui.confirmDelPlace = false; render(); },
  delPlace: () => {
    const name = ui.editPlace; if (!name) return;
    savePlaces(places.filter((p) => p.name !== name));
    if (cfg.place === name) saveCfg({ place: placeNames()[0] || null });
    ui.notice = `Borré «${esc(name)}» de tus lugares.`;
    A.cancelPlace();
  },
  editTag: (t) => { Object.assign(ui, { editTag: t, draft: t, verbDraft: (cfg.verbs || {})[t] || '', confirmMerge: false, tagError: '' }); render(); },
  cancelRename: () => { Object.assign(ui, { editTag: null, draft: '', verbDraft: '', confirmMerge: false, tagError: '' }); render(); },
  renameTag: (mode) => {
    const from = ui.editTag, to = (ui.draft || '').trim();
    if (!from) return;
    if (!to) { ui.tagError = 'Escribe un nombre.'; render(); return; }
    const n = tagCounts();
    if (to !== from && to in n && mode !== 'merge') { ui.confirmMerge = true; ui.tagError = ''; render(); return; }
    const changed = to !== from ? renameTag(from, to) : 0;
    // «Se lee como»: vacío o igual a la regla = la regla; otro texto = tu frase.
    const said = (ui.verbDraft || '').trim().replace(/^alguien que\s+/i, '').replace(/[.\s]+$/, ''), verbs = { ...(cfg.verbs || {}) };
    if (said && said !== AR.verbAuto(to)) verbs[to] = said; else delete verbs[to];
    saveCfg({ verbs }); AR.setVerbs(verbs);
    ui.notice = to === from ? `«${esc(to)}» se lee ahora: alguien que ${esc(AR.verbOf(to) || to)}.` : (to in n ? `Fusioné «${esc(from)}» con «${esc(to)}»` : `Renombré «${esc(from)}» como «${esc(to)}»`) + ` en ${changed.toLocaleString('es-CO')} ${changed === 1 ? 'sesión' : 'sesiones'}.`;
    Object.assign(ui, { editTag: null, draft: '', verbDraft: '', confirmMerge: false, tagError: '' });
    render();
  },
  askClear: () => { ui.confirmClear = true; render(); },
  clearHist: () => { write(K.hist, []); write(K.last, null); write(K.result, null); ui.menu = false; ui.confirmClear = false; render(); },
  relocate: () => { ui.menu = false; saveCfg({ placeAuto: true }); locate(true); render(); },
  pickTag: (t) => { saveCfg({ tag: t }); render(); },
  startCreateTag: () => { ui.creatingTag = true; ui.draft = ''; render(); },
  startCreatePlace: () => { ui.creatingPlace = true; ui.draft = ''; render(); },
  cancelCreate: () => { ui.creatingTag = false; ui.creatingPlace = false; ui.creatingFeel = false; ui.draft = ''; render(); },
  toggleAll: () => { ui.showAll = !ui.showAll; render(); },
  saveTag: () => {
    const name = (ui.draft || '').trim();
    if (!name) return;
    const custom = allTags().includes(name) ? cfg.customTags : [...cfg.customTags, name];
    saveCfg({ customTags: custom, tag: name });
    ui.creatingTag = false; ui.draft = ''; render();
  },
  savePlace: () => {
    const name = (ui.draft || '').trim();
    if (!name) return;
    const exists = placeNames().includes(name);
    const coords = gpsPrecise() && !gpsMatch() ? { lat: gps.lat, lng: gps.lng } : {};
    savePlaces(exists ? places.map((p) => (p.name === name && p.lat == null ? { ...p, ...coords } : p)) : [...places, { name, ...coords }]);
    saveCfg({ placeAuto: false, place: name });
    ui.creatingPlace = false; ui.draft = ''; render();
  },
  // Solo en «Lugar nuevo detectado» (GPS preciso y ningún lugar cerca) elegir un lugar guardado le asigna esta ubicación.
  pickPlace: (p) => {
    if (cfg.placeAuto && gpsPrecise() && !gpsMatch()) attachCoords(p);
    saveCfg({ place: p, placeAuto: false });
    const m = gpsMatch(); if (m && m.name === p) saveCfg({ placeAuto: true });
    render();
  },
  useGps: () => { saveCfg({ placeAuto: true }); locate(true); render(); },
  pickSp: (s) => { saveCfg({ sp: s }); render(); },
  applyFix: () => { const c = context(); applyAdvice(advice(c.sel, c.from, c.h)); render(); },
  plant: () => plant(),
  cancelGrace: () => { write(K.active, null); stopTicker(); releaseScreen(); go('c1'); },
  toggleDeep: () => {
    const a = read(K.active, null);
    if (!a || Date.now() - a.startAt >= GRACE * 1000) return;
    const deep = a.deep === false;
    write(K.active, { ...a, deep, hiddenAt: null, seen: Date.now() });
    saveCfg({ deep });
    render();
  },
  togglePause: () => {
    const a = read(K.active, null), now = Date.now();
    if (!a || runMs(a, now) < GRACE * 1000) return;
    if (isPaused(a, now)) write(K.active, { ...endPause(a, now), hiddenAt: null, seen: now });
    else if (!a.pauseUsed && !a.pauseAt) write(K.active, { ...a, pauseAt: now, hiddenAt: null, seen: now });
    else return;
    if (!evaluate()) render();
  },
  askQuit: () => { ui.confirmQuit = true; render(); },
  keepGoing: () => { ui.confirmQuit = false; render(); },
  confirmQuit: () => { const a = read(K.active, null); if (a) { const now = Date.now(); write(K.active, endPause(a, now)); finish(false, runMs(a, now), now); } },
  pickReason: (x) => {
    const r = read(K.result, null); if (!r) return;
    write(K.result, { ...r, reason: x });
    const h = hist(); if (h[r.idx]) { h[r.idx].reason = x; write(K.hist, h); }
    render();
  },
  retry: () => {
    const d = resultData();
    if (d) {
      applyAdvice(advice(d.sel, 'F', hist().slice(0, d.r.idx + 1)));
    }
    go(d ? 'law' : 'c1');
  },
  newSession: () => go('c1'),
  syncNow: () => syncNow(true),
  askUnsync: () => { ui.confirmUnsync = true; render(); },
  unsync: () => { write(K.sync, null); write(K.syncSigs, null); ui.confirmUnsync = false; render(); },
  connectSync: async () => {
    const url = (ui.syncDraft || '').trim();
    if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec\?(.*&)?k=\w+/.test(url)) { ui.syncError = 'Esa no parece la URL del receptor: debe empezar por https://script.google.com/macros/s/ y terminar en /exec?k=…'; render(); return; }
    ui.syncBusy = true; ui.syncError = ''; render();
    try {
      await postSync(url, { app: 'arraigo', v: 1, ping: true, rows: [] });
      write(K.syncSigs, {});
      write(K.sync, { url, since: Date.now() });
      ui.syncDraft = '';
      ui.syncBusy = false; render();
      syncNow(true);
    } catch (e) { ui.syncBusy = false; ui.syncError = 'No pude conectar: ' + (e.message || e); render(); }
  },
  seeVotes: () => { ui.per = 'Mes'; ui.scrollTo = 'votos'; go('forest'); },
  pickFeel: (f) => {
    const r = read(K.result, null); if (!r) return;
    const h = hist(); if (!h[r.idx]) return;
    if (h[r.idx].feel === f) delete h[r.idx].feel; else h[r.idx].feel = f;
    write(K.hist, h); render();
  },
  startCreateFeel: () => { ui.creatingFeel = true; ui.draft = ''; render(); },
  saveFeel: () => {
    const name = (ui.draft || '').trim().slice(0, 24);
    if (!name) return;
    const found = feelList().find((x) => x.toLocaleLowerCase('es') === name.toLocaleLowerCase('es'));
    if (!found) saveCfg({ customFeels: [...(cfg.customFeels || []), name] });
    ui.creatingFeel = false; ui.draft = '';
    const r = read(K.result, null), h = hist();
    if (r && h[r.idx]) { h[r.idx].feel = found || name; write(K.hist, h); }
    render();
  },
  editDecl: () => { ui.editingDecl = true; ui.declDraft = settings.declaration || ''; render(); },
  cancelDecl: () => { ui.editingDecl = false; ui.declDraft = ''; render(); },
  saveDecl: () => { saveSettings({ declaration: (ui.declDraft || '').trim().slice(0, 280) }); ui.editingDecl = false; ui.declDraft = ''; render(); },
  lawSide: (k) => {
    ui.lawSide = k === 'ng' ? 'ng' : 'vp';
    const d = resultData();
    if (d && d.r.law) { const st = lawStore(), id = sessionId(d); write(K.laws, { ...st, journal: st.journal.map((j) => (j.session === id && j.n === d.r.law ? { ...j, side: ui.lawSide } : j)) }); }
    render();
  },
  otherLaw: () => {
    const d = resultData();
    if (!d) return;
    const { info, n } = resultLaw(d);
    if (info.pool.length < 2) return;
    const next = info.pool[(info.pool.indexOf(n) + 1) % info.pool.length];
    markSeen(info.key, next);
    write(K.result, { ...d.r, law: next });
    render();
  },
  saveLaw: () => {
    const d = resultData();
    if (!d || !d.r.law) return;
    const st = lawStore(), id = sessionId(d), n = d.r.law;
    const has = st.journal.some((j) => j.session === id && j.n === n);
    const journal = has ? st.journal.filter((j) => !(j.session === id && j.n === n)) : [...st.journal, { at: Date.now(), session: id, n, tag: d.sel.tag || null, side: ui.lawSide === 'ng' ? 'ng' : 'vp' }];
    write(K.laws, { ...st, journal });
    render();
  },
  dropLaw: (at) => { const st = lawStore(); write(K.laws, { ...st, journal: st.journal.filter((j) => String(j.at) !== String(at)) }); render(); },
  per: (p) => { ui.per = p; render(); },
  tuneW: () => { const r = AR.tune([...hist()].sort((a, b) => startOf(a) - startOf(b))); ui.tuned = r || 'few'; render(); },
  dropTune: () => { ui.tuned = null; render(); },
  useTune: () => { if (ui.tuned && ui.tuned.w) { saveSettings({ weights: ui.tuned.w }); AR.setWeights(ui.tuned.w); btCache = null; ui.tuned = null; render(); } },
  resetW: () => { saveSettings({ weights: null }); AR.setWeights(null); btCache = null; ui.tuned = null; render(); },
  par: (p) => { ui.par = p; ui.val = null; render(); },
  val: (v) => { ui.val = v; render(); },
  openSound: () => go('sound'),
  sndBack: () => go(read(K.active, null) ? 'plant' : 'c2'),
  sndToggle: () => { Sonido.save({ on: !Sonido.settings().on }); if (!Sonido.settings().on) ui.sndPreview = false; render(); },
  sndTone: (f) => { Sonido.save({ tone: Number(f) || null }); render(); },
  sndElem: (id) => {
    const st = Sonido.settings(), on = st.elems.includes(id);
    if (!on && st.elems.length >= Sonido.MAX) return;
    Sonido.save({ elems: on ? st.elems.filter((x) => x !== id) : [...st.elems, id] });
    render();
  },
  sndPreview: () => { ui.sndPreview = !ui.sndPreview; render(); },
  sndMute: () => {
    const a = read(K.active, null);
    if (!a) return;
    if (!a.sndOff && Sonido.status() === 'blocked') { Sonido.resume(); return; }
    write(K.active, { ...a, sndOff: !a.sndOff });
    render();
  }
};
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el) { if (ui.menu && !e.target.closest('.menu')) { ui.menu = false; render(); } return; }
  e.preventDefault();
  const fn = A[el.dataset.act];
  if (fn) fn(el.dataset.arg, el);
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'draft') { ui.draft = e.target.value; if (ui.confirmMerge) { ui.confirmMerge = false; render(); } }
  if (e.target.id === 'decl') ui.declDraft = e.target.value;
  if (e.target.id === 'syncUrl') ui.syncDraft = e.target.value;
  if (e.target.id === 'verbDraft') ui.verbDraft = e.target.value;
  if (e.target.id === 'sndVol') { const v = Number(e.target.value), l = document.getElementById('sndVolLbl'); Sonido.setVolume(v); if (l) l.textContent = pc(v); }
  if (e.target.id === 'dur') {
    cfg.dur = Number(e.target.value);
    const m = document.getElementById('durMin'), r = document.getElementById('durRange');
    if (m) m.textContent = cfg.dur + ' min';
    if (r) r.textContent = AR.DUR.label[AR.bucket(cfg.dur)];
  }
});
document.addEventListener('change', (e) => {
  if (e.target.id === 'dur') { saveCfg({ dur: Number(e.target.value) }); render(); }
  if (e.target.id === 'sndVol') Sonido.save({ vol: Number(e.target.value) });
});
document.addEventListener('keydown', (e) => {
  if (e.target.id === 'draft' && e.key === 'Enter') { e.preventDefault(); if (ui.editTag) A.renameTag(); else if (ui.editPlace) A.renamePlace(); else (ui.creatingFeel ? A.saveFeel : ui.creatingTag ? A.saveTag : A.savePlace)(); }
  if (e.target.id === 'decl' && e.key === 'Escape') A.cancelDecl();
  if (e.target.id === 'syncUrl' && e.key === 'Enter') { e.preventDefault(); A.connectSync(); }
  if (e.target.id === 'verbDraft' && e.key === 'Enter') { e.preventDefault(); A.renameTag(); }
  if (e.target.id === 'draft' && e.key === 'Escape') { if (ui.editTag) A.cancelRename(); else if (ui.editPlace) A.cancelPlace(); else A.cancelCreate(); }
});

/* ───────── Arranque ───────── */
(function boot() {
  // Una sola vez: recalcula la franja horaria de todo el historial con las franjas nuevas, a partir de su hora de inicio.
  if (settings.bands !== 2) {
    const h = hist(); let n = 0;
    h.forEach((x) => { const b = band(new Date(startOf(x))); if (x.sel && x.sel.hour !== b) { x.sel.hour = b; n++; } });
    if (n) write(K.hist, h);
    saveSettings({ bands: 2 });
  }
  // Si iOS detiene o reanuda el audio, se actualiza la barra de sonido.
  if (hasSound()) Sonido.onChange(() => { if (ui.screen === 'plant' || ui.screen === 'sound') render(); });
  const a = read(K.active, null);
  if (a) {
    ui.screen = 'plant';
    if (!evaluate()) { render(); startTicker(); holdScreen(); }
  } else {
    go('c1');
  }
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
  window.addEventListener('online', () => scheduleSync(1000));
  scheduleSync(3000);
})();
