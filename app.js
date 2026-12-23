'use strict';
/* Arraigo · Tú decides quién eres — app web instalable (PWA). Todo funciona en el dispositivo. */

/* ───────── Almacenamiento local ───────── */
const K = { cfg: 'arraigo.cfg', hist: 'arraigo.hist', last: 'arraigo.last', active: 'arraigo.active', result: 'arraigo.result', settings: 'arraigo.settings', places: 'arraigo.places', sync: 'arraigo.sync', syncSigs: 'arraigo.syncSigs', laws: 'arraigo.laws', exps: 'arraigo.exps', expPend: 'arraigo.expPend' };
const read = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
// Si el teléfono no deja guardar (almacenamiento lleno o bloqueado), se avisa en pantalla en vez de perder datos en silencio.
let storageFail = null;
const write = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { storageFail = (e && e.name) || 'error'; } if (k === K.hist) scheduleSync(); };
// Inicio de una sesión: las de Arraigo lo guardan desde ahora; las antiguas se estiman con fin menos duración.
const startOf = (h) => h.start || (h.at - (h.elapsed || 0));

const DEFAULT_CFG = { tag: 'Estudiando', dur: 60, sp: 'Guayacán', place: 'Biblioteca', placeAuto: true, firstTag: null, customTags: [], deep: true };
let cfg = { ...DEFAULT_CFG, ...read(K.cfg, {}) };
// Los datos de ejemplo vienen apagados: se encienden en Yo → «Datos y copias».
let settings = { seed: false, installHidden: false, ...read(K.settings, {}) };
let places = read(K.places, null) || AR.DEMO_PLACES.map((name) => ({ name }));
AR.setSeed(settings.seed);
AR.setVerbs(cfg.verbs);
AR.setWeights(settings.weights);
if (!cfg.tag && cfg.firstTag) cfg.tag = cfg.firstTag;
// Una fila sin «sel» (copia editada a mano o dañada) tumbaría el pronóstico y la pantalla al abrir: se ignora al leer.
const usableRow = (h) => !!h && typeof h === 'object' && !!h.sel && typeof h.sel === 'object' && !Array.isArray(h.sel);
const hist = () => { const v = read(K.hist, []); return Array.isArray(v) ? v.filter(usableRow) : []; };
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
  tPlant: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21V11"/><path d="M12 11c0-4 3-6 7-6 0 4-3 6-7 6z"/><path d="M12 14c0-3-2-5-6-5 0 3 2 5 6 5z"/></svg>',
  tForest: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 20v-4M17 20v-6"/><path d="M7 16a4 4 0 1 1 0-8 4 4 0 0 1 0 8z"/><path d="M17 14l-4-6h8z"/></svg>',
  tMe: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/></svg>',
  chev: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#9FB5A7" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>',
  chevS: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#9FB5A7" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>',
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
/* Pronóstico bajo: la app no da un veredicto («40 % de éxito»), sino qué hacer. Primero, lo que hace la sesión más
   fácil (con las mismas reglas del consejo); después, el plan «Si…, entonces…», que se guarda con la sesión como nota.
   Con un experimento activo en la etiqueta no se pide el plan: la condición del experimento decide cómo te preparas. */
const LOW_PLAN_PH = 'Si me llega un mensaje, entonces lo dejo para el final de la sesión.';
function easierHtml(adv) {
  if (!adv || !adv.sg) return '';
  if (adv.apply && adv.apply.changes.length === adv.sg.changes.length) return `Más fácil si cambias ${changeText(adv.sg.changes)}.`;
  const out = `En ${esc(adv.placeCh.label)}${adv.durCh ? ' y con ' + adv.durCh.label : ''} sería más fácil.`;
  return adv.apply ? out + ` Sin cambiar de lugar, ayuda cambiar ${changeText(adv.apply.changes)}.` : out;
}
function lowPrep(c) {
  const adv = advice(c.sel, c.from, c.h), x = expFor(c.tag);
  const fix = adv.apply ? `<button class="btn warn" data-act="applyFix">Aplicar: ${changeText(adv.apply.changes)}</button>` : '';
  const plan = x ? `<div class="muted">Tu experimento «${esc(x.name)}» decide cómo te preparas hoy.</div>`
    : `<label class="col" style="gap:6px"><span style="font-size:13px;color:#F5D9CF">Escribe tu plan antes de plantar:</span><textarea class="input" id="lowPlan" rows="2" maxlength="200" aria-label="Mi plan si–entonces" placeholder="${LOW_PLAN_PH}">${esc(ui.lowPlan || '')}</textarea></label>`;
  return `<div class="card warn" style="gap:10px"><div style="font-size:14px;line-height:1.45;color:#F5D9CF"><strong>Sesión difícil.</strong> ${easierHtml(adv) || 'Prepárala antes de empezar.'}</div>${fix}${plan}</div>`;
}
const engineName = (h) => (AR.engine(h).mode === 'logit' ? 'regresión logística' : 'Markov');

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
    <span class="brand">Arraigo</span>
    <div class="grow"></div>
    <span class="stat" aria-label="${hm(tot.focusMin)} de enfoque hoy">${I.clock}${hm(tot.focusMin)} hoy</span>
    <button class="pill tap" data-act="todayVotes" aria-label="${tot.votesToday} ${tot.votesToday === 1 ? 'voto' : 'votos'} hoy. Ver tus votos">${I.vote}${tot.votesToday} ${tot.votesToday === 1 ? 'voto' : 'votos'} hoy${I.chevS}</button>
  </div>
  ${geoBanner()}
  ${ui.notice ? `<div class="banner" role="status"><div class="grow">${ui.notice}</div><button class="iconbtn" style="width:44px;height:44px;border:none;background:transparent" data-act="hideNotice" aria-label="Cerrar aviso">×</button></div>` : ''}
  ${!standalone && !settings.installHidden ? `<div class="banner">${I.share}<div class="grow">Instala Arraigo: en Safari toca <b>Compartir</b> y luego <b>Agregar a pantalla de inicio</b>.</div><button class="iconbtn" style="width:44px;height:44px;border:none;background:transparent" data-act="hideInstall" aria-label="Cerrar aviso">×</button></div>` : ''}
  <div class="col" style="gap:4px">
    <div class="eyebrow">Configurar sesión · 1 de 2</div>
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
      <div class="col" style="gap:4px"><div class="label">Pronóstico · ${engineName(c.h)}</div><div class="muted">Vienes de <span style="color:${fromColor};font-weight:600">${c.from} · ${AR.STATES[c.from]}</span></div></div>
      ${c.pct >= TH ? `<div style="text-align:right"><div class="big-num" style="font-size:40px;font-weight:700;color:var(--ok)">${pc(c.pct)}</div><div class="muted" style="margin-top:4px">de éxito · ${pc(100 - c.pct)} de abandono</div></div>`
        : `<div style="text-align:right"><div class="big-num" style="font-size:24px;font-weight:700;color:var(--ko)">Sesión difícil</div><div class="muted" style="margin-top:4px">Prepárala antes de plantar</div></div>`}
    </div>
    ${c.pct >= TH ? `<div class="bar"><div style="width:${c.pct}%;background:var(--ok)"></div></div>` : ''}
    <div class="col" style="gap:4px">${c.f.contribs.map((x) => { const w = Math.min(Math.round(Math.abs(x.d) * 55), 60); return `<div class="contrib"><div style="color:var(--tx2)">${x.name}</div><div class="diverge"><div class="half" style="justify-content:flex-end"><div style="height:8px;border-radius:4px 0 0 4px;width:${x.d < 0 ? w : 0}px;background:var(--ko)"></div></div><div class="axis"></div><div class="half"><div style="height:8px;border-radius:0 4px 4px 0;width:${x.d > 0 ? w : 0}px;background:var(--ok)"></div></div></div><div class="v">${x.known ? pc(pct(x.p)) : x.few ? 'pocos datos' : 'sin historial'}</div></div>`; }).join('')}</div>
    <div class="muted">Verde ayuda · naranja resta · umbral ${pc(TH)}${AR.seed() ? ' · incluye datos de ejemplo' : ''}</div>
  </div>
  ${c.pct < TH ? lowPrep(c) : ''}
  ${quickPlant(c)}
</section>`;
}

/* Plantar con un toque: con historial, el paso 1 planta con tu última duración, lugar, especie y sonido.
   El paso 2 queda a un toque en «Cambiar ajustes». La primera vez, o en un lugar nuevo sin nombre, se sigue por el paso 2.
   Las condiciones de un experimento se respetan igual: plant() lleva a la visualización o al plan si hacen falta. */
function quickPlant(c) {
  if (c.first || !c.tag || !c.ap.place || ui.creatingTag) return `<button class="btn big cta" data-act="go" data-arg="c2">Elegir duración y lugar</button>`;
  const vis = expNeedsVis(c.tag);
  const aria = `${vis ? 'Visualizar y plantar' : 'Plantar'}: ${c.tag}, ${cfg.dur} minutos, en ${c.placeName}`;
  return `<div class="col cta" style="gap:4px">
    <button class="btn big plantq" data-act="plant" aria-label="${esc(aria)}"><span>${vis ? 'Visualizar y plantar' : 'Plantar'} · ${cfg.dur} min</span><small>${esc(c.tag)} · ${esc(c.placeName)}</small></button>
    <button class="btn link" data-act="go" data-arg="c2">Cambiar ajustes</button>
  </div>`;
}

function createRow(act, aria, ph, max) {
  return `<form class="row" data-form="${act}" onsubmit="return false"><input class="input" id="draft" value="${esc(ui.draft)}" aria-label="${aria}" placeholder="${ph}" autocomplete="off" enterkeyhint="done"${max ? ` maxlength="${max}"` : ''}><button type="submit" class="btn" data-act="${act}">Guardar</button><button type="button" class="iconbtn" style="border-radius:999px;background:transparent;color:var(--mut)" data-act="cancelCreate" aria-label="Cancelar">×</button></form>`;
}

function screenC2() {
  const c = context();
  const showNew = cfg.placeAuto && gps.status === 'ok' && !c.ap.place;
  const chips = placeNames().map((p) => chip(p, c.ap.place === p, 'pickPlace', p)).join('');
  return `<section class="screen" style="gap:14px">
  <div class="row" style="gap:12px"><button class="iconbtn" data-act="go" data-arg="c1" aria-label="Volver al paso 1">${I.back}</button><div class="eyebrow">Configurar sesión · 2 de 2</div></div>
  ${geoBanner()}
  <div class="col" style="gap:8px">
    <div class="row" style="justify-content:space-between"><span class="label">Duración</span><span style="font-size:13px"><strong id="durMin" style="color:var(--ok)">${cfg.dur} min</strong> · tramo <span id="durRange">${AR.DUR.label[AR.bucket(cfg.dur)]}</span></span></div>
    <input type="range" id="dur" min="10" max="120" step="5" value="${cfg.dur}" aria-label="Duración de la sesión en minutos">
    <div class="row muted" style="justify-content:space-between;font-size:12px"><span>10 min</span><span>Pasos de 5 min</span><span>120 min</span></div>
  </div>
  <div class="col" style="gap:8px">
    <div class="row" style="justify-content:space-between"><span class="label">Lugar</span><span class="ctx">${I.pin}${esc(c.ap.label)}</span></div>
    ${ui.creatingPlace ? createRow('savePlace', 'Nombre del nuevo lugar', 'Ej.: Casa de mamá') : showNew ? `
      <div class="card dashed"><div class="col" style="gap:2px"><span style="font-size:14px;font-weight:600">Lugar nuevo detectado</span><span class="muted">Aún no tiene nombre ni historial.</span></div><button class="btn" data-act="startCreatePlace">+ Crear lugar aquí</button></div>
      <div class="muted">o elige uno guardado (se recordará esta ubicación):</div><div class="scroller">${chips}</div>` : `<div class="scroller">${chips}<button class="chip add" data-act="startCreatePlace">+ Crear lugar</button>${!cfg.placeAuto ? `<button class="chip add" data-act="useGps">Usar GPS</button>` : ''}</div>`}
  </div>
  <div class="card" style="flex-direction:row;align-items:center;gap:12px;border-radius:14px;padding:12px 14px">${I.clock.replace('width="14" height="14"', 'width="18" height="18"')}<div class="col grow" style="gap:2px"><span style="font-size:13px;font-weight:600">Hora de inicio: ${hhmm(c.now)} · ${band(c.now)}</span><span class="muted">Se registra sola al plantar</span></div></div>
  ${soundCard()}
  ${expCard(c.tag)}
  ${c.pct < TH ? lowPrep(c) : ''}
  <button class="btn big cta" data-act="plant">${(expNeedsVis(c.tag) ? 'Visualizar y plantar' : '') || (c.pct >= TH ? 'Plantar · ' + pc(c.pct) + ' de éxito' : 'Plantar')}</button>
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
    ${sessTagLine()}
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
  <div class="col cta" style="gap:10px"><button class="btn big" data-act="go" data-arg="law">Ver la ley que te arraiga</button><button class="btn ghost big" data-act="seeVotes">Ver mis votos</button></div>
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
  ${sessTagLine()}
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
    <div style="font-size:13px;line-height:1.45;padding-top:8px;border-top:1px solid var(--line)">${pct(P) >= TH ? `Próxima sesión: con la misma configuración, tu pronóstico es <strong style="color:${okCol(P)}">${pc(pct(P))}</strong>.${sg ? ' ' + adviceHtml(adv, okCol) : ''}` : `Próxima sesión: viene difícil con la misma configuración.${sg ? ' ' + easierHtml(adv) : ''} Antes de plantar, escribe tu plan «Si…, entonces…».`}</div>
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
/* ───────── Compartir mi día ─────────
   Una imagen vertical (1080×1920, para historias) con los votos de hoy por identidad y la ley de la etiqueta con más
   votos, elegida con la misma rotación de la app. Se comparte con la hoja Compartir del teléfono (navigator.share):
   sin cuentas ni conexión con redes. iOS solo abre Compartir justo después de un toque, así que la imagen se prepara
   al entrar a la pantalla de la ley y el botón la comparte sin esperar. */
function dayShare() {
  const today = new Date().toDateString(), all = hist();
  const done = all.filter((h) => h.ok && new Date(h.at).toDateString() === today);
  if (!done.length) return null;
  const by = new Map();
  done.forEach((h) => { const t = h.sel.tag || null, r = by.get(t) || { tag: t, n: 0, last: 0 }; r.n += 1; r.last = Math.max(r.last, h.at); by.set(t, r); });
  const rows = [...by.values()].sort((a, b) => b.n - a.n || b.last - a.last);
  const lead = rows[0].tag, info = lawPool(lead, true), d = resultData();
  // Si la sesión que acabas de terminar es de la etiqueta líder, va la misma ley que estás viendo.
  const n = d && d.r.ok && (d.sel.tag || null) === lead ? resultLaw(d).n : info.kind === 'dia' ? info.pool[0] : leastSeen(info);
  return { votes: done.length, min: AR.totals(all).focusMin, rows, lead, kind: info.kind, law: LEYES.byN(n), day: new Date() };
}
const shareKey = (s) => [s.day.toDateString(), s.votes, s.min, s.law.n, s.rows.map((r) => r.tag + ':' + r.n).join('|')].join('#');
function wrapLines(x, text, maxW, maxLines) {
  const lines = [];
  let cur = '';
  String(text).split(/\s+/).forEach((w) => { const t = cur ? cur + ' ' + w : w; if (!cur || x.measureText(t).width <= maxW) cur = t; else { lines.push(cur); cur = w; } });
  if (cur) lines.push(cur);
  if (lines.length <= maxLines) return lines;
  const keep = lines.slice(0, maxLines);
  let last = keep[maxLines - 1];
  while (last.includes(' ') && x.measureText(last + '…').width > maxW) last = last.replace(/\s+\S+$/, '');
  keep[maxLines - 1] = last.replace(/[,;:.]$/, '') + '…';
  return keep;
}
function fitText(x, text, maxW) {
  let t = String(text);
  if (x.measureText(t).width <= maxW) return t;
  while (t.length > 1 && x.measureText(t + '…').width > maxW) t = t.slice(0, -1);
  return t.trimEnd() + '…';
}
function drawDay(s) {
  const Wd = 1080, Ht = 1920, c = document.createElement('canvas');
  c.width = Wd; c.height = Ht;
  const x = c.getContext && c.getContext('2d');
  if (!x) return null;
  const C = { bg: '#0E1712', s1: '#16241C', line: '#2B4235', line2: '#3B5A48', tx: '#EDF3EE', tx2: '#C9D8CD', mut: '#9FB5A7', ok: '#7DDB8B' };
  const SG = '"Space Grotesk", sans-serif', IN = 'Inter, sans-serif', L = 96, R = Wd - 96, W = R - L;
  const rr = (x0, y0, w, h, r) => { x.beginPath(); x.moveTo(x0 + r, y0); x.arcTo(x0 + w, y0, x0 + w, y0 + h, r); x.arcTo(x0 + w, y0 + h, x0, y0 + h, r); x.arcTo(x0, y0 + h, x0, y0, r); x.arcTo(x0, y0, x0 + w, y0, r); x.closePath(); };
  x.fillStyle = C.bg; x.fillRect(0, 0, Wd, Ht);
  const g = x.createRadialGradient(Wd * 0.9, 0, 0, Wd * 0.9, 0, 1000);
  g.addColorStop(0, 'rgba(125,219,139,0.16)'); g.addColorStop(1, 'rgba(125,219,139,0)');
  x.fillStyle = g; x.fillRect(0, 0, Wd, Ht);
  x.textBaseline = 'alphabetic'; x.textAlign = 'left';
  // Encabezado
  let y = 170;
  x.fillStyle = C.ok; x.font = `700 40px ${SG}`; x.fillText('ARRAIGO', L, y);
  const day = s.day.toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' });
  x.fillStyle = C.mut; x.font = `500 36px ${IN}`; x.textAlign = 'right'; x.fillText(day.charAt(0).toUpperCase() + day.slice(1), R, y); x.textAlign = 'left';
  // Votos de hoy
  y = 440;
  x.fillStyle = C.tx; x.font = `700 240px ${SG}`; x.fillText(String(s.votes), L - 8, y);
  const nw = x.measureText(String(s.votes)).width;
  x.fillStyle = C.ok; x.font = `600 64px ${SG}`; x.fillText(s.votes === 1 ? 'voto' : 'votos', L + nw + 30, y - 110);
  x.fillStyle = C.tx2; x.font = `500 42px ${IN}`; x.fillText('de identidad hoy', L + nw + 30, y - 40);
  y += 80;
  x.fillStyle = C.mut; x.font = `500 38px ${IN}`; x.fillText(hm(s.min).replace(/ /g, ' ') + ' de enfoque', L, y);
  // Por identidad
  y += 110;
  x.fillStyle = C.mut; x.font = `500 34px ${IN}`; x.fillText('Hoy voté por ser alguien que…', L, y);
  y += 20;
  const top = s.rows.slice(0, 5), maxN = s.rows[0].n;
  top.forEach((r) => {
    y += 72;
    x.font = `600 48px ${SG}`; x.fillStyle = C.ok; x.textAlign = 'right'; x.fillText(String(r.n), R, y);
    const cw = x.measureText(String(r.n)).width; x.textAlign = 'left';
    x.fillStyle = C.tx; x.fillText(fitText(x, whoLabel(r.tag), W - cw - 40), L, y);
    y += 28;
    x.fillStyle = C.line; rr(L, y, W, 14, 7); x.fill();
    x.fillStyle = C.ok; rr(L, y, Math.max(14, W * r.n / maxN), 14, 7); x.fill();
    y += 14;
  });
  if (s.rows.length > top.length) { y += 60; x.fillStyle = C.mut; x.font = `500 34px ${IN}`; const k = s.rows.length - top.length; x.fillText(`y ${k} ${k === 1 ? 'identidad' : 'identidades'} más`, L, y); }
  // La ley: tarjeta que ocupa el espacio que queda
  const P = 56, cardTop = y + 90, cardMax = Ht - 200 - cardTop, IW = W - P * 2;
  const head = s.kind === 'tag' ? 'La ley de alguien que ' + whoLabel(s.lead) : 'Ley del día';
  x.font = `600 56px ${SG}`; const tl = wrapLines(x, s.law.t, IW, 3);
  const used = 60 + 40 + tl.length * 68 + 40;
  x.font = `500 46px ${SG}`; const ql = wrapLines(x, s.law.q, IW, Math.max(1, Math.min(6, Math.floor((cardMax - P * 2 - used) / 60))));
  const cardH = Math.min(cardMax, P * 2 + used + ql.length * 60 - 20);
  x.fillStyle = C.s1; rr(L, cardTop, W, cardH, 36); x.fill();
  x.strokeStyle = C.line2; x.lineWidth = 2; rr(L, cardTop, W, cardH, 36); x.stroke();
  let cy = cardTop + P + 34;
  x.font = `600 30px ${IN}`; const pill = 'Ley ' + s.law.n, pw = x.measureText(pill).width + 44;
  x.strokeStyle = C.ok; rr(L + P, cy - 36, pw, 50, 25); x.stroke();
  x.fillStyle = C.ok; x.fillText(pill, L + P + 22, cy);
  x.fillStyle = C.mut; x.font = `500 30px ${IN}`; x.fillText(fitText(x, head, IW - pw - 24), L + P + pw + 24, cy);
  cy += 40;
  x.fillStyle = C.tx; x.font = `600 56px ${SG}`; tl.forEach((l) => { cy += 68; x.fillText(l, L + P, cy); });
  cy += 40;
  x.fillStyle = C.ok; x.font = `500 46px ${SG}`; ql.forEach((l) => { cy += 60; x.fillText(l, L + P, cy); });
  // Pie
  x.textAlign = 'center'; x.fillStyle = C.tx2; x.font = `600 40px ${SG}`; x.fillText('Tú decides quién eres', Wd / 2, Ht - 110);
  x.textAlign = 'left';
  return c;
}
async function buildShareFile(s) {
  try { await Promise.all(['700 240px "Space Grotesk"', '600 56px "Space Grotesk"', '500 46px "Space Grotesk"', '500 38px Inter', '600 30px Inter'].map((f) => document.fonts.load(f))); } catch (e) {}
  const c = drawDay(s);
  if (!c) return null;
  const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
  if (!blob) return null;
  const d = s.day, iso = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  return new File([blob], 'arraigo-mi-dia-' + iso + '.png', { type: 'image/png' });
}
let shareCache = { key: null, file: null, busy: null };
function prepareShare() {
  const s = dayShare();
  if (!s) return null;
  const k = shareKey(s);
  if (shareCache.key === k && (shareCache.file || shareCache.busy)) return shareCache;
  const entry = { key: k, file: null, busy: null };
  entry.busy = buildShareFile(s).then((f) => { entry.file = f; entry.busy = null; return f; }).catch(() => { entry.busy = null; return null; });
  shareCache = entry;
  return entry;
}
async function shareDay() {
  const entry = prepareShare();
  if (!entry) return;
  const waited = !entry.file, file = entry.file || (await entry.busy);
  if (!file) { ui.shareMsg = 'No pude crear la imagen en este teléfono.'; render(); return; }
  if (navigator.canShare && navigator.share && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'Mi día en Arraigo' }); ui.shareMsg = ''; }
    catch (e) {
      if (e && e.name === 'AbortError') return;
      ui.shareMsg = e && e.name === 'NotAllowedError' && waited ? 'La imagen ya está lista: toca «Compartir mi día» otra vez.' : 'No pude abrir Compartir en este teléfono.';
      render();
    }
    return;
  }
  // Sin la hoja Compartir con archivos (algunos navegadores de escritorio): se descarga la imagen.
  const url = URL.createObjectURL(file), a = document.createElement('a');
  a.href = url; a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

function screenLaw() {
  const d = resultData();
  if (!d) return screenC1();
  const { r, sel } = d, { info, n } = resultLaw(d), law = LEYES.byN(n);
  const ok = !!r.ok, tag = sel.tag, name = tag ? AR.bare(tag) || tag : 'Sin etiqueta', v = tag && AR.verbOf(tag);
  const accent = ok ? 'var(--ok)' : '#F2C94C', side = ui.lawSide === 'ng' ? 'ng' : 'vp';
  const min = Math.floor((r.elapsed || 0) / 60000);
  const saved = lawStore().journal.find((j) => j.session === sessionId(d) && j.n === n);
  const share = dayShare();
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
    ${share ? `<button class="btn big ghost" style="gap:8px;font-weight:600" data-act="shareDay" aria-label="Compartir mi día: imagen con ${share.votes} ${share.votes === 1 ? 'voto' : 'votos'} de hoy y la ley ${share.law.n}">${I.share}Compartir mi día</button>${ui.shareMsg ? `<div class="muted" role="status" style="text-align:center">${esc(ui.shareMsg)}</div>` : ''}` : ''}
    <div class="grid2"><button class="btn ghost big" data-act="go" data-arg="forest">Ver mi bosque</button><button class="btn big" style="background:${accent}" data-act="newSession">${ok ? 'Plantar otro' : 'Plantar de nuevo'}</button></div>
  </div>
</section>`;
}
function screenJournal() {
  const list = [...lawStore().journal].sort((a, b) => b.at - a.at);
  return `<section class="screen">
  <div class="row" style="gap:10px"><button class="iconbtn" data-act="go" data-arg="yo" aria-label="Volver a Yo">${I.back}</button><h1 class="h2">Bitácora de leyes</h1></div>
  <div class="muted" style="font-size:13px">Las leyes que guardaste al terminar tus sesiones, con la acción que elegiste.</div>
  ${list.length ? list.map((j) => { const law = LEYES.byN(j.n); return `<div class="card" style="gap:8px">
    <div class="row" style="justify-content:space-between;gap:8px"><span class="muted">${esc(new Date(j.at).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' }))} · ${esc(j.tag || 'Sin etiqueta')}</span><button class="btn link" style="min-height:36px;padding:0 4px" data-act="dropLaw" data-arg="${j.at}" aria-label="Quitar la ley ${law.n} de la bitácora">Quitar</button></div>
    <div style="font-family:'Space Grotesk',sans-serif;font-size:17px;font-weight:600;line-height:1.25">Ley ${law.n} · ${esc(law.t)}</div>
    <div style="font-size:14px;color:var(--ok);line-height:1.4">${esc(law.q)}</div>
    <div style="font-size:14px;line-height:1.5"><span class="label">${j.side === 'ng' ? 'Negocios' : 'Vida personal'}:</span> ${esc(j.side === 'ng' ? law.ng : law.vp)}</div>
  </div>`; }).join('') : '<div class="muted">Aún no has guardado leyes. Al terminar una sesión, toca «Guardar en mi bitácora».</div>'}
</section>`;
}

/* ───────── Mapa de calor (tablero D del lienzo) ─────────
   Arriba: transiciones por valor del parámetro elegido (filas) desde E, F y R (columnas). El color es la diferencia con
   tu promedio desde ese estado (verde: por encima; naranja: por debajo) y una celda punteada tiene menos de 10 sesiones.
   Abajo: «¿Cuánto y dónde?», el pronóstico completo de tu configuración por duración × lugar. Tocar una celda la explica
   y deja aplicarla con las mismas reglas que la sugerencia: la duración siempre; el lugar, solo si el GPS confirma que
   estás allí. */
const HM_OK = '125,219,139', HM_KO = '238,138,107';
const hmStyle = (a, rgb, glow) => `background:rgba(${rgb},${(0.08 + 0.8 * a).toFixed(2)})${glow ? `;box-shadow:0 0 ${Math.round(6 + 12 * a)}px rgba(${rgb},0.45)` : ''}`;
const ptsTxt = (d) => (d > 0 ? '+' : d < 0 ? '−' : '±') + Math.abs(d) + ' pts';
const FROM_TXT = { E: 'Tras completar', F: 'Tras abandonar', R: 'Tras más de 24 h sin sesiones' };
function hmCellData(k, x, s, h) {
  const v = k === 'dur' ? AR.DUR.rep[x] : x, cn = AR.counts(k, v, s, h);
  if (!cn) return null;
  const p = AR.pk(k, v, s, h), b = AR.p0(s, h);
  return { e: cn[0], n: cn[1], p, pct: pct(p), raw: Math.round(100 * cn[0] / cn[1]), base: pct(b), delta: Math.round((p - b) * 100) };
}
function heatTransitions(k, keys, lab, h, from, mine) {
  const val = keys.includes(ui.val) ? ui.val : keys.includes(mine) ? mine : keys[0], st = ui.hmSt || from;
  const head = ['E', 'F', 'R'].map((s) => `<span class="colh${s === from ? ' here' : ''}">${s === from ? s + ' · aquí' : s}</span>`).join('');
  const rows = keys.map((x) => `<div class="hm hm3"><span class="lab"${x === val ? ' style="color:var(--tx);font-weight:600"' : ''}>${esc(lab(x))}</span>${['E', 'F', 'R'].map((s) => {
    const c = hmCellData(k, x, s, h), on = x === val && s === st, arg = esc(s + ':' + x);
    if (!c) return `<button class="hmc dash${on ? ' on' : ''}" data-act="hm" data-arg="${arg}" aria-pressed="${on}" aria-label="${esc(lab(x))}, desde ${s}: sin historial"><b>—</b><span>sin datos</span></button>`;
    const a = Math.min(Math.abs(c.delta) / 18, 1);
    return `<button class="hmc${c.n < 10 ? ' dash' : ''}${on ? ' on' : ''}${a > 0.55 ? ' dark' : ''}" style="${hmStyle(a, c.delta >= 0 ? HM_OK : HM_KO, a >= 0.6)}" data-act="hm" data-arg="${arg}" aria-pressed="${on}" aria-label="${esc(lab(x))}, desde ${s}: ${c.pct} por ciento completa, ${c.n} ${c.n === 1 ? 'sesión' : 'sesiones'}, ${ptsTxt(c.delta)} frente a tu promedio"><b>${pc(c.pct)}</b><span>${ptsTxt(c.delta)}</span></button>`;
  }).join('')}</div>`).join('');
  const c = hmCellData(k, val, st, h);
  const det = c ? `${c.n === 1 ? 'Hay 1 sesión' : `Completaste ${c.e} de ${c.n} sesiones`} (${pc(c.raw)}). ${c.n < 10 ? 'Como son pocas, el modelo las acerca' : 'El modelo las acerca un poco'} a tu promedio desde ${st} (${pc(c.base)}): queda en ${pc(c.pct)}, ${c.delta === 0 ? 'igual que tu promedio.' : Math.abs(c.delta) + ' pts ' + (c.delta > 0 ? 'por encima.' : 'por debajo.')}`
    : `Aún no hay sesiones con este valor desde ${st}. No suma ni resta al pronóstico hasta que haya historial.`;
  return `<div class="col" style="gap:4px"><div class="hm hm3"><span class="lab" style="font-size:11px;color:var(--mut)">Desde</span>${head}</div>${rows}</div>
  <div class="row muted hm-leg"><span><i style="background:rgba(${HM_OK},0.75)"></i>sobre tu promedio</span><span><i style="background:rgba(${HM_KO},0.75)"></i>bajo tu promedio</span><span><i class="d"></i>menos de 10 sesiones</span></div>
  <div class="card" style="gap:4px;padding:10px 14px;border-radius:16px" aria-live="polite"><b style="font-size:14px">${FROM_TXT[st]} · ${esc(lab(val))}</b><span style="font-size:13px;line-height:1.45;color:var(--tx2)">${det}</span></div>`;
}
function heatWhere(c) {
  const h = c.h, pls = placeNames(), durs = AR.DUR.keys;
  if (!pls.length) return '';
  if (!h.length && !AR.seed()) return `<div class="muted">Cuando tengas sesiones, aquí verás tu pronóstico por duración y lugar.</div>`;
  const P = (d, pl) => AR.forecast({ ...c.sel, dur: AR.DUR.rep[d], place: pl }, c.from, h).P;
  const curD = AR.bucket(cfg.dur), curPl = c.ap.place;
  // «Mejor» y «sugerida» solo marcan lugares donde la etiqueta ya ocurre (la misma regla del consejo).
  const fits = (pl) => pl === curPl || AR.placeFits(c.tag, pl, h);
  let mark = null;
  if (c.pct < TH) { const adv = advice(c.sel, c.from, h); if (adv.sg) { const dc = adv.sg.changes.find((x) => x.k === 'dur'), plc = adv.sg.changes.find((x) => x.k === 'place'); mark = { d: dc ? AR.bucket(dc.v) : curD, pl: plc ? plc.v : curPl, t: 'sugerida' }; } }
  else { let b = null; durs.forEach((d) => pls.filter(fits).forEach((pl) => { const p = P(d, pl); if (!b || p > b.p) b = { d, pl, p }; })); mark = b ? { d: b.d, pl: b.pl, t: 'mejor' } : null; }
  const sel = ui.hmCell && durs.includes(ui.hmCell.d) && pls.includes(ui.hmCell.pl) ? ui.hmCell : null;
  const head = durs.map((d) => `<span class="colh">${{ '25': '≤25 min', '45': '30–45', '60': '50–60', '90': '65+ min' }[d]}</span>`).join('');
  const rows = pls.map((pl) => `<div class="hm hm4"><span class="lab"${pl === curPl ? ' style="color:var(--tx);font-weight:600"' : ''}>${esc(pl)}</span>${durs.map((d) => {
    const p = pct(P(d, pl)), cur = d === curD && pl === curPl, on = sel && sel.d === d && sel.pl === pl;
    const t = cur ? 'actual' : mark && mark.d === d && mark.pl === pl ? mark.t : '';
    const a = Math.min(Math.abs(p - TH) / 30, 1);
    return `<button class="hmc${p >= TH ? ' pass' : ''}${cur || on ? ' on' : ''}${a > 0.55 ? ' dark' : ''}" style="${hmStyle(a, p >= TH ? HM_OK : HM_KO, p >= 80)}" data-act="hmCell" data-arg="${esc(d + ':' + pl)}" aria-pressed="${!!on}" aria-label="${esc(pl)}, ${AR.DUR.label[d]}: pronóstico ${p} por ciento${t ? ', ' + t : ''}"><b>${pc(p)}</b>${t ? `<span class="mk">${t}</span>` : ''}</button>`;
  }).join('')}</div>`).join('');
  let det = '';
  if (sel) {
    const p = pct(P(sel.d, sel.pl)), same = sel.pl === curPl, here = !same && gpsAt(sel.pl), lbl = AR.DUR.label[sel.d];
    const isCur = same && sel.d === curD;
    const pDur = pct(AR.forecast({ ...c.sel, dur: AR.DUR.rep[sel.d] }, c.from, h).P);
    det = `<div class="card dashed" style="gap:8px"><div style="font-size:13px;line-height:1.5">${isCur ? `Es tu configuración actual: ${pc(p)}.` : `En ${esc(sel.pl)} con ${lbl}, tu pronóstico sería <b>${pc(p)}</b>.`}${!same && !here ? ` Para plantar en ${esc(sel.pl)} tienes que estar allí: el GPS lo confirma.` : ''}${fits(sel.pl) ? '' : ` Aún no tienes ${AR.PLACE_MIN} sesiones${c.tag ? ' de ' + esc(c.tag) : ''} en ${esc(sel.pl)}: la app no te lo recomienda.`}</div>`
      + (isCur ? '' : same || here ? `<button class="btn" data-act="hmUse" data-arg="${same ? 'dur' : 'both'}">Usar ${same ? lbl : lbl + ' en ' + esc(sel.pl)} · ${pc(p)}</button>`
        : sel.d !== curD ? `<button class="btn ghost" data-act="hmUse" data-arg="dur">Usar solo ${lbl} aquí · ${pc(pDur)}</button>` : '') + '</div>';
  }
  const txt = mark ? (mark.t === 'sugerida' ? `Sugerida: ${AR.DUR.label[mark.d]} en ${esc(mark.pl || 'este lugar')}.` : `Ya pasas el umbral; la mejor celda es ${AR.DUR.label[mark.d]} en ${esc(mark.pl)}.`) : 'Ninguna combinación sube tu pronóstico.';
  return `<div class="col" style="gap:2px"><h2 class="h2" style="font-size:18px">¿Cuánto y dónde?</h2><div class="muted">${esc(c.tag || 'Sin etiqueta')} · ${band(c.now)} · desde ${c.from} · borde verde: ${pc(TH)} o más</div></div>
  <div class="col" style="gap:4px"><div class="hm hm4"><span></span>${head}</div>${rows}</div>
  <div class="muted" style="font-size:13px;color:var(--tx2)">Tu configuración: ${pc(c.pct)}. ${txt} Toca una celda para verla.</div>${det}`;
}
function screenForest() {
  const h = hist(), now = new Date();
  const ph = h.filter((x) => inPeriod(x.at, ui.per, now)), base = AR.seed() ? AR.BASE.periods[ui.per] : [0, 0, 0];
  const v = base[0] + ph.filter((x) => x.ok).length, s = base[1] + ph.filter((x) => !x.ok).length, min = base[2] + ph.filter((x) => x.ok).reduce((a, x) => a + x.sel.dur, 0);
  // Bosque: 1 casilla = 1 sesión, solo árboles vivos (círculo) y secos (cuadrado); sin semillas ni casillas vacías.
  // Con más de 72 sesiones, cada árbol vale N sesiones y la leyenda lo dice. Sin datos de ejemplo, en orden de llegada.
  const MAXC = 72, n = v + s, N = n > MAXC ? Math.ceil(n / MAXC) : 1, tv = Math.round(v / N), td = Math.min(MAXC - tv, Math.round(s / N));
  let seq = [], idx = [];
  const tap = N === 1 && !AR.seed() && n > 0;
  if (N === 1 && !AR.seed()) { const ord = h.map((x, i) => ({ x, i })).filter((o) => inPeriod(o.x.at, ui.per, now)).sort((a, b) => a.x.at - b.x.at); seq = ord.map((o) => (o.x.ok ? 'a' : 'd')); idx = ord.map((o) => o.i); }
  else { let ka = 0, kd = 0; for (let i = 0; i < tv + td; i++) { if (kd < td && (ka >= tv || (kd + 1) / td <= (ka + 1) / tv)) { seq.push('d'); kd++; } else { seq.push('a'); ka++; } } }
  let cells = '';
  seq.forEach((t, i) => {
    const dead = t === 'd', sz = dead ? 10 : 14 + ((i * 7) % 3) * 2, b = `<b style="width:${sz}px;height:${sz}px;${dead ? 'border-radius:2px;' : ''}background:${dead ? '#8C6B4F' : i % 3 ? '#7DDB8B' : i % 5 ? '#5FB870' : '#F2C94C'}"></b>`;
    if (!tap) { cells += `<i>${b}</i>`; return; }
    const x = h[idx[i]];
    cells += `<button class="tree${ui.sess && ui.sess.i === idx[i] ? ' sel' : ''}" data-act="sessOpen" data-arg="${idx[i]}" aria-label="${esc(x.sel.tag || 'Sin etiqueta')}, ${esc(sessWhen(x))}, ${dead ? 'seco' : 'vivo'}">${b}</button>`;
  });
  const sw = (c, r, z) => `<span aria-hidden="true" style="display:inline-block;width:${z}px;height:${z}px;border-radius:${r};background:${c};margin-right:6px;vertical-align:middle"></span>`;
  const legend = n ? `<div class="muted forest-leg"><span>${sw('#7DDB8B', '50%', 12)}${tv} ${tv === 1 ? 'vivo' : 'vivos'}</span><span>${sw('#8C6B4F', '2px', 10)}${td} ${td === 1 ? 'seco' : 'secos'}</span><span class="forest-scale">${N === 1 ? '1 árbol = 1 sesión' : `1 árbol = ${N} sesiones (${n.toLocaleString('es-CO')} en el período)`}</span></div>` : '';
  const PAR = { Etiqueta: 'tag', 'Duración': 'dur', Lugar: 'place', Hora: 'hour' }, k = PAR[ui.par];
  const keys = k === 'tag' ? allTags() : k === 'dur' ? AR.DUR.keys : k === 'place' ? placeNames() : AR.HOURS;
  const lab = (x) => (k === 'dur' ? AR.DUR.label[x] : x);
  const pr = (x, st) => { const p = AR.pk(k, k === 'dur' ? AR.DUR.rep[x] : x, st, h); return p == null ? null : pct(p); };
  let best = null, worst = null;
  keys.forEach((x) => { const a = pr(x, 'E'), b = pr(x, 'F'); if (a != null && (best == null || a > pr(best, 'E'))) best = x; if (b != null && (worst == null || b < pr(worst, 'F'))) worst = x; });
  const ctx = context();
  return `<section class="screen">
  <h1 class="h1" style="padding-top:4px">Bosque y estadísticas</h1>
  ${sessBanner()}
  <div class="tabs">${['Día', 'Mes', 'Año'].map((p) => `<button class="tab ${ui.per === p ? 'on' : ''}" data-act="per" data-arg="${p}" aria-pressed="${ui.per === p}">${p}</button>`).join('')}</div>
  <div class="forest" role="${tap ? 'group' : 'img'}" aria-label="Bosque: ${v} ${v === 1 ? 'sesión completada' : 'sesiones completadas'} y ${s} ${s === 1 ? 'abandonada' : 'abandonadas'}${N > 1 ? `; cada árbol representa ${N} sesiones` : ''}">${cells || '<span class="forest-empty">Aún no hay árboles en este período</span>'}</div>
  ${legend}
  ${n && !AR.seed() ? `<div class="row forest-more"><span class="muted grow">${tap ? 'Toca un árbol para ver su sesión.' : 'Cada árbol reúne varias sesiones: ábrelas en la lista.'}</span><button class="btn link" data-act="go" data-arg="sessions">Ver ${n === 1 ? 'la sesión' : 'las ' + n.toLocaleString('es-CO') + ' sesiones'}</button></div>` : ''}
  <div class="tiles"><div class="tile"><b style="color:var(--ok)">${v.toLocaleString('es-CO')}</b><span>vivos</span></div><div class="tile"><b style="color:var(--ko)">${s}</b><span>secos</span></div><div class="tile"><b>${pc(v + s ? Math.round(100 * v / (v + s)) : 0)}</b><span>éxito</span></div><div class="tile"><b>${ui.per === 'Año' ? Math.floor(min / 60).toLocaleString('es-CO') + '\u00A0h' : hm(min)}</b><span>enfoque</span></div></div>
  ${votesSection(ph)}
  <div class="col" style="gap:4px"><h2 class="h2" style="font-size:20px">Mapa de calor</h2><div class="muted" style="font-size:13px">Cuánto completas con cada valor según cómo terminó tu sesión anterior · mismo modelo del pronóstico</div></div>
  <div class="grid4" style="gap:6px">${Object.keys(PAR).map((p) => `<button class="chip ${ui.par === p ? 'on' : ''}" style="width:100%;padding:0;font-size:13px;border-radius:12px" data-act="par" data-arg="${p}" aria-pressed="${ui.par === p}">${p}</button>`).join('')}</div>
  ${heatTransitions(k, keys, lab, h, ctx.from, k === 'dur' ? AR.bucket(ctx.sel.dur) : ctx.sel[k])}
  ${heatWhere(ctx)}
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
// Qué motor da el pronóstico y por qué (ver la regresión logística en model.js).
function engineText(e) {
  const g = e.gate, num = (n) => n.toLocaleString('es-CO');
  if (e.mode === 'logit') return `Motor en uso: <b>regresión logística</b>. En tus ${num(g.nTest)} sesiones más recientes su error es <b style="color:var(--ok)">${dec(g.lr)}</b>, frente a ${dec(g.mk)} del motor de Markov. La tabla de arriba es la de Markov.`;
  if (g.why === 'seed') return 'Motor en uso: Markov. La regresión logística no se usa con los datos de ejemplo activados.';
  if (g.why === 'brier') return `Motor en uso: Markov. La regresión logística aún no acierta más en tus sesiones recientes (error ${dec(g.lr)} frente a ${dec(g.mk)}).`;
  return `Motor en uso: Markov. La regresión logística se activa con al menos ${AR.LR.epv} sesiones del resultado menos frecuente por cada peso que estima${g.epv != null ? ` (hoy hay ${dec(g.epv, 1)})` : ''} y si acierta más que Markov.`;
}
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
    <div style="font-size:13px;line-height:1.5;padding-top:8px;border-top:1px solid var(--line)">${engineText(AR.engine(list))}</div>
    <div class="muted">Pesos en uso: ${esc(wTxt(AR.W))}${custom ? ' (ajustados)' : ''}${AR.engine(list).mode === 'logit' ? '. Solo cuentan para el motor de Markov' : ''}.</div>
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
    ${declBlock()}
  </section>`;
}

function declBlock() {
  const decl = settings.declaration || '';
  return ui.editingDecl ? `<div class="card dashed" style="gap:10px"><label class="label" for="decl">Tu declaración</label><textarea class="input" id="decl" rows="3" maxlength="280" placeholder="Soy una persona que…">${esc(ui.declDraft)}</textarea><div class="grid2"><button class="btn ghost" data-act="cancelDecl">Cancelar</button><button class="btn" data-act="saveDecl">Guardar</button></div></div>`
    : `<div class="card dashed" style="flex-direction:row;align-items:center;gap:12px"><div class="col grow" style="gap:2px;min-width:0"><span class="label">Tu declaración</span><span style="font-size:14px;color:var(--tx2);line-height:1.4;overflow-wrap:anywhere;white-space:pre-line">${decl ? esc(decl) : 'Soy una persona que… (la escribes tú)'}</span></div><button class="btn ghost" style="flex-shrink:0" data-act="editDecl">${decl ? 'Editar' : 'Escribir'}</button></div>`;
}

/* ───────── Yo: quién eres, tu práctica y tus datos ───────── */
const navRow = (act, arg, title, sub, badge) => `<button class="navrow" data-act="${act}"${arg ? ` data-arg="${arg}"` : ''}><span class="col grow" style="gap:1px;min-width:0"><span class="t">${title}</span><span class="s">${sub}</span></span>${badge ? `<span class="pill ok-outline">${badge}</span>` : ''}${I.chev}</button>`;
const navGroup = (label, rows) => `<div class="col" style="gap:6px"><span class="eyebrow" style="padding-left:4px">${label}</span><div class="navgroup">${rows.join('')}</div></div>`;
function screenYo() {
  const active = exps().filter((x) => x.status === 'active').length, s = syncCfg();
  return `<section class="screen">
  <h1 class="h1" style="padding-top:4px">Yo</h1>
  ${declBlock()}
  ${navGroup('Quién eres', [navRow('go', 'tags', 'Etiquetas', 'Tus identidades'), navRow('go', 'places', 'Lugares', 'Ubicación por GPS')])}
  ${navGroup('Tu práctica', [navRow('go', 'journal', 'Bitácora de leyes', 'Las leyes que guardaste'), navRow('go', 'exps', 'Experimentos', 'Pon a prueba una idea', active ? active + ' en curso' : ''), navRow('go', 'remind', 'Recordatorios', 'En tu Calendario')])}
  ${navGroup('Tus datos', [navRow('go', 'datos', 'Datos y copias', 'Google Drive: ' + (s ? (s.lastError ? 'con error' : 'activa') : 'desactivada') + ' · Forest · copias')])}
</section>`;
}
function screenDatos() {
  const s = syncCfg();
  const act = (a, title, sub) => `<button class="navrow" data-act="${a}"><span class="col grow" style="gap:1px;min-width:0"><span class="t">${title}</span><span class="s">${sub}</span></span></button>`;
  return `<section class="screen">
  <div class="row" style="gap:10px"><button class="iconbtn" data-act="go" data-arg="yo" aria-label="Volver a Yo">${I.back}</button><h1 class="h2">Datos y copias</h1></div>
  <div class="navgroup">${navRow('go', 'sync', 'Google Drive', s ? (s.lastError ? 'Sincronización con error' : 'Sincronización activa') : 'Sincronización desactivada')}</div>
  <div class="navgroup">${act('importForest', 'Importar historial de Forest', 'Archivo CSV de Forest')}${act('exportBackup', 'Exportar copia de seguridad', 'Guarda todo en un archivo')}${act('importBackup', 'Restaurar una copia', 'Reemplaza lo de este teléfono')}</div>
  <div class="card" style="flex-direction:row;align-items:center;gap:12px;border-radius:18px"><div class="col grow" style="gap:2px"><span style="font-size:15px;font-weight:500">Datos de ejemplo</span><span class="muted" style="font-size:13px">Un bosque de muestra mientras empiezas. No cuentan como votos.</span></div><button class="switch ${settings.seed ? 'on' : ''}" data-act="toggleSeed" role="switch" aria-checked="${!!settings.seed}" aria-label="Datos de ejemplo"><span></span></button></div>
  <div class="card warn" style="margin-top:auto;gap:8px;border-radius:18px">
    <span class="eyebrow" style="color:var(--ko)">Zona de riesgo</span>
    <span style="font-size:13px;color:#F5D9CF;line-height:1.45">Borra todas tus sesiones de este teléfono. No se puede deshacer; exporta una copia antes.</span>
    ${ui.confirmClear ? `<div class="grid2"><button class="btn ghost" data-act="cancelClear">Cancelar</button><button class="btn" style="background:var(--ko);color:#2A1F1A" data-act="clearHist">Sí, borrar todo</button></div>` : `<button class="btn danger" data-act="askClear">Borrar mi historial…</button>`}
  </div>
</section>`;
}

/* ───────── Barra de pestañas ─────────
   Plantar · Bosque · Yo, abajo, en la zona del pulgar. No aparece durante la sesión, en sus resultados ni en el paso 2. */
const TAB_OF = { c1: 'c1', forest: 'forest', sessions: 'forest', yo: 'yo', datos: 'yo', tags: 'yo', places: 'yo', journal: 'yo', exps: 'yo', remind: 'yo', sync: 'yo' };
function tabBar() {
  const cur = TAB_OF[ui.screen];
  if (!cur) return '';
  const t = (to, icon, label) => `<button class="tabbtn ${cur === to ? 'on' : ''}" data-act="go" data-arg="${to}"${cur === to ? ' aria-current="page"' : ''}>${icon}<span>${label}</span></button>`;
  return `<nav class="tabbar" aria-label="Secciones">${t('c1', I.tPlant, 'Plantar')}${t('forest', I.tForest, 'Bosque')}${t('yo', I.tMe, 'Yo')}</nav>`;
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
  <div class="row" style="gap:10px"><button class="iconbtn" data-act="go" data-arg="yo" aria-label="Volver a Yo">${I.back}</button><h1 class="h2">Editar etiquetas</h1></div>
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
  const xl = exps(); if (xl.some((x) => x.tag === from)) saveExps(xl.map((x) => (x.tag === from ? { ...x, tag: to } : x)));
  const a = read(K.active, null); if (a && a.sel.tag === from) write(K.active, { ...a, sel: { ...a.sel, tag: to } });
  const r = read(K.result, null); if (r && r.run && r.run.sel.tag === from) write(K.result, { ...r, run: { ...r.run, sel: { ...r.run.sel, tag: to } } });
  return changed;
}

/* ───────── Cambiar la etiqueta de una sesión ─────────
   Solo después de terminarla (nunca durante): al completarla o abandonarla, y luego desde el Bosque o la lista.
   No se cambian las sesiones de un experimento ni las importadas de Forest, y toda sesión lleva etiqueta.
   Al guardar, votos y pronóstico se recalculan solos (leen el historial) y la fila de la hoja se actualiza
   (su id sale de la hora de inicio, no de la etiqueta). */
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
function sessDay(d, now = new Date()) {
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (d.toDateString() === now.toDateString()) return 'Hoy';
  if (d.toDateString() === y.toDateString()) return 'Ayer';
  const w = DIAS[d.getDay()];
  return w[0].toUpperCase() + w.slice(1) + ' ' + d.getDate() + (d.getMonth() !== now.getMonth() || d.getFullYear() !== now.getFullYear() ? ' de ' + MESES[d.getMonth()] + (d.getFullYear() !== now.getFullYear() ? ' de ' + d.getFullYear() : '') : '');
}
const sessWhen = (x) => { const s = new Date(startOf(x)); return `${sessDay(s)} · ${hhmm(s)}–${hhmm(new Date(x.at))}`; };
const sessMin = (x) => Math.max(0, Math.round((x.elapsed || 0) / 60000));
function sessLock(x) {
  if (!x) return '';
  if (x.src === 'forest') return 'Viene de tu historial de Forest y conserva su etiqueta original.';
  if (x.exp) return 'Es parte de un experimento: su etiqueta no se cambia, para no alterar sus resultados.';
  return '';
}
const sessDot = (ok, z = 12) => `<span aria-hidden="true" class="sdot" style="width:${z}px;height:${z}px;border-radius:${ok ? '50%' : '3px'};background:${ok ? '#7DDB8B' : '#8C6B4F'}"></span>`;
// Línea «Etiqueta: X · Cambiar» de las pantallas de sesión completada y abandonada.
function sessTagLine() {
  const r = read(K.result, null), x = r && hist()[r.idx];
  if (!x || sessLock(x)) return '';
  return `<button class="stag" data-act="sessOpen" data-arg="${r.idx}" data-step="pick"><span>Etiqueta: <b>${esc(x.sel.tag || 'Sin etiqueta')}</b></span><span class="stag-cta">Cambiar</span></button>${sessBanner()}`;
}
function sessBanner() {
  const u = ui.sessUndo;
  if (!u) return '';
  return `<div class="banner sundo" role="status"><div class="grow">Esta sesión ahora es de <b>«${esc(u.to)}»</b>.</div><button class="btn link" data-act="sessUndo">Deshacer</button><button class="iconbtn" style="width:44px;height:44px;border:none;background:transparent" data-act="sessHideUndo" aria-label="Cerrar aviso">×</button></div>`;
}
function sessImpact(x, to) {
  const from = x.sel.tag, d0 = new Date(startOf(x)), m = d0.getMonth(), y = d0.getFullYear();
  const month = hist().filter((s) => { const d = new Date(startOf(s)); return d.getMonth() === m && d.getFullYear() === y; });
  const c = (t) => { const l = month.filter((s) => s.sel.tag === t); return { v: l.filter((s) => s.ok).length, n: l.length }; };
  const a = c(from), b = c(to), dv = x.ok ? 1 : 0, mes = MESES[m];
  const row = (t, before, after) => `<div class="str"><span>${esc(whoPhrase(t))}</span><span>${before}</span><span class="snew">${after}</span></div>`;
  return `<div class="card scard">
    <div class="simp"><div class="str sth"><span>${mes[0].toUpperCase() + mes.slice(1)}</span><span>antes</span><span>después</span></div>${row(from, a.v + '/' + a.n, (a.v - dv) + '/' + (a.n - 1))}${row(to, b.v + '/' + b.n, (b.v + dv) + '/' + (b.n + 1))}<span class="muted">Votos / sesiones.${x.ok ? ' El voto pasa con la sesión.' : ' Se secó: no era un voto y sigue sin serlo.'}</span></div>
    <div class="simp"><b>Pronóstico</b><span>Se recalcula el de «${esc(from)}» y el de «${esc(to)}».</span></div>
  </div>`;
}
function sessSheet() {
  const st = ui.sess, x = st && hist()[st.i];
  if (!x) return '';
  const grab = '<div class="sgrab" aria-hidden="true"></div>';
  if (st.step !== 'pick') {
    const xp = x.exp ? exps().find((e) => e.id === x.exp) : null;
    const rows = [...(x.exp ? [['Experimento', (xp ? xp.name : 'Ya no existe') + (EXP_CONDS[x.cond] ? ' · ' + EXP_CONDS[x.cond].name : '')]] : []), ['Duración planeada', x.sel.dur + ' min'], ['Lugar', x.sel.placeName || 'Sin ubicación'], ['Franja', x.sel.hour || '—'], ['Origen', x.src === 'forest' ? 'Importada de Forest' : 'Arraigo']];
    const lock = sessLock(x);
    return `<div class="sscrim" data-act="sessClose"></div><div class="ssheet" role="dialog" aria-modal="true" aria-labelledby="sessTitle">${grab}
  <div class="row" style="gap:12px">${sessDot(x.ok, 18)}<div class="col grow" style="gap:2px"><span class="muted" style="font-size:13px">${esc(sessWhen(x))}</span><span class="h2" id="sessTitle" style="font-size:20px">${x.ok ? `Vivió · ${sessMin(x)} min` : `Se secó a los ${sessMin(x)} min`}</span></div><button class="iconbtn" data-act="sessClose" aria-label="Cerrar">×</button></div>
  <div class="card scard"><div class="skv stagrow"><span>Etiqueta</span><b>${esc(x.sel.tag || 'Sin etiqueta')}</b></div>${rows.map(([k, v]) => `<div class="skv"><span>${k}</span><b>${esc(v)}</b></div>`).join('')}</div>
  ${lock ? `<div class="slock" role="note">${I.lock}<span>${lock}</span></div>` : '<button class="btn big" data-act="sessChange">Cambiar etiqueta</button>'}
</div>`;
  }
  const cur = x.sel.tag || null, pick = st.pick || cur, changed = !!pick && pick !== cur;
  const tags = allTags();
  if (st.pick && !tags.includes(st.pick)) tags.push(st.pick);
  const chips = tags.map((t) => `<button class="chip ${pick === t ? 'on' : ''}${cur === t && pick !== t ? ' scur' : ''}" data-act="sessPick" data-arg="${esc(t)}" aria-pressed="${pick === t}">${esc(t)}${cur === t ? ' · actual' : ''}</button>`).join('');
  return `<div class="sscrim" data-act="sessClose"></div><div class="ssheet" role="dialog" aria-modal="true" aria-labelledby="sessTitle">${grab}
  <div class="row" style="gap:12px"><button class="iconbtn" data-act="sessBack" aria-label="Volver al detalle">${I.back}</button><div class="col grow" style="gap:2px"><span class="h2" id="sessTitle" style="font-size:20px">Cambiar etiqueta</span><span class="muted" style="font-size:13px">${esc(sessWhen(x))} · ${x.ok ? 'vivió' : 'se secó'}</span></div></div>
  ${st.creating ? createRow('sessNewTag', 'Nombre de la nueva etiqueta', 'Ej.: Escribiendo') : `<div class="row" style="flex-wrap:wrap;gap:8px">${chips}<button class="chip add" data-act="sessCreate">+ Nueva etiqueta</button></div>`}
  ${changed ? sessImpact(x, pick) : `<div class="muted" style="font-size:13px">Elige la etiqueta correcta. Solo cambia esta sesión; las demás${cur ? ` de «${esc(cur)}»` : ''} quedan igual.</div>`}
  <div class="grid2"><button class="btn ghost" data-act="sessClose">Cancelar</button><button class="btn" data-act="sessSave"${changed ? '' : ' disabled'}>Guardar</button></div>
</div>`;
}
function screenSessions() {
  const h = hist(), now = new Date();
  const ph = h.map((x, i) => ({ x, i })).filter((o) => inPeriod(o.x.at, ui.per, now)).sort((a, b) => b.x.at - a.x.at);
  const lim = ui.sessLim || 60, shown = ph.slice(0, lim);
  const groups = [];
  shown.forEach((o) => { const d = new Date(startOf(o.x)), k = d.toDateString(); let g = groups[groups.length - 1]; if (!g || g.k !== k) groups.push((g = { k, d, rows: [] })); g.rows.push(o); });
  const title = ui.per === 'Día' ? 'Sesiones de hoy' : 'Sesiones de ' + periodName(ui.per, now);
  const sub = (x) => `${hhmm(new Date(startOf(x)))} · ${x.ok ? x.sel.dur + ' min' : 'se secó a los ' + sessMin(x) + ' min'} · ${esc(x.sel.placeName || 'Sin ubicación')}${x.src === 'forest' ? ' · Forest' : x.exp ? ' · experimento' : ''}`;
  const list = groups.map((g) => { const dn = sessDay(g.d, now); return `<h2 class="sday">${dn}${dn === 'Hoy' || dn === 'Ayer' ? ' · ' + DIAS[g.d.getDay()] + ' ' + g.d.getDate() : ''}</h2><div class="card slist">${g.rows.map((o) => `<button class="srow" data-act="sessOpen" data-arg="${o.i}">${sessDot(o.x.ok)}<span class="col grow" style="gap:1px;min-width:0"><span class="t">${esc(o.x.sel.tag || 'Sin etiqueta')}</span><span class="s">${sub(o.x)}</span></span>${I.chev}</button>`).join('')}</div>`; }).join('');
  return `<section class="screen">
  <div class="row" style="gap:10px"><button class="iconbtn" data-act="go" data-arg="forest" aria-label="Volver al Bosque">${I.back}</button><h1 class="h2">${esc(title)}</h1></div>
  ${sessBanner()}
  <div class="tabs">${['Día', 'Mes', 'Año'].map((p) => `<button class="tab ${ui.per === p ? 'on' : ''}" data-act="per" data-arg="${p}" aria-pressed="${ui.per === p}">${p}</button>`).join('')}</div>
  <div class="muted" style="font-size:13px">${ph.length ? `${ph.length.toLocaleString('es-CO')} ${ph.length === 1 ? 'sesión' : 'sesiones'}, de la más reciente a la más antigua. Toca una para ver su detalle o cambiar su etiqueta.` : 'Aún no hay sesiones en este período.'}</div>
  ${list}
  ${ph.length > lim ? `<button class="btn ghost" data-act="sessMore">Ver ${Math.min(120, ph.length - lim).toLocaleString('es-CO')} más</button>` : ''}
</section>`;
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
  <div class="row" style="gap:10px"><button class="iconbtn" data-act="go" data-arg="yo" aria-label="Volver a Yo">${I.back}</button><h1 class="h2">Lugares</h1></div>
  ${ui.notice ? `<div class="banner" role="status"><div class="grow">${ui.notice}</div><button class="iconbtn" style="width:44px;height:44px;border:none;background:transparent" data-act="hideNotice" aria-label="Cerrar aviso">×</button></div>` : ''}
  <div class="muted" style="font-size:13px;line-height:1.5">Arraigo reconoce cada lugar por GPS en un radio de ${RADIUS}\u00A0m. «Fijar aquí» guarda tu ubicación actual para ese lugar; «Quitar ubicación» hace que deje de reconocerse solo.</div>
  <div class="row" style="gap:10px"><div class="muted grow">${gpsLine}</div><button class="btn ghost" style="flex-shrink:0" data-act="relocate">Volver a detectar</button></div>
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
const BACKUP_SKIP = new Set([K.sync, K.syncSigs, K.active, K.expPend]);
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
/* Antes de restaurar se revisa cada sesión de la copia. Restaurar reemplaza lo que hay en el teléfono: una fila dañada
   dejaría la app sin abrir y, además, se perdería el historial actual. Si algo falla, no se toca nada. */
const FROM_OK = new Set(['E', 'F', 'R']);
const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
function rowProblem(h) {
  if (!isObj(h)) return 'no es una sesión';
  if (!isObj(h.sel)) return 'le faltan la etiqueta, la duración y el lugar';
  if (!Number.isFinite(h.at)) return 'la hora en que terminó no es válida';
  if (typeof h.ok !== 'boolean') return 'no dice si se completó';
  if (h.from != null && !FROM_OK.has(h.from)) return 'el estado de partida no es E, F ni R';
  if (h.sel.dur != null && !(Number.isFinite(h.sel.dur) && h.sel.dur > 0)) return 'la duración no es un número de minutos';
  return null;
}
// Devuelve null si la copia se puede restaurar, o el motivo para no hacerlo.
function backupProblem(obj) {
  if (!isObj(obj) || obj.app !== 'arraigo' || !isObj(obj.data)) return 'Ese archivo no es una copia de Arraigo.';
  const parsed = (k) => { const s = obj.data[k]; if (s === undefined) return { none: true }; if (typeof s !== 'string') return { bad: true }; try { return { v: JSON.parse(s) }; } catch (e) { return { bad: true }; } };
  const h = parsed(K.hist);
  if (h.bad || (!h.none && !Array.isArray(h.v))) return 'El historial de esta copia está dañado. No la restauré: tu historial sigue igual.';
  const rows = h.none ? [] : h.v, bad = [];
  rows.forEach((r, i) => { const why = rowProblem(r); if (why) bad.push([i + 1, why]); });
  if (bad.length) return `Esta copia tiene ${bad.length.toLocaleString('es-CO')} ${bad.length === 1 ? 'sesión dañada' : 'sesiones dañadas'} (la n.º ${bad[0][0].toLocaleString('es-CO')}: ${bad[0][1]}). No la restauré: tu historial sigue igual.`;
  for (const [k, want] of [[K.cfg, isObj], [K.settings, isObj], [K.places, Array.isArray]]) {
    const p = parsed(k);
    if (p.bad || (!p.none && !want(p.v))) return 'Los ajustes de esta copia están dañados. No la restauré: tu historial sigue igual.';
  }
  return null;
}
function importBackupText(text) {
  let obj;
  try { obj = JSON.parse(text); } catch (e) { obj = null; }
  const problem = backupProblem(obj);
  if (problem) { ui.restore = null; ui.notice = esc(problem); go('c1'); return; }
  const n = obj.data[K.hist] === undefined ? 0 : JSON.parse(obj.data[K.hist]).length;
  const m = hist().length, when = obj.at ? new Date(obj.at).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' }) : 'sin fecha';
  ui.restore = obj;
  ui.notice = `La copia del ${esc(when)} tiene <b>${n.toLocaleString('es-CO')}</b> ${n === 1 ? 'sesión' : 'sesiones'}. Si la restauras, reemplaza el historial de este teléfono (${m.toLocaleString('es-CO')} ${m === 1 ? 'sesión' : 'sesiones'}) y tus ajustes. La conexión con tu hoja de Google se mantiene.<div class="grid2" style="margin-top:10px"><button class="btn ghost" data-act="hideNotice">Cancelar</button><button class="btn" data-act="restoreBackup">Restaurar</button></div>`;
  go('c1');
}
function restoreBackup(obj) {
  // Se vuelve a revisar justo antes de borrar: nada se borra si la copia no se puede restaurar.
  const problem = backupProblem(obj);
  if (problem) { ui.restore = null; ui.notice = esc(problem); render(); return; }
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
// Las sesiones del widget conservan su id («w…») para actualizar su propia fila en la hoja en vez de duplicarla.
const syncId = (h) => (h.src === 'widget' && h.wid ? h.wid : (h.src === 'forest' ? 'f' : 'a') + Math.round(startOf(h)));
function syncRow(h) {
  return {
    id: syncId(h), start: Math.round(startOf(h)), end: h.at,
    tag: h.sel.tag || '', plan: h.sel.dur || '', real: Math.round((h.elapsed || 0) / 60000), ok: !!h.ok,
    src: h.src || 'arraigo', sp: h.sel.sp || '', place: h.sel.placeName || h.sel.place || '', band: h.sel.hour || '',
    from: h.from || '', reason: h.reason || '', feel: h.feel || '', paused: !!h.paused,
    deep: h.src === 'forest' ? '' : h.deep !== false ? 'sí' : 'no', note: h.note || '',
    // Solo las sesiones de un experimento llevan estos campos: así las demás conservan su firma y no se reenvían.
    ...(h.exp ? { exp: (exps().find((x) => x.id === h.exp) || { name: h.exp }).name, cond: (EXP_CONDS[h.cond] || { name: h.cond || '' }).name } : {})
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
/* ───────── Sesiones del widget de iPhone ─────────
   El widget escribe en la pestaña «Widget» (buzón sin clave). Al abrir la app, el receptor (con la clave de la URL
   guardada) devuelve solo las sesiones TERMINADAS, «completada» o «abandonada», recibidas después de la última lectura.
   Se suman al historial una sola vez (por su id «w…»): entran al Bosque, a los votos y al motor, con el estado de
   partida reconstruido. Las sesiones en curso no se traen. */
const WIDGET_ID = /^w\d{13}$/, WIDGET_EVERY = 60000;
let widgetPulling = false, widgetPulledAt = 0;
function widgetEntry(r) {
  const start = Number(r.start), end = Number(r.end), name = String(r.place || '').trim();
  return {
    at: end, start, from: null, ok: r.state ? r.state === 'completada' : !!r.ok, elapsed: Math.max(0, end - start), src: 'widget', wid: String(r.id),
    sel: { tag: String(r.tag || '').trim() || null, dur: Number(r.plan) || Math.max(1, Math.round((end - start) / 60000)), place: placeNames().includes(name) ? name : null, placeName: name || 'Sin ubicación', hour: band(new Date(start)) },
    ...(r.reason ? { reason: String(r.reason) } : {})
  };
}
// Suma al historial las filas nuevas del widget; devuelve cuántas entraron.
function mergeWidget(rows) {
  const current = hist(), have = new Set(current.filter((h) => h.wid).map((h) => h.wid));
  const fresh = (Array.isArray(rows) ? rows : [])
    .filter((r) => r && WIDGET_ID.test(String(r.id)) && !have.has(String(r.id)) && (r.state ? ['completada', 'abandonada'].includes(r.state) : true)
      && Number(r.start) > 0 && Number(r.end) >= Number(r.start))
    .filter((r, i, a) => a.findIndex((x) => String(x.id) === String(r.id)) === i)
    .map(widgetEntry);
  if (!fresh.length) return 0;
  const merged = recomputeFrom([...current, ...fresh].sort((a, b) => startOf(a) - startOf(b)));
  write(K.hist, merged);
  // Si una sesión del widget es la más reciente, la próxima sesión de la app parte de su resultado.
  const lastE = merged[merged.length - 1], prevLast = read(K.last, null);
  if (lastE && lastE.src === 'widget' && (!prevLast || lastE.at > prevLast.at)) write(K.last, { state: lastE.ok ? 'E' : 'F', at: lastE.at });
  fixTag();
  return fresh.length;
}
async function pullWidget(force) {
  const s = syncCfg();
  if (!s || widgetPulling || !navigator.onLine || (!force && Date.now() - widgetPulledAt < WIDGET_EVERY)) return 0;
  widgetPulling = true; widgetPulledAt = Date.now();
  try {
    const u = new URL(s.url); u.searchParams.set('leer', 'widget'); u.searchParams.set('desde', String(s.widgetAt || 0));
    const res = await fetch(u.href, { redirect: 'follow' });
    let j; try { j = await res.json(); } catch (e) { throw new Error('El receptor no devolvió las sesiones del widget.'); }
    if (!j || !j.ok || !Array.isArray(j.rows)) throw new Error(j && j.ok === false ? 'La clave de la URL no coincide con la del receptor.' : 'Respuesta inválida del receptor.');
    const n = mergeWidget(j.rows);
    write(K.sync, { ...syncCfg(), widgetAt: Math.max(s.widgetAt || 0, Number(j.hasta) || 0), widgetPull: Date.now(), widgetAdded: n, widgetError: null });
    if (n) { ui.notice = `Sumé <b>${n.toLocaleString('es-CO')}</b> ${n === 1 ? 'sesión del widget' : 'sesiones del widget'} a tu historial.`; render(); }
    return n;
  } catch (e) {
    const c = syncCfg(); if (c) write(K.sync, { ...c, widgetError: e.message || String(e), widgetPull: Date.now() });
    return 0;
  } finally { widgetPulling = false; }
}
const fmtWhen = (t) => new Date(t).toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
function screenSync() {
  const s = syncCfg(), pend = s ? pendingRows().length : 0;
  const status = !s ? '' : syncing ? 'Enviando sesiones…'
    : s.lastError ? `<span style="color:var(--ko)">${esc(s.lastError)}</span>`
    : s.lastAt ? `Última sincronización: ${fmtWhen(s.lastAt)}${s.lastAdded || s.lastUpdated ? ` · ${(s.lastAdded || 0).toLocaleString('es-CO')} nuevas, ${(s.lastUpdated || 0).toLocaleString('es-CO')} actualizadas` : ''}.` : 'Aún no se ha enviado nada.';
  return `<section class="screen">
  <div class="row" style="gap:10px"><button class="iconbtn" data-act="go" data-arg="datos" aria-label="Volver a Datos y copias">${I.back}</button><h1 class="h2">Sincronizar con Google Drive</h1></div>
  <div class="muted" style="font-size:13px;line-height:1.5">Arraigo envía cada sesión (las tuyas y las importadas de Forest) a tu hoja «Arraigo — historial de sesiones» en Google Drive. Así queda un respaldo y Claude puede leerla en tus revisiones mensuales. Sin internet, las sesiones esperan y se envían al volver la conexión. Si cambias una etiqueta, el chequeo o el motivo, la fila se actualiza.</div>
  ${s ? `<div class="card" style="gap:10px">
      <div class="row" style="gap:8px"><span class="dot" style="background:${s.lastError ? 'var(--ko)' : '#7DDB8B'}"></span><strong style="font-size:15px">${s.lastError ? 'Conectada, con error' : 'Conectada'}</strong></div>
      <div class="muted" style="font-size:13px;line-height:1.45">${status}</div>
      <div class="muted" style="font-size:13px">${pend ? `${pend.toLocaleString('es-CO')} ${pend === 1 ? 'sesión pendiente' : 'sesiones pendientes'} de enviar.` : 'Todo tu historial está en la hoja.'}</div>
      <div class="muted" style="font-size:13px">${s.widgetError ? `<span style="color:var(--ko)">Widget: ${esc(s.widgetError)}</span>` : s.widgetPull ? `Widget: revisado ${fmtWhen(s.widgetPull)}${s.widgetAdded ? ` · ${s.widgetAdded.toLocaleString('es-CO')} ${s.widgetAdded === 1 ? 'sesión nueva' : 'sesiones nuevas'}` : ''}.` : 'Widget: aún no se ha revisado.'}</div>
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
  else if (ui.screen === 'noise' && ui.noiseLive && on) Sonido.setPlaying(true);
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
    ${noiseCard(st)}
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

/* ───────── Alerta de lugar recurrente ─────────
   Con Arraigo abierta en Configurar sesión, si el GPS te ubica en un lugar guardado (con ubicación fijada), aparece
   una alerta: qué identidad sueles votar allí, el pronóstico y un botón para plantar ya. iOS no deja usar el GPS
   con la app cerrada, así que la alerta solo existe con la app en pantalla. «Ahora no» o plantar la silencian
   4 horas en ese lugar. VoiceOver la anuncia una vez. */
const GEO_KEY = 'arraigo.geoAlert', GEO_QUIET = 4 * 3600e3;
function placeAlert() {
  if (ui.screen !== 'c1' && ui.screen !== 'c2') return null;
  if (read(K.active, null)) return null;
  const m = gpsMatch();
  if (!m) return null;
  const q = read(GEO_KEY, null);
  if (q && q.place === m.name && Date.now() - q.at < GEO_QUIET) return null;
  const h = hist(), cnt = {};
  h.forEach((x) => { if (x.ok && x.sel.place === m.name && x.sel.tag) cnt[x.sel.tag] = (cnt[x.sel.tag] || 0) + 1; });
  const top = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0] || null;
  const tag = top || (cfg.tag && allTags().includes(cfg.tag) ? cfg.tag : null);
  const P = AR.forecast({ tag, dur: cfg.dur, place: m.name, hour: band(new Date()) }, startState(), h).P;
  return { place: m.name, tag, usual: !!top, n: top ? cnt[top] : 0, pct: pct(P) };
}
function placeAlertText(pa) {
  const v = pa.tag && AR.verbOf(pa.tag);
  const usual = pa.usual ? `Aquí has sido alguien que ${v || pa.tag} ${pa.n === 1 ? 'una vez' : pa.n.toLocaleString('es-CO') + ' veces'}. ` : '';
  return pa.pct >= TH ? `${usual}Pronóstico${pa.tag ? ' para ' + pa.tag : ''}: ${pc(pa.pct)} de éxito.` : `${usual}Sesión difícil${pa.tag ? ' para ' + pa.tag : ''}: prepárala con un plan antes de plantar.`;
}
function geoBanner() {
  const pa = placeAlert();
  if (!pa) return '';
  return `<div class="card" style="gap:12px;border-color:var(--ok)">
    <div class="row" style="gap:10px;align-items:flex-start">${I.pin}<div class="col grow" style="gap:4px"><span style="font-size:15px;font-weight:600">Estás en ${esc(pa.place)}</span><span style="font-size:14px;line-height:1.45;color:var(--tx2)">${esc(placeAlertText(pa))}</span></div></div>
    <div class="grid2"><button class="btn ghost" data-act="geoLater">Ahora no</button>${pa.tag ? `<button class="btn" data-act="geoPlant">Plantar · ${esc(AR.bare(pa.tag) || pa.tag)}</button>` : `<button class="btn" data-act="go" data-arg="c1">Elegir etiqueta</button>`}</div>
  </div>`;
}
let geoSaid = null;
function announcePlace() {
  const pa = placeAlert();
  if (!pa) { geoSaid = null; return; }
  if (geoSaid === pa.place) return;
  geoSaid = pa.place;
  anuncio.textContent = `Estás en ${pa.place}. ${placeAlertText(pa)}`;
}
// Mientras Configurar sesión está en pantalla, vuelve a mirar el GPS cada 2 minutos y solo redibuja si cambió el lugar.
function watchPlace() {
  if (document.visibilityState !== 'visible' || (ui.screen !== 'c1' && ui.screen !== 'c2') || read(K.active, null) || !('geolocation' in navigator)) return;
  const before = (gpsMatch() || {}).name || null;
  navigator.geolocation.getCurrentPosition((p) => {
    Object.assign(gps, { status: 'ok', lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy, at: Date.now() });
    if (((gpsMatch() || {}).name || null) !== before) render();
  }, () => {}, { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
}

/* ───────── Recordatorios en el Calendario (.ics) ─────────
   Arraigo propone un recordatorio semanal por etiqueta a partir de tu historial (la franja con más éxito, la hora
   en que sueles empezar en ella, tus días y tu duración habitual), tú lo ajustas y descargas un archivo .ics. El
   Calendario del iPhone guarda los eventos y su alarma: avisa aunque Arraigo esté cerrada y sin internet. No usa
   notificaciones del navegador ni pide permisos. */
const REM_DAYS = [['MO', 'L', 'lunes'], ['TU', 'M', 'martes'], ['WE', 'X', 'miércoles'], ['TH', 'J', 'jueves'], ['FR', 'V', 'viernes'], ['SA', 'S', 'sábado'], ['SU', 'D', 'domingo']];
const REM_DURS = [10, 15, 20, 25, 30, 45, 60, 75, 90, 120];
const REM_ALARMS = [[-1, 'Sin alarma'], [0, 'A la hora'], [5, '5 min antes'], [10, '10 min antes'], [15, '15 min antes'], [30, '30 min antes']];
const BAND_TIME = { Madrugada: '04:30', 'Mañana': '07:00', Tarde: '15:00', Noche: '19:00' };
const weekIdx = (d) => (d.getDay() + 6) % 7;
const minToHm = (m) => String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : null; };
function remindProposal() {
  const all = hist().filter((x) => x.sel && x.sel.tag), recent = all.filter((x) => x.at > Date.now() - 180 * 864e5);
  const h = recent.length >= 20 ? recent : all, by = {};
  h.forEach((x) => { (by[x.sel.tag] = by[x.sel.tag] || []).push(x); });
  const okN = (t) => by[t].filter((x) => x.ok).length;
  const tags = Object.keys(by).filter((t) => okN(t) > 0).sort((a, b) => okN(b) - okN(a)).slice(0, 6);
  if (!tags.length) return [{ tag: cfg.tag || allTags()[0] || 'Estudiando', on: true, days: [0, 1, 2, 3, 4], time: '07:00', dur: cfg.dur || 25, why: 'Aún no hay historial: propuesta inicial' }];
  return tags.map((tag, i) => {
    const xs = by[tag], ok = xs.filter((x) => x.ok), bands = {};
    xs.forEach((x) => { const r = (bands[band(new Date(startOf(x)))] = bands[band(new Date(startOf(x)))] || [0, 0]); r[0] += x.ok ? 1 : 0; r[1] += 1; });
    const ent = Object.entries(bands), pool = ent.some(([, r]) => r[1] >= 3) ? ent.filter(([, r]) => r[1] >= 3) : ent;
    const sm = (r) => (r[0] + 1) / (r[1] + 2);
    const [best, br] = pool.sort((a, b) => sm(b[1]) - sm(a[1]) || b[1][1] - a[1][1])[0];
    const mins = ok.filter((x) => band(new Date(startOf(x))) === best).map((x) => { const d = new Date(startOf(x)); return d.getHours() * 60 + d.getMinutes(); });
    const m = median(mins), time = m == null ? BAND_TIME[best] : minToHm(Math.floor(m / 15) * 15);
    const cnt = Array(7).fill(0);
    ok.forEach((x) => { cnt[weekIdx(new Date(startOf(x)))] += 1; });
    const thr = Math.max(1, Math.ceil(ok.length * 0.08));
    const days = cnt.map((c, d) => (c >= thr ? d : -1)).filter((d) => d >= 0);
    const dm = median(ok.map((x) => x.sel.dur).filter(Boolean)), dur = dm ? REM_DURS.reduce((a, b) => (Math.abs(b - dm) < Math.abs(a - dm) ? b : a)) : cfg.dur || 25;
    return { tag, on: i < 3, days: days.length ? days : [0, 1, 2, 3, 4], time, dur, why: `Mejor franja: ${best} · ${pc(Math.round((100 * br[0]) / br[1]))} de éxito en ${br[1].toLocaleString('es-CO')} ${br[1] === 1 ? 'sesión' : 'sesiones'}` };
  });
}
const remList = () => (Array.isArray(cfg.reminders) && cfg.reminders.length ? cfg.reminders : remindProposal());
const remAlarm = () => (cfg.remAlarm == null ? 10 : cfg.remAlarm);
function remEdit(fn) { const l = remList().map((r) => ({ ...r, days: [...r.days] })); fn(l); ui.remMsg = ''; saveCfg({ reminders: l }); render(); }
const icsEsc = (s) => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
// Las líneas de un .ics no pasan de 75 bytes (UTF-8); las más largas siguen en la línea siguiente tras un espacio.
const u8len = (ch) => { const c = ch.codePointAt(0); return c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4; };
function icsFold(line) {
  if ([...line].reduce((a, ch) => a + u8len(ch), 0) <= 75) return line;
  const out = [];
  let cur = '', n = 0, lim = 75;
  for (const ch of line) { const b = u8len(ch); if (n + b > lim) { out.push(cur); cur = ch; n = b; lim = 74; } else { cur += ch; n += b; } }
  out.push(cur);
  return out.join('\r\n ');
}
function buildIcs(list, alarm, now = new Date()) {
  const p2 = (n) => String(n).padStart(2, '0');
  const loc = (d) => d.getFullYear() + p2(d.getMonth() + 1) + p2(d.getDate()) + 'T' + p2(d.getHours()) + p2(d.getMinutes()) + '00';
  const utc = (d) => d.getUTCFullYear() + p2(d.getUTCMonth() + 1) + p2(d.getUTCDate()) + 'T' + p2(d.getUTCHours()) + p2(d.getUTCMinutes()) + p2(d.getUTCSeconds()) + 'Z';
  const slug = (t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'sesion';
  const out = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Arraigo//Recordatorios//ES', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:Arraigo'];
  list.filter((r) => r.on && r.days.length).forEach((r) => {
    const [hh, mm] = r.time.split(':').map(Number);
    let first = null;
    for (let k = 0; k <= 7 && !first; k++) { const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + k, hh, mm); if (r.days.includes(weekIdx(d)) && d > now) first = d; }
    const v = AR.verbOf(r.tag), who = v ? 'alguien que ' + v : r.tag;
    out.push('BEGIN:VEVENT', 'UID:arraigo-' + slug(r.tag) + '@arraigo.app', 'DTSTAMP:' + utc(now), 'DTSTART:' + loc(first), 'DURATION:PT' + r.dur + 'M',
      'RRULE:FREQ=WEEKLY;BYDAY=' + [...r.days].sort((a, b) => a - b).map((d) => REM_DAYS[d][0]).join(','),
      'SUMMARY:' + icsEsc('Arraigo · ' + who), 'DESCRIPTION:' + icsEsc(`Sesión de ${r.tag}, ${r.dur} min. Tú decides quién eres: abre Arraigo y planta tu árbol.`),
      'URL:' + location.origin + location.pathname);
    if (alarm >= 0) out.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsEsc('Arraigo · ' + r.tag), 'TRIGGER:' + (alarm ? '-PT' + alarm + 'M' : 'PT0M'), 'END:VALARM');
    out.push('END:VEVENT');
  });
  out.push('END:VCALENDAR');
  return out.map(icsFold).join('\r\n') + '\r\n';
}
function remFile() {
  const n = remList().filter((r) => r.on && r.days.length).length;
  if (!n) { ui.remMsg = 'Activa al menos un recordatorio con un día de la semana.'; render(); return null; }
  return { n, file: new File([buildIcs(remList(), remAlarm())], 'arraigo-recordatorios.ics', { type: 'text/calendar' }) };
}
const remDoneMsg = (n) => `Listo: ${n} ${n === 1 ? 'recordatorio semanal' : 'recordatorios semanales'}. Abre el archivo y toca «Agregar todo»; si descargas otra versión, borra antes los eventos «Arraigo» del Calendario para no duplicarlos.`;
function downloadIcs() {
  const r = remFile();
  if (!r) return;
  const url = URL.createObjectURL(r.file), a = document.createElement('a');
  a.href = url; a.download = r.file.name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  ui.remMsg = remDoneMsg(r.n); render();
}
async function shareIcs() {
  const r = remFile();
  if (!r) return;
  try { await navigator.share({ files: [r.file], title: 'Recordatorios de Arraigo' }); ui.remMsg = remDoneMsg(r.n); }
  catch (e) { if (e && e.name === 'AbortError') return; ui.remMsg = 'No pude abrir Compartir. Usa «Descargar para el Calendario».'; }
  render();
}
function screenRemind() {
  const list = remList(), custom = Array.isArray(cfg.reminders) && cfg.reminders.length, alarm = remAlarm();
  const f = typeof File !== 'undefined' ? new File(['x'], 'a.ics', { type: 'text/calendar' }) : null;
  const canShareIcs = !!(f && navigator.canShare && navigator.share && navigator.canShare({ files: [f] }));
  const rows = list.map((r, i) => `<div class="card" style="gap:12px">
    <div class="row" style="justify-content:space-between;gap:12px">
      <div class="col" style="gap:2px;min-width:0"><span id="remL${i}" style="font-size:15px;font-weight:600">${esc(r.tag)}</span><span class="muted" style="font-size:12px">${esc(r.why || 'Ajustado por ti')}</span></div>
      <button class="switch ${r.on ? 'on' : ''}" data-act="remToggle" data-arg="${i}" role="switch" aria-checked="${r.on}" aria-labelledby="remL${i}"><span></span></button>
    </div>
    ${r.on ? `<div class="row" role="group" aria-label="Días de ${esc(r.tag)}" style="gap:6px;justify-content:space-between">${REM_DAYS.map(([, s, n], d) => `<button class="chip ${r.days.includes(d) ? 'on' : ''}" style="min-width:40px;padding:0;flex:1" data-act="remDay" data-arg="${i}:${d}" aria-pressed="${r.days.includes(d)}" aria-label="${n}">${s}</button>`).join('')}</div>
    <div class="grid2">
      <label class="col" style="gap:4px"><span class="label">Hora</span><input class="input" type="time" id="remTime${i}" data-rem="${i}" value="${esc(r.time)}" style="border-radius:14px"></label>
      <label class="col" style="gap:4px"><span class="label">Duración</span><select class="input" id="remDur${i}" data-rem="${i}" style="border-radius:14px">${REM_DURS.map((m) => `<option value="${m}"${m === r.dur ? ' selected' : ''}>${m} min</option>`).join('')}</select></label>
    </div>` : ''}
  </div>`).join('');
  return `<section class="screen" style="gap:14px">
  <div class="row" style="gap:10px"><button class="iconbtn" data-act="go" data-arg="yo" aria-label="Volver a Yo">${I.back}</button><h1 class="h2">Recordatorios en el Calendario</h1></div>
  <div class="muted" style="font-size:13px;line-height:1.5">Un evento semanal por etiqueta, con alarma. El Calendario del iPhone te avisa aunque Arraigo esté cerrada y sin internet. ${custom ? 'Estos son tus ajustes.' : 'Propuesta a partir de tu historial: ajústala antes de descargar.'}</div>
  ${rows}
  <label class="row" style="justify-content:space-between;gap:12px"><span class="label">Alarma</span><select class="input" id="remAlarm" style="flex:0 1 200px;border-radius:14px">${REM_ALARMS.map(([v, t]) => `<option value="${v}"${v === alarm ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
  ${ui.remMsg ? `<div class="banner" role="status">${esc(ui.remMsg)}</div>` : ''}
  <div class="col cta" style="gap:10px">
    <button class="btn big" data-act="downloadIcs">Descargar para el Calendario</button>
    ${canShareIcs ? '<button class="btn big ghost" data-act="shareIcs">Compartir el archivo…</button>' : ''}
    ${custom ? '<button class="btn link" style="color:var(--tx2)" data-act="remReset">Volver a la propuesta de mi historial</button>' : ''}
  </div>
</section>`;
}

/* ───────── Experimentos ─────────
   Un experimento compara condiciones (Visualizar, Si–entonces, Control) en una sola etiqueta. La app asigna la
   condición —por semanas alternas o al azar en cada sesión— para que tu preferencia no sesgue el resultado.
   Cada sesión guarda exp (id del experimento) y cond. Las condiciones no se cambian a mitad: para probar otra cosa,
   cierra el experimento y crea otro. Un solo experimento activo por etiqueta. */
const EXP_CONDS = {
  vis: { name: 'Visualizar', how: 'antes de plantar, vives 30 s la escena desde dentro, como si ya fueras esa persona.' },
  obs: { name: 'Diapositiva + obstáculo', how: 'antes de plantar, vives 20 s la escena desde dentro, nombras un obstáculo probable y escribes cómo lo atraviesas.' },
  plan: { name: 'Si–entonces', how: 'antes de plantar, escribes tu plan: «Si es…, entonces…».' },
  ctl: { name: 'Control', how: 'plantas como siempre; esta condición es la referencia.' }
};
const EXP_KEYS = ['vis', 'obs', 'plan', 'ctl'];
const EXP_LAWS = ['Atracción', 'Atención selectiva', 'Promedios', 'Pareto', 'Sentido común'];
// Piezas del ciclo (Apéndice B de «El Arquitecto de la Realidad») para anotar ajustes.
const EXP_PIECES = ['Señal', 'Anhelo', 'Respuesta', 'Recompensa', 'Importancia', 'Identidad', 'Otro'];
const EXP_MIN = 30, VIS_S = { vis: 30, obs: 20 };
const exps = () => read(K.exps, []);
const saveExps = (list) => write(K.exps, list);
const expFor = (tag) => (tag && exps().find((x) => x.status === 'active' && x.tag === tag)) || null;
const mondayOf = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - weekIdx(d)); return d.getTime(); };
const expWeek = (x, now = Date.now()) => Math.max(0, Math.round((mondayOf(now) - mondayOf(x.start)) / (7 * 864e5)));
const expPlanOk = (s) => String(s || '').trim().length >= 8;
const expHasVis = (k) => k === 'vis' || k === 'obs';
const expHasPlan = (k) => k === 'plan' || k === 'obs';
// ¿Falta la visualización antes de plantar? (para el texto del botón «Visualizar y plantar»)
const expNeedsVis = (tag) => { const x = expFor(tag), v = x && expPending(x); return !!(v && expHasVis(v.cond) && !v.vis); };
// Condición pendiente: se guarda hasta que una sesión del experimento se registre, así cancelar o cerrar la app
// no vuelve a sortearla (no se puede «repetir el dado» hasta que salga la condición que prefieres).
function expPending(x, now = Date.now()) {
  let p = read(K.expPend, null);
  const wk = x.assign === 'week' ? x.conds[expWeek(x, now) % x.conds.length] : null;
  if (!p || p.exp !== x.id || !x.conds.includes(p.cond) || (wk && p.cond !== wk)) {
    p = { exp: x.id, cond: wk || x.conds[Math.floor(Math.random() * x.conds.length)], plan: '', vis: false };
    write(K.expPend, p);
  }
  return p;
}
const expPatch = (patch) => { const p = read(K.expPend, null); if (p) write(K.expPend, { ...p, ...patch }); };
// Antes de plantar se cumple lo que pide la condición. Devuelve true si ya se puede plantar.
// Diapositiva + obstáculo sigue el orden del capítulo 10: primero la escena, después el obstáculo y su plan.
function expReady(tag) {
  const x = expFor(tag);
  if (!x) return true;
  const p = expPending(x);
  if (expHasVis(p.cond) && !p.vis) { startVis(p.cond); go('vis'); return false; }
  if (p.cond === 'obs' && !expPlanOk(p.plan)) { if (ui.screen !== 'vis') go('vis'); ui.expErr = 'Escribe el obstáculo y cómo lo atraviesas para plantar.'; render(); return false; }
  if (p.cond === 'plan' && !expPlanOk(p.plan)) { if (ui.screen !== 'c2') go('c2'); ui.expErr = 'Escribe tu plan «Si es…, entonces…» para plantar.'; render(); return false; }
  return true;
}
let visTimer = null;
function startVis(cond) {
  clearInterval(visTimer);
  ui.visEnd = Date.now() + (VIS_S[cond] || 30) * 1000;
  visTimer = setInterval(() => {
    if (ui.screen !== 'vis') { clearInterval(visTimer); return; }
    const left = Math.max(0, Math.ceil((ui.visEnd - Date.now()) / 1000)), n = document.getElementById('visN');
    if (n) n.textContent = left;
    if (left <= 0) { clearInterval(visTimer); expPatch({ vis: true }); render(); }
  }, 250);
}
function expStats(x, h = hist()) {
  const out = {};
  x.conds.forEach((k) => { out[k] = { n: 0, ok: 0 }; });
  h.forEach((s) => { if (s.exp === x.id && out[s.cond]) { out[s.cond].n += 1; if (s.ok) out[s.cond].ok += 1; } });
  return out;
}
const expWhen = (x) => (x.assign === 'week' ? 'Condición de esta semana' : 'Condición asignada al azar');
const PLAN_PH = 'Si son las 5:00 y estoy en la biblioteca, entonces abro el libro.';
function expCard(tag) {
  const x = expFor(tag);
  if (!x) return '';
  const p = expPending(x), C = EXP_CONDS[p.cond];
  return `<div class="card" style="gap:8px;border-color:var(--line2)">
    <div class="row" style="justify-content:space-between;gap:8px"><span class="label ell">Experimento · ${esc(x.name)}</span><span class="pill ok-outline">${esc(C.name)}</span></div>
    <div style="font-size:13px;line-height:1.45;color:var(--tx2)">${expWhen(x)}: ${esc(C.how)}</div>
    ${p.cond === 'plan' ? `<textarea class="input" id="expPlan" rows="2" maxlength="200" aria-label="Mi plan si–entonces" placeholder="${PLAN_PH}">${esc(p.plan || '')}</textarea>` : ''}
    ${expHasVis(p.cond) ? `<div class="muted">${p.vis === true ? 'Escena hecha.' : `Al tocar Plantar empiezan los ${VIS_S[p.cond]} s de la escena.`}</div>` : ''}
    ${ui.expErr && ui.screen === 'c2' ? `<div role="alert" style="font-size:13px;color:var(--ko)">${esc(ui.expErr)}</div>` : ''}
  </div>`;
}
/* Visualizar y Diapositiva + obstáculo. La escena se vive desde dentro y con los sentidos (cap. 10): no es la
   postal de la victoria, sino estar ya en plena sesión siendo esa persona. */
function screenVis() {
  const c = context(), x = expFor(c.tag);
  if (!x) return screenC2();
  const p = expPending(x), obs = p.cond === 'obs', sceneDone = !!p.vis, v = c.tag && AR.verbOf(c.tag);
  const secs = VIS_S[p.cond] || 30, left = ui.visEnd ? Math.max(0, Math.ceil((ui.visEnd - Date.now()) / 1000)) : secs;
  const who = `<span style="color:var(--ok);font-weight:600">${esc(v || AR.bare(c.tag) || c.tag)}</span>`;
  const scene = `Entra en la escena: estás en plena sesión y ya eres alguien que ${who}. Desde dentro: ¿qué ves? ¿Qué oyes? ¿Cómo se siente tu cuerpo mientras avanzas con calma?`;
  const title = !sceneDone ? 'Vive la escena' : obs ? 'El obstáculo' : 'Listo';
  const body = !sceneDone ? scene : obs ? '¿Qué podría hacerte abandonar esta sesión? Escríbelo y decide cómo lo atraviesas.' : 'Ahora planta y hazlo realidad.';
  return `<section class="screen" style="align-items:center;gap:18px;text-align:center">
  <div class="row" style="gap:12px;align-self:stretch"><button class="iconbtn" data-act="go" data-arg="c2" aria-label="Volver al paso 2">${I.back}</button><div class="eyebrow">Experimento · ${esc(x.name)}</div></div>
  <div class="col" style="gap:10px;margin-top:24px;max-width:340px;width:100%">
    <h1 class="h1">${title}</h1>
    <div style="font-size:16px;line-height:1.5;color:var(--tx2)">${body}</div>
    ${sceneDone && obs ? `<textarea class="input" id="expPlan" rows="3" maxlength="200" style="text-align:left" aria-label="Obstáculo y cómo lo atravieso" placeholder="Si me llega un mensaje, entonces lo dejo para el final de la sesión.">${esc(p.plan || '')}</textarea>
    ${ui.expErr ? `<div role="alert" style="font-size:13px;color:var(--ko)">${esc(ui.expErr)}</div>` : ''}` : ''}
  </div>
  ${sceneDone ? '' : `<div class="big-num" style="font-size:72px;margin-top:12px" role="timer" aria-label="Segundos que quedan"><span id="visN">${left}</span></div>`}
  <div class="col" style="width:100%;gap:10px;margin-top:auto">
    ${sceneDone ? `<button class="btn big cta" data-act="plant">${c.pct >= TH ? `Plantar · ${pc(c.pct)} de éxito` : 'Plantar'}</button>` :`<button class="btn ghost big" data-act="visSkip">${obs ? 'Pasar al obstáculo' : 'Plantar sin terminar la escena'}</button>`}
    <div class="muted">La sesión queda registrada en la condición ${esc(EXP_CONDS[p.cond].name)}${p.vis === true ? '' : p.vis ? ', con la escena marcada como incompleta' : `, con la escena marcada como incompleta si no terminas los ${secs}\u00A0s`}.</div>
  </div>
</section>`;
}
/* Formulario = hoja de diseño del ciclo (Apéndice B): identidad, prueba del alma y plan B frente a la importancia.
   Al azar por defecto: con semanas alternas, la novedad del comienzo o el valle de la decepción (semanas 3–6)
   pueden confundirse con el efecto de la condición. */
const expForm0 = () => ({ name: '', tag: cfg.tag || null, conds: ['vis', 'obs', 'plan', 'ctl'], assign: 'random', laws: ['Atracción', 'Sentido común'], hyp: '', soul: null, planB: '' });
const pendingAdjs = () => exps().flatMap((x) => (x.adj || []).filter((a) => a.status === 'pending').map((a) => ({ ...a, src: x.id, srcName: x.name })));
function expFormHtml() {
  const f = ui.expForm, busy = new Set(exps().filter((x) => x.status === 'active').map((x) => x.tag));
  const tags = allTags().map((t) => chip(t + (busy.has(t) ? ' · en curso' : ''), f.tag === t, 'expTag', t, busy.has(t) ? 'disabled' : '')).join('');
  const seg = (k, label, act = 'expAssign', on = f.assign === k) => `<button class="seg ${on ? 'on' : ''}" style="${on ? 'background:var(--ok)' : ''}" data-act="${act}" data-arg="${k}" aria-pressed="${on}">${label}</button>`;
  const adjs = pendingAdjs(), dec = ui.adjDec || {};
  const adjHtml = adjs.length ? `<div class="card" style="gap:10px;border-color:var(--amber)">
      <span class="label" style="color:var(--amber)">Ajustes pendientes de experimentos anteriores</span>
      <span class="muted">Anotaste estos ajustes en la revisión semanal. ¿Los aplico a este experimento? Los que dejes sin decidir siguen pendientes.</span>
      ${adjs.map((a) => { const d = dec[a.at]; return `<div class="col" style="gap:6px"><div style="font-size:14px;line-height:1.4"><b>${esc(a.piece)}:</b> ${esc(a.text)} <span class="muted">· ${esc(a.srcName)}</span></div>
        <div class="row" style="gap:6px">${chip('Aplicar', d === 'yes', 'adjDec', a.at + ':yes')}${chip('No aplicar', d === 'no', 'adjDec', a.at + ':no', 'ko')}</div></div>`; }).join('')}
    </div>` : '';
  const who = f.tag ? whoPhrase(f.tag) : 'quien decides ser';
  return `<div class="card" style="gap:14px">
    <h2 class="h2" style="font-size:18px">Nuevo experimento</h2>
    ${adjHtml}
    <label class="col" style="gap:6px"><span class="label">Nombre</span><input class="input" id="expName" maxlength="40" value="${esc(f.name)}" placeholder="Ej.: Visualizar o planificar" autocomplete="off"></label>
    <div class="col" style="gap:6px"><span class="label">Etiqueta</span><div class="scroller">${tags}</div>
      <span class="muted">Identidad: cada sesión es un voto por ${esc(who)}.</span></div>
    <div class="col" style="gap:6px"><span class="label">Prueba del alma: al imaginar esta práctica, ¿qué sientes?</span><div class="segs">${seg('light', 'Ligereza', 'expSoul', f.soul === 'light')}${seg('push', 'Tengo que convencerme', 'expSoul', f.soul === 'push')}</div>
      ${f.soul === 'push' ? '<span class="muted" style="color:var(--amber)">Si tienes que convencerte, quizá no es tu práctica (cap. 9). Puedes crearlo igual: el resultado también te lo dirá.</span>' : ''}</div>
    <div class="col" style="gap:6px"><span class="label">Condiciones (mínimo 2)</span><div class="row" style="flex-wrap:wrap">${EXP_KEYS.map((k) => chip(EXP_CONDS[k].name, f.conds.includes(k), 'expCondT', k)).join('')}</div></div>
    <div class="col" style="gap:6px"><span class="label">Asignación</span><div class="segs">${seg('random', 'Al azar por sesión')}${seg('week', 'Semanas alternas')}</div>
      <span class="muted">${f.assign === 'week' ? 'Cada semana (de lunes a domingo) toca una condición, en orden. Ojo: una diferencia puede venir de la semana —la novedad del comienzo o el valle de la decepción— y no de la condición.' : 'Cada sesión sortea su condición y la mantiene hasta que la registres. Es la forma más justa de comparar.'}</span></div>
    <div class="col" style="gap:6px"><span class="label">Leyes que pone a prueba</span><div class="row" style="flex-wrap:wrap">${EXP_LAWS.map((l) => chip(l, f.laws.includes(l), 'expLaw', l)).join('')}</div></div>
    <label class="col" style="gap:6px"><span class="label">Hipótesis</span><textarea class="input" id="expHyp" rows="2" maxlength="240" placeholder="Ej.: Vivir la escena y planear el obstáculo me hace completar más sesiones que solo visualizar.">${esc(f.hyp)}</textarea></label>
    <label class="col" style="gap:6px"><span class="label">Plan B: si un día no sale, ¿qué haré?</span><textarea class="input" id="expPlanB" rows="2" maxlength="200" placeholder="Ej.: Al día siguiente planto la versión corta. Nunca fallo dos veces.">${esc(f.planB)}</textarea></label>
    <div class="muted">Sentido común: una variable a la vez. Las condiciones no se cambian a mitad; los ajustes que se te ocurran quedan anotados para el siguiente experimento. Para concluir hacen falta ${EXP_MIN} sesiones por condición.</div>
    ${ui.expErr ? `<div role="alert" style="font-size:13px;color:var(--ko)">${esc(ui.expErr)}</div>` : ''}
    <div class="grid2"><button class="btn ghost" data-act="expCancel">Cancelar</button><button class="btn" data-act="expCreate">Crear y activar</button></div>
  </div>`;
}
const dtExp = (t) => new Date(t).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' });
// Ajustes de la revisión semanal: se anotan aquí y no cambian este experimento; se ofrecen al crear el siguiente.
function adjSection(x) {
  const list = x.adj || [], d = ui.adjDraft && ui.adjDraft.id === x.id ? ui.adjDraft : null;
  const st = { pending: 'pendiente', applied: 'aplicado', declined: 'no aplicado' };
  return `<div class="col" style="gap:8px;border-top:1px solid var(--line);padding-top:10px">
    <span class="label">Ajustes para el siguiente experimento</span>
    ${list.length ? list.map((a) => `<div style="font-size:13px;line-height:1.4"><b>${esc(a.piece)}:</b> ${esc(a.text)} <span class="muted">· ${dtExp(a.at)} · ${st[a.status] || a.status}${a.status === 'applied' && a.toName ? ' en «' + esc(a.toName) + '»' : ''}</span></div>`).join('') : '<span class="muted">Revisión semanal: identifica la fricción de los días que fallaste y anota una sola pieza a ajustar. No cambia este experimento; te preguntaré antes de aplicarla al siguiente.</span>'}
    ${d ? `<div class="col" style="gap:8px">
      <div class="row" style="flex-wrap:wrap;gap:6px">${EXP_PIECES.map((pz) => chip(pz, d.piece === pz, 'adjPiece', pz)).join('')}</div>
      <textarea class="input" id="adjText" rows="2" maxlength="200" aria-label="Ajuste" placeholder="Ej.: La señal falla a las 7:00; probar después del café.">${esc(d.text)}</textarea>
      ${ui.adjErr ? `<div role="alert" style="font-size:13px;color:var(--ko)">${esc(ui.adjErr)}</div>` : ''}
      <div class="grid2"><button class="btn ghost" data-act="adjCancel">Cancelar</button><button class="btn" data-act="adjSave">Guardar ajuste</button></div>
    </div>` : `<button class="btn link" style="align-self:flex-start;padding:0" data-act="adjNew" data-arg="${esc(x.id)}">+ Anotar un ajuste</button>`}
  </div>`;
}
function expBlock(x) {
  const st = expStats(x), active = x.status === 'active';
  // Se cuenta que te presentaste; el 30 es el umbral para concluir, no una racha que defender (cap. 16).
  const rows = x.conds.map((k) => {
    const s = st[k], w = Math.min(100, (100 * s.n) / EXP_MIN), c = EXP_CONDS[k] || { name: k };
    return `<div class="col" style="gap:4px">
      <div class="row" style="justify-content:space-between;font-size:13px;gap:8px"><span style="font-weight:600">${esc(c.name)}</span><span class="muted" style="font-size:13px;font-variant-numeric:tabular-nums;text-align:right">${s.n ? 'Te presentaste ' + s.n + (s.n === 1 ? ' vez' : ' veces') + ' · ' + pc(pct(s.ok / s.n)) + ' de éxito' : 'Aún sin sesiones'}</span></div>
      <div class="bar" role="img" aria-label="${esc(c.name)}: ${s.n} sesiones de ${EXP_MIN} para concluir"><div style="width:${w}%;background:${s.n >= EXP_MIN ? 'var(--ok)' : 'var(--line2)'}"></div></div>
    </div>`;
  }).join('');
  const all = x.conds.every((k) => st[k].n >= EXP_MIN);
  const now = active ? (EXP_CONDS[expPending(x).cond] || {}).name : null;
  const soul = x.soul === 'light' ? 'ligereza' : x.soul === 'push' ? 'tenía que convencerme' : null;
  return `<div class="card" style="gap:10px">
    <div class="col" style="gap:2px"><span style="font-family:'Space Grotesk',sans-serif;font-size:18px;font-weight:600">${esc(x.name)}</span>
      <span class="muted">${esc(x.tag)} · ${x.assign === 'week' ? 'semanas alternas' : 'al azar por sesión'} · desde ${dtExp(x.start)}${active ? '' : ' · cerrado el ' + dtExp(x.closedAt)}</span></div>
    ${x.laws && x.laws.length ? `<div class="row" style="flex-wrap:wrap;gap:6px">${x.laws.map((l) => `<span class="pill" style="padding:4px 10px;font-size:12px;border:1px solid var(--line2)">${esc(l)}</span>`).join('')}</div>` : ''}
    <div style="font-size:13px;line-height:1.45;color:var(--tx2)">Vota por ${esc(whoPhrase(x.tag))}${soul ? ' · prueba del alma: ' + soul : ''}</div>
    ${x.hyp ? `<div style="font-size:14px;line-height:1.45;color:var(--tx2)">Hipótesis: ${esc(x.hyp)}</div>` : ''}
    ${x.planB ? `<div style="font-size:13px;line-height:1.45;color:var(--tx2)">Plan B: ${esc(x.planB)}</div>` : ''}
    ${x.fromAdj && x.fromAdj.length ? `<div style="font-size:13px;line-height:1.45;color:var(--tx2)">Ajustes aplicados: ${x.fromAdj.map((a) => '<b>' + esc(a.piece) + ':</b> ' + esc(a.text)).join(' · ')}</div>` : ''}
    ${active ? `<div style="font-size:13px"><span class="label">${expWhen(x)}:</span> <span style="color:var(--ok);font-weight:600">${esc(now)}</span></div>` : ''}
    ${rows}
    <div class="muted">${all ? 'Cada condición ya tiene ' + EXP_MIN + ' sesiones: los datos alcanzan para comparar.' : 'Las tasas incluyen los abandonos. La barra llega al umbral de ' + EXP_MIN + ' sesiones por condición: antes, una diferencia puede ser ruido.'}</div>
    ${adjSection(x)}
    ${active ? (ui.expConfirm === x.id
      ? `<div class="card warn" style="gap:10px"><div style="font-size:14px;color:#F5D9CF">¿Cerrar «${esc(x.name)}»? Sus sesiones se conservan y queda archivado; no se puede reabrir.</div><div class="grid2"><button class="btn ghost" data-act="expKeep">Seguir</button><button class="btn" style="background:var(--ko);color:#2A1F1A" data-act="expClose" data-arg="${esc(x.id)}">Cerrar</button></div></div>`
      : `<button class="btn ghost" data-act="expAskClose" data-arg="${esc(x.id)}">Cerrar experimento…</button>`) : ''}
  </div>`;
}
function screenExps() {
  const list = exps(), act = list.filter((x) => x.status === 'active'), done = list.filter((x) => x.status !== 'active').sort((a, b) => b.closedAt - a.closedAt);
  return `<section class="screen" style="gap:14px">
  <div class="row" style="gap:10px"><button class="iconbtn" data-act="go" data-arg="yo" aria-label="Volver a Yo">${I.back}</button><h1 class="h2">Experimentos</h1></div>
  <div class="muted" style="font-size:13px;line-height:1.5">Pon a prueba una idea con tus propias sesiones. Arraigo asigna la condición y la registra en cada sesión de la etiqueta; tú solo plantas.</div>
  ${ui.expForm ? expFormHtml() : '<button class="btn big" data-act="expNew">+ Nuevo experimento</button>'}
  ${act.map(expBlock).join('')}
  ${!act.length && !ui.expForm ? '<div class="muted">No tienes experimentos activos.</div>' : ''}
  ${done.length ? `<div class="label" style="margin-top:6px">Cerrados</div>${done.map(expBlock).join('')}` : ''}
</section>`;
}

/* ───────── Sintonizar ruido: pad de ruido de color ─────────
   Ocho ruidos repartidos por el pad; la posición del aro decide la mezcla y el centro es silencio. Mientras
   arrastras suena en vivo (sin guardar); «Aplicar» lo guarda y la ✕ vuelve a lo que tenías. Con flechas también. */
const npos = (p) => `left:${(p.x * 100).toFixed(1)}%;top:${(p.y * 100).toFixed(1)}%`;
const noiseDraft = () => ui.noiseDraft || Sonido.settings().noise || { x: 0.5, y: 0.5 };
function noiseView(p) {
  const m = Sonido.noiseMix(p);
  return { label: Sonido.noiseLabel(p), color: m.silent ? '#3A3D3B' : m.top[0].color, lead: m.silent ? null : m.top[0].id };
}
function screenNoise() {
  if (!hasSound()) return screenC1();
  const p = noiseDraft(), v = noiseView(p);
  const dots = Sonido.NOISES.map((n) => `<span class="ndot${n.id === v.lead ? ' on' : ''}" data-nid="${n.id}" style="${npos(n)};background:${n.color};color:${n.color}"></span>`).join('');
  return `<section class="screen" style="gap:20px">
  <div class="row" style="justify-content:space-between"><button class="iconbtn" style="border-radius:50%" data-act="noiseClose" aria-label="Cerrar sin cambiar el ruido"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button><span class="eyebrow">Arraigo · Sonido</span><span style="width:44px"></span></div>
  <div class="col" style="align-items:center;text-align:center;gap:8px;margin-top:4px"><h1 class="h1">Sintonizar ruido</h1><p style="margin:0;font-size:16px;line-height:1.4;color:var(--tx2);max-width:290px">Muévete por el pad para elegir el ruido que necesitas</p></div>
  <button id="noisePad" class="npad" aria-label="Pad de ruido de color: arrastra o usa las flechas; el centro es silencio" aria-describedby="noiseLbl">
    <span class="npad-corners"></span><span class="npad-disc"></span><span class="npad-glow"></span>
    <svg class="npad-grain" aria-hidden="true"><filter id="ngrain"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" stitchTiles="stitch"/></filter><rect width="100%" height="100%" filter="url(#ngrain)"/></svg>
    <span class="npad-hole"></span>${dots}<span id="noiseRing" class="nring" style="${npos(p)}"></span>
  </button>
  <p id="noiseLbl" class="nlbl"><span id="noiseSw" style="background:${v.color}"></span><span id="noiseTxt">${esc(v.label)}</span></p>
  <div class="cta"><button class="btn big" style="width:100%;background:#1A2420;color:var(--tx);font-weight:500;font-size:18px;height:60px;border-radius:20px" data-act="noiseApply">Aplicar</button></div>
</section>`;
}
// Durante el arrastre no se redibuja la pantalla: solo se mueven el aro, el punto encendido y el texto.
function noiseMove(p, say) {
  ui.noiseDraft = p; ui.noiseLive = true;
  Sonido.previewNoise(p);
  syncSound();
  const v = noiseView(p), ring = document.getElementById('noiseRing');
  if (ring) ring.setAttribute('style', npos(p));
  document.querySelectorAll('.ndot').forEach((d) => d.classList.toggle('on', d.dataset.nid === v.lead));
  const sw = document.getElementById('noiseSw'), tx = document.getElementById('noiseTxt');
  if (sw) sw.style.background = v.color;
  if (tx) tx.textContent = v.label;
  if (say) anuncio.textContent = v.label;
}
function noiseAt(e) {
  const r = document.getElementById('noisePad').getBoundingClientRect(), c = (v) => Math.max(0.08, Math.min(0.92, v));
  return { x: c((e.clientX - r.left) / r.width), y: c((e.clientY - r.top) / r.height) };
}
let noiseDrag = false;
document.addEventListener('pointerdown', (e) => {
  const pad = e.target.closest && e.target.closest('#noisePad');
  if (!pad) return;
  noiseDrag = true;
  try { pad.setPointerCapture(e.pointerId); } catch (err) {}
  e.preventDefault();
  noiseMove(noiseAt(e));
});
document.addEventListener('pointermove', (e) => { if (noiseDrag) noiseMove(noiseAt(e)); });
document.addEventListener('pointerup', () => { noiseDrag = false; });
document.addEventListener('pointercancel', () => { noiseDrag = false; });
function noiseCard(st) {
  const p = st.noise, v = p ? noiseView(p) : null;
  return `<div class="col" style="gap:8px">
      <div class="row" style="justify-content:space-between"><span class="label">Ruido de fondo</span><span class="muted">Ocho colores · opcional</span></div>
      <div class="card" style="flex-direction:row;align-items:center;gap:8px;padding:8px 8px 8px 12px">
        <button class="ncard" data-act="go" data-arg="noise" aria-label="Sintonizar ruido de fondo: ${p ? esc(v.label) : 'sin ruido'}">
          <span class="nmini" aria-hidden="true">${p ? `<span style="${npos(p)}"></span>` : ''}</span>
          <span class="col grow" style="gap:2px;min-width:0;text-align:left"><span style="font-size:15px;font-weight:600;color:var(--tx)">${p ? esc(v.label) : 'Sin ruido'}</span><span class="muted" style="font-size:13px">${p ? 'Toca para sintonizar otro' : 'Blanco, rosa, marrón y más'}</span></span>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" style="color:var(--mut);flex-shrink:0"><path d="M9 6l6 6-6 6"/></svg>
        </button>
        ${p ? '<button class="iconbtn" data-act="noiseOff" aria-label="Quitar el ruido de fondo"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>' : ''}
      </div>
    </div>`;
}

const SCREENS = { sessions: screenSessions, noise: screenNoise, yo: screenYo, datos: screenDatos, exps: screenExps, vis: screenVis, remind: screenRemind, c1: screenC1, c2: screenC2, plant: screenPlant, win: screenWin, lose: screenLose, forest: screenForest, tags: screenTags, sync: screenSync, sound: screenSound, law: screenLaw, journal: screenJournal, places: screenPlaces };
const app = document.getElementById('app');

/* ───────── Anuncios para VoiceOver ─────────
   La pantalla se redibuja completa, y VoiceOver no lee una región «aria-live» recién creada. Por eso el aviso vive
   fuera de #app, siempre el mismo. Solo habla cuando el pronóstico cambia sin salir de la pantalla (al entrar,
   VoiceOver ya lee la pantalla), y espera un momento para decir solo el último valor si mueves la duración seguido. */
const anuncio = (() => {
  let el = document.getElementById('anuncio');
  if (!el) {
    el = document.createElement('div');
    el.id = 'anuncio'; el.className = 'sr';
    el.setAttribute('aria-live', 'polite'); el.setAttribute('aria-atomic', 'true');
    document.body.appendChild(el);
  }
  return el;
})();
let annTimer = null, annLast = { screen: null, pct: null };
function announceForecast() {
  const scr = ui.screen;
  if (scr !== 'c1' && scr !== 'c2') { annLast = { screen: null, pct: null }; return; }
  const p = context().pct, same = annLast.screen === scr, prev = annLast.pct;
  annLast = { screen: scr, pct: p };
  if (!same || prev === p) return;
  clearTimeout(annTimer);
  annTimer = setTimeout(() => { anuncio.textContent = p >= TH ? `Pronóstico: ${pc(p)} de éxito.` : 'Sesión difícil: prepárala antes de plantar.'; }, 400);
}

function render() {
  const keepScroll = ui._lastScreen === ui.screen ? window.scrollY : 0;
  // Si el foco estaba en un control con nombre (la duración, el volumen…), vuelve a él tras redibujar: así VoiceOver no salta al inicio.
  const ae = document.activeElement, focId = ae && ae.id && app.contains(ae) && ae.id !== 'draft' && ae.id !== 'decl' ? ae.id : null;
  app.innerHTML = (storageFail ? `<div class="storefail" role="alert"><div class="grow">No pude guardar en este teléfono: el almacenamiento puede estar lleno. Exporta una copia de seguridad desde el menú para no perder tus sesiones.</div><button class="iconbtn" data-act="hideStorage" aria-label="Cerrar aviso">×</button></div>` : '') + SCREENS[ui.screen]() + tabBar() + sessSheet();
  document.body.classList.toggle('has-tabbar', !!TAB_OF[ui.screen]);
  if (ui._lastScreen !== ui.screen) window.scrollTo(0, 0); else window.scrollTo(0, keepScroll);
  ui._lastScreen = ui.screen;
  const d = document.getElementById('draft');
  if (d && (ui.creatingTag || ui.creatingPlace || ui.creatingFeel || ui.editTag || ui.editPlace || (ui.sess && ui.sess.creating)) && document.activeElement !== d) { d.focus(); d.setSelectionRange(d.value.length, d.value.length); }
  const dc = document.getElementById('decl');
  if (dc && ui.editingDecl && document.activeElement !== dc) { dc.focus(); dc.setSelectionRange(dc.value.length, dc.value.length); }
  const sh = document.querySelector('.ssheet');
  if (sh && !sh.contains(document.activeElement)) { const f = sh.querySelector('#draft, .iconbtn'); if (f) f.focus(); }
  if (ui.scrollTo) { const t = document.getElementById(ui.scrollTo); ui.scrollTo = null; if (t) t.scrollIntoView({ block: 'start' }); }
  if (focId) { const f = document.getElementById(focId); if (f && document.activeElement !== f) f.focus({ preventScroll: true }); }
  syncSound();
  announceForecast();
  if (ui.screen === 'law') prepareShare();
  announcePlace();
}
function go(screen) {
  // Al salir del pad sin aplicar, el ruido vuelve a lo guardado.
  if (ui.screen === 'noise' && screen !== 'noise' && hasSound()) { Sonido.previewNoise(undefined); ui.noiseDraft = null; ui.noiseLive = false; }
  if ((ui.screen === 'tags' || ui.screen === 'places') && screen !== ui.screen) ui.notice = '';
  if (screen === 'law' && ui.screen !== 'law') ui.lawSide = 'vp';
  Object.assign(ui, { screen, menu: false, confirmUnsync: false, syncError: '', creatingTag: false, creatingPlace: false, creatingFeel: false, editingDecl: false, declDraft: '', showAll: false, confirmQuit: false, confirmClear: false, draft: '', editTag: null, confirmMerge: false, tagError: '', editPlace: null, placeError: '', confirmDelPlace: false, sndPreview: false, shareMsg: '', remMsg: '', expErr: '', expConfirm: null, adjDraft: null, adjErr: '', sess: null, sessUndo: null, sessLim: 60, adjDec: screen === 'exps' && ui.screen === 'exps' ? ui.adjDec : null, expForm: screen === 'exps' && ui.screen === 'exps' ? ui.expForm : null });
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
  if (!expReady(c.tag)) return;
  const x = expFor(c.tag), xp = x ? expPending(x) : null;
  const exp = xp ? { id: x.id, cond: xp.cond, ...(expHasPlan(xp.cond) ? { plan: String(xp.plan).trim() } : {}), ...(expHasVis(xp.cond) ? { vis: xp.vis === true } : {}) } : null;
  const sel = { tag: c.tag, dur: cfg.dur, place: c.ap.place, hour: band(c.now), sp: cfg.sp, placeName: c.placeName };
  // El plan de una «Sesión difícil» viaja con la sesión como nota (columna «nota» de la hoja).
  const lowPlan = !x && c.pct < TH ? String(ui.lowPlan || '').trim() : '';
  write(K.active, { from: c.from, sel, pct: c.pct, startAt: now, seen: now, hiddenAt: null, startTime: hhmm(c.now), deep: cfg.deep !== false, sndSeed: hasSound() ? Sonido.newSeed() : null, exp, ...(lowPlan ? { note: 'Si–entonces: ' + lowPlan } : {}) });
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
  if (a.note) entry.note = a.note;
  ui.lowPlan = '';
  // Qué sonó en la sesión, con su semilla: permite repetirla y estudiar qué sonidos acompañan tus éxitos.
  if (hasSound() && a.sndSeed != null) { const st = Sonido.settings(); if (st.on && !a.sndOff) entry.snd = { tone: st.tone, elems: st.elems, seed: a.sndSeed, ...(st.noise ? { noise: st.noise } : {}) }; }
  // Experimento: la sesión queda en su condición, y la condición pendiente se libera para la siguiente.
  if (a.exp) { entry.exp = a.exp.id; entry.cond = a.exp.cond; if (a.exp.plan) entry.expPlan = a.exp.plan; if (a.exp.vis != null) entry.expVis = a.exp.vis; write(K.expPend, null); }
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
    pullWidget();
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
// Estado de partida reconstruido con la misma regla que startState(): la sesión anterior (E si se completó, F si se
// abandonó), o R si no hay anterior o terminó hace más de 24 h. Se aplica a las importadas de Forest, a las del widget
// (que solo conoce sus propias sesiones, así que su valor se corrige con el historial completo) y a cualquier sesión
// sin estado válido. Las sesiones plantadas en la app conservan el estado que vio el pronóstico al plantarlas.
const needsFrom = (h) => h.src === 'forest' || h.src === 'widget' || !AR.STATES[h.from];
function recomputeFrom(list) {
  let prev = null;
  list.forEach((h) => {
    const start = startOf(h);
    if (needsFrom(h)) h.from = !prev ? 'R' : start - prev.at > 24 * 3600 * 1000 ? 'R' : prev.ok ? 'E' : 'F';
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
  cancelCreate: () => { ui.creatingTag = false; ui.creatingPlace = false; ui.creatingFeel = false; if (ui.sess) ui.sess.creating = false; ui.draft = ''; render(); },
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
  applyFix: () => { const c = context(); applyAdvice(advice(c.sel, c.from, c.h)); render(); },
  plant: () => plant(),
  // Visualizar: planta sin terminar la escena. Diapositiva + obstáculo: pasa al obstáculo, que sigue siendo obligatorio.
  visSkip: () => { const p = read(K.expPend, null); expPatch({ vis: 'skip' }); if (p && p.cond === 'obs') { clearInterval(visTimer); render(); } else plant(); },
  expNew: () => { ui.expForm = expForm0(); ui.expErr = ''; ui.adjDec = {}; render(); },
  expCancel: () => { ui.expForm = null; ui.expErr = ''; render(); },
  expTag: (t) => { if (expFor(t)) return; ui.expForm.tag = t; ui.expErr = ''; render(); },
  expCondT: (k) => { const f = ui.expForm; f.conds = f.conds.includes(k) ? f.conds.filter((x) => x !== k) : EXP_KEYS.filter((x) => x === k || f.conds.includes(x)); ui.expErr = ''; render(); },
  expAssign: (k) => { ui.expForm.assign = k; render(); },
  expSoul: (k) => { ui.expForm.soul = k; render(); },
  adjDec: (arg) => { const [at, v] = arg.split(':'); const d = { ...(ui.adjDec || {}) }; d[at] = d[at] === v ? undefined : v; ui.adjDec = d; render(); },
  adjNew: (id) => { ui.adjDraft = { id, piece: null, text: '' }; ui.adjErr = ''; render(); },
  adjPiece: (pz) => { if (ui.adjDraft) { ui.adjDraft.piece = pz; ui.adjErr = ''; render(); } },
  adjCancel: () => { ui.adjDraft = null; ui.adjErr = ''; render(); },
  adjSave: () => {
    const d = ui.adjDraft;
    if (!d) return;
    if (!d.piece) { ui.adjErr = 'Elige qué pieza del ciclo ajustas.'; render(); return; }
    if (!d.text.trim()) { ui.adjErr = 'Escribe el ajuste.'; render(); return; }
    saveExps(exps().map((x) => (x.id === d.id ? { ...x, adj: [...(x.adj || []), { at: Date.now(), piece: d.piece, text: d.text.trim(), status: 'pending' }] } : x)));
    ui.adjDraft = null; ui.adjErr = ''; render();
  },
  expLaw: (l) => { const f = ui.expForm; f.laws = f.laws.includes(l) ? f.laws.filter((x) => x !== l) : EXP_LAWS.filter((x) => x === l || f.laws.includes(x)); render(); },
  expCreate: () => {
    const f = ui.expForm, name = f.name.trim() || 'Experimento ' + (exps().length + 1);
    if (!f.tag) { ui.expErr = 'Elige la etiqueta del experimento.'; render(); return; }
    if (expFor(f.tag)) { ui.expErr = 'Esa etiqueta ya tiene un experimento en curso.'; render(); return; }
    if (f.conds.length < 2) { ui.expErr = 'Elige al menos dos condiciones para comparar.'; render(); return; }
    const now = Date.now(), id = 'x' + now.toString(36), dec = ui.adjDec || {};
    // Solo se aplican los ajustes que confirmaste; los no decididos siguen pendientes para otra ocasión.
    const fromAdj = pendingAdjs().filter((a) => dec[a.at] === 'yes').map((a) => ({ piece: a.piece, text: a.text, src: a.src, at: a.at }));
    const marked = exps().map((x) => (x.adj ? { ...x, adj: x.adj.map((a) => (a.status === 'pending' && dec[a.at] === 'yes' ? { ...a, status: 'applied', to: id, toName: name } : a.status === 'pending' && dec[a.at] === 'no' ? { ...a, status: 'declined' } : a)) } : x));
    saveExps([...marked, { id, name, tag: f.tag, conds: [...f.conds], assign: f.assign, laws: [...f.laws], hyp: f.hyp.trim(), soul: f.soul, planB: f.planB.trim(), fromAdj, start: now, status: 'active', minN: EXP_MIN }]);
    ui.expForm = null; ui.expErr = ''; ui.adjDec = null; render();
  },
  expAskClose: (id) => { ui.expConfirm = id; render(); },
  expKeep: () => { ui.expConfirm = null; render(); },
  expClose: (id) => {
    saveExps(exps().map((x) => (x.id === id ? { ...x, status: 'closed', closedAt: Date.now() } : x)));
    const p = read(K.expPend, null); if (p && p.exp === id) write(K.expPend, null);
    ui.expConfirm = null; render();
  },
  geoLater: () => { const m = gpsMatch(); if (m) write(GEO_KEY, { place: m.name, at: Date.now() }); render(); },
  geoPlant: () => { const pa = placeAlert(); if (!pa || !pa.tag) return; write(GEO_KEY, { place: pa.place, at: Date.now() }); saveCfg({ tag: pa.tag, placeAuto: true }); plant(); },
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
  todayVotes: () => { ui.per = 'Día'; ui.scrollTo = 'votos'; go('forest'); },
  cancelClear: () => { ui.confirmClear = false; render(); },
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
  shareDay: () => { shareDay(); },
  remToggle: (i) => remEdit((l) => { l[+i].on = !l[+i].on; }),
  remDay: (a) => { const [i, d] = a.split(':').map(Number); remEdit((l) => { const ds = l[i].days; l[i].days = ds.includes(d) ? ds.filter((x) => x !== d) : [...ds, d].sort((x, y) => x - y); }); },
  remReset: () => { ui.remMsg = ''; saveCfg({ reminders: null }); render(); },
  downloadIcs: () => downloadIcs(),
  shareIcs: () => { shareIcs(); },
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
  per: (p) => { ui.per = p; ui.sessLim = 60; render(); },
  // Cambiar la etiqueta de una sesión ya terminada
  sessOpen: (i, el) => { const x = hist()[+i]; if (!x) return; ui.sess = { i: +i, step: el && el.dataset.step === 'pick' && !sessLock(x) ? 'pick' : 'info', pick: null, creating: false }; ui.draft = ''; render(); },
  sessChange: () => { if (!ui.sess || sessLock(hist()[ui.sess.i])) return; ui.sess.step = 'pick'; render(); },
  sessBack: () => { if (ui.sess) { ui.sess.step = 'info'; ui.sess.creating = false; } render(); },
  sessPick: (t) => { if (ui.sess && t) ui.sess.pick = t; render(); },
  sessCreate: () => { if (ui.sess) ui.sess.creating = true; ui.draft = ''; render(); },
  sessNewTag: () => {
    const name = (ui.draft || '').trim();
    if (!name || !ui.sess) return;
    if (!allTags().includes(name)) saveCfg({ customTags: [...(cfg.customTags || []), name] });
    Object.assign(ui.sess, { pick: name, creating: false }); ui.draft = ''; render();
  },
  sessClose: () => { ui.sess = null; ui.draft = ''; render(); },
  sessSave: () => {
    const st = ui.sess, h = hist(), x = st && h[st.i], to = st && st.pick;
    if (!x || sessLock(x) || !to || to === x.sel.tag) return;
    const from = x.sel.tag; x.sel.tag = to; write(K.hist, h);
    const r = read(K.result, null); if (r && r.idx === st.i && r.run) write(K.result, { ...r, run: { ...r.run, sel: { ...r.run.sel, tag: to } } });
    btCache = null;
    ui.sessUndo = { i: st.i, start: x.start, from, to }; ui.sess = null; ui.draft = '';
    render();
  },
  sessUndo: () => {
    const u = ui.sessUndo, h = hist(), x = u && h[u.i];
    if (x && x.start === u.start && x.sel.tag === u.to) {
      x.sel.tag = u.from; write(K.hist, h);
      const r = read(K.result, null); if (r && r.idx === u.i && r.run) write(K.result, { ...r, run: { ...r.run, sel: { ...r.run.sel, tag: u.from } } });
      btCache = null;
    }
    ui.sessUndo = null; render();
  },
  sessHideUndo: () => { ui.sessUndo = null; render(); },
  sessMore: () => { ui.sessLim = (ui.sessLim || 60) + 120; render(); },
  tuneW: () => { const r = AR.tune([...hist()].sort((a, b) => startOf(a) - startOf(b))); ui.tuned = r || 'few'; render(); },
  dropTune: () => { ui.tuned = null; render(); },
  useTune: () => { if (ui.tuned && ui.tuned.w) { saveSettings({ weights: ui.tuned.w }); AR.setWeights(ui.tuned.w); btCache = null; ui.tuned = null; render(); } },
  resetW: () => { saveSettings({ weights: null }); AR.setWeights(null); btCache = null; ui.tuned = null; render(); },
  par: (p) => { ui.par = p; ui.val = null; render(); },
  hm: (arg) => { ui.hmSt = arg[0]; ui.val = arg.slice(2); render(); },
  hmCell: (arg) => { const i = arg.indexOf(':'), c = { d: arg.slice(0, i), pl: arg.slice(i + 1) }; ui.hmCell = ui.hmCell && ui.hmCell.d === c.d && ui.hmCell.pl === c.pl ? null : c; render(); },
  hmUse: (mode) => {
    const s = ui.hmCell; if (!s) return;
    const patch = { dur: AR.DUR.rep[s.d] };
    if (mode === 'both') { if (!gpsAt(s.pl)) return; patch.place = s.pl; patch.placeAuto = true; }
    saveCfg(patch); ui.hmCell = null; go('c1');
  },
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
  noiseApply: () => { const p = noiseDraft(); Sonido.save({ noise: Sonido.noiseMix(p).silent ? null : p }); go('sound'); },
  noiseClose: () => go('sound'),
  noiseOff: () => { Sonido.save({ noise: null }); render(); },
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
  if (e.target.id === 'lowPlan') ui.lowPlan = e.target.value;
  if (e.target.id === 'expPlan') { expPatch({ plan: e.target.value }); if (ui.expErr && expPlanOk(e.target.value)) { ui.expErr = ''; const al = e.target.parentElement.querySelector('[role=alert]'); if (al) al.remove(); } }
  if (e.target.id === 'expName' && ui.expForm) ui.expForm.name = e.target.value;
  if (e.target.id === 'expHyp' && ui.expForm) ui.expForm.hyp = e.target.value;
  if (e.target.id === 'expPlanB' && ui.expForm) ui.expForm.planB = e.target.value;
  if (e.target.id === 'adjText' && ui.adjDraft) ui.adjDraft.text = e.target.value;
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
  if (e.target.dataset && e.target.dataset.rem != null) {
    const i = Number(e.target.dataset.rem), v = e.target.value;
    if (e.target.type === 'time') { if (/^\d{2}:\d{2}$/.test(v)) remEdit((l) => { l[i].time = v; }); } else remEdit((l) => { l[i].dur = Number(v); });
  }
  if (e.target.id === 'remAlarm') { ui.remMsg = ''; saveCfg({ remAlarm: Number(e.target.value) }); render(); }
});
document.addEventListener('keydown', (e) => {
  if (e.target.id === 'draft' && e.key === 'Enter') { e.preventDefault(); if (ui.sess && ui.sess.creating) A.sessNewTag(); else if (ui.editTag) A.renameTag(); else if (ui.editPlace) A.renamePlace(); else (ui.creatingFeel ? A.saveFeel : ui.creatingTag ? A.saveTag : A.savePlace)(); }
  if (e.target.id === 'decl' && e.key === 'Escape') A.cancelDecl();
  if (e.target.id === 'syncUrl' && e.key === 'Enter') { e.preventDefault(); A.connectSync(); }
  if (e.target.id === 'noisePad') {
    const d = { ArrowLeft: [-0.04, 0], ArrowRight: [0.04, 0], ArrowUp: [0, -0.04], ArrowDown: [0, 0.04] }[e.key];
    if (d) { e.preventDefault(); const p = noiseDraft(), c = (v) => Math.max(0.08, Math.min(0.92, v)); noiseMove({ x: c(p.x + d[0]), y: c(p.y + d[1]) }, true); }
  }
  if (e.target.id === 'verbDraft' && e.key === 'Enter') { e.preventDefault(); A.renameTag(); }
  if (e.key === 'Escape' && ui.sess && !(e.target.id === 'draft' && ui.sess.creating)) { A.sessClose(); return; }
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
  setInterval(watchPlace, 120000);
  scheduleSync(3000);
  setTimeout(() => pullWidget(true), 2000);
})();
