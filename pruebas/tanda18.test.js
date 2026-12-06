// Tanda 18 · Mapa de calor en el Bosque (tablero D del lienzo): transiciones por valor desde E, F y R con la diferencia
// frente a tu promedio, y «¿Cuánto y dónde?» con el pronóstico por duración × lugar. Aplicar una celda sigue las reglas
// de la sugerencia: la duración siempre; el lugar, solo si el GPS confirma que estás allí.
const boot = require('./boot');
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const click = (w, sel) => { const el = w.document.querySelector(sel); if (!el) throw new Error('no encontré ' + sel); el.click(); };
const ago = 2 * 3600e3;
// La última sesión fue un abandono hace 2 h: el estado de partida es F, como en el ejemplo del lienzo.
const seedF = { 'arraigo.settings': { seed: true }, 'arraigo.cfg': { tag: 'Estudiando', dur: 60, placeAuto: false, place: 'Biblioteca' }, 'arraigo.last': { state: 'F', at: Date.now() - ago } };

// 1 con datos de ejemplo: el mapa reemplaza al triángulo y cuadra con el modelo (60 min desde F = 32 %, −12 pts)
{ const w = boot(seedF);
  w.E("ui.par = 'Duración'; go('forest')");
  const t = w.text();
  ok(/Mapa de calor/.test(t) && !/Grafo de Markov por parámetro/.test(t) && !w.document.querySelector('.forest ~ .card svg marker'), 'el Bosque muestra el mapa de calor en vez del triángulo');
  ok(w.document.querySelectorAll('.hm3 .hmc').length === 12, 'Duración: 4 filas × 3 estados');
  ok(/F · aquí/.test(t), 'marca el estado de partida actual');
  const c60F = w.document.querySelector('.hmc[data-arg="F:60"]');
  const p = Math.round(w.E("AR.pk('dur', 60, 'F', hist())") * 100), d = Math.round((w.E("AR.pk('dur', 60, 'F', hist())") - w.E("AR.p0('F', hist())")) * 100);
  ok(c60F && c60F.textContent.includes(p + ' %') && c60F.textContent.includes('−' + Math.abs(d) + ' pts') && c60F.classList.contains('dash'), `60 min desde F: ${p} % y ${d} pts, punteada (5 sesiones)`);
  ok(/Tras abandonar · 50–60 min/.test(t) && /Completaste 1 de 5 sesiones/.test(t), 'el detalle empieza en tu estado y explica el dato crudo');
  click(w, '.hmc[data-arg="E:25"]');
  ok(/Tras completar · 10–25 min/.test(w.text()) && /Completaste 20 de 23/.test(w.text()) && w.document.querySelector('.hmc[data-arg="E:25"]').getAttribute('aria-pressed') === 'true', 'tocar una celda cambia el detalle');
  click(w, '[data-act=par][data-arg=Etiqueta]');
  ok(w.document.querySelectorAll('.hm3 .hmc').length === 18 && /Estudiando/.test(w.text()), 'Etiqueta: 6 filas'); }

// 2 «¿Cuánto y dónde?»: 16 celdas, la actual marcada, y cifras iguales a forecast()
{ const w = boot(seedF);
  w.E("go('forest')");
  const cells = w.document.querySelectorAll('.hm4 .hmc');
  ok(cells.length === 16, '4 lugares × 4 duraciones');
  const cur = w.document.querySelector('.hmc[data-arg="60:Biblioteca"]');
  const P = w.E("Math.round(AR.forecast({ ...context().sel, dur: 60, place: 'Biblioteca' }, 'F', hist()).P * 100)");
  ok(cur && /actual/.test(cur.textContent) && cur.textContent.includes(P + ' %'), 'la celda actual dice «actual» y su pronóstico ' + P + ' %');
  const P45 = w.E("Math.round(AR.forecast({ ...context().sel, dur: 45, place: 'Oficina' }, 'F', hist()).P * 100)");
  ok(w.document.querySelector('.hmc[data-arg="45:Oficina"]').textContent.includes(P45 + ' %'), 'otra celda cuadra con forecast(): ' + P45 + ' %');
  // tocar una celda del mismo lugar ofrece aplicar la duración
  click(w, '.hmc[data-arg="45:Biblioteca"]');
  ok(/En Biblioteca con 30–45 min/.test(w.text()) && w.document.querySelector('[data-act=hmUse][data-arg=dur]'), 'mismo lugar: botón para usar la duración');
  click(w, '[data-act=hmUse]');
  ok(w.E('cfg.dur') === 45 && w.E('cfg.place') === 'Biblioteca' && w.E('ui.screen') === 'c1', 'aplica 45 min y vuelve a Plantar'); }

// 3 otro lugar sin GPS: no cambia el lugar; solo ofrece la duración aquí
{ const w = boot(seedF);
  w.E("go('forest')");
  click(w, '.hmc[data-arg="25:Oficina"]');
  ok(/tienes que estar allí/.test(w.text()) && !w.document.querySelector('[data-act=hmUse][data-arg=both]') && w.document.querySelector('[data-act=hmUse][data-arg=dur]'), 'sin GPS en Oficina: solo «Usar solo 10–25 min aquí»');
  w.E("A.hmUse('both')");
  ok(w.E('cfg.place') === 'Biblioteca' && w.E('cfg.dur') === 60, 'forzar «both» sin GPS no cambia nada');
  click(w, '[data-act=hmUse][data-arg=dur]');
  ok(w.E('cfg.place') === 'Biblioteca' && w.E('cfg.dur') === 25, 'aplica solo la duración'); }

// 4 otro lugar con el GPS allí: aplica duración y lugar (y el lugar vuelve a automático)
{ const w = boot({ ...seedF, 'arraigo.places': [{ name: 'Biblioteca', lat: 4.6, lng: -74.08 }, { name: 'Oficina', lat: 4.7, lng: -74.05 }] });
  w.E("Object.assign(gps, { status: 'ok', lat: 4.7, lng: -74.05, acc: 20, at: Date.now() }); go('forest')");
  click(w, '.hmc[data-arg="45:Oficina"]');
  ok(w.document.querySelector('[data-act=hmUse][data-arg=both]') && /Usar 30–45 min en Oficina/.test(w.text()), 'GPS en Oficina: ofrece duración y lugar');
  click(w, '[data-act=hmUse][data-arg=both]');
  ok(w.E('cfg.place') === 'Oficina' && w.E('cfg.dur') === 45 && w.E('cfg.placeAuto') === true, 'aplica 45 min en Oficina con lugar automático'); }

// 5 sin historial ni datos de ejemplo: celdas «sin datos» y mensaje en lugar del mapa de pronóstico
{ const w = boot({ 'arraigo.settings': { seed: false }, 'arraigo.cfg': { tag: 'Estudiando', customTags: ['Estudiando'], dur: 25, placeAuto: false, place: 'Biblioteca' }, 'arraigo.places': [{ name: 'Biblioteca' }] });
  w.E("ui.par = 'Lugar'; go('forest')");
  const t = w.text();
  ok(/sin datos/.test(t) && /Aún no hay sesiones con este valor/.test(t) && /Cuando tengas sesiones/.test(t) && !w.document.querySelector('.hm4 .hmc'), 'sin historial: lo dice y no inventa cifras');
  ok(!/undefined|NaN|\d%/.test(t), 'sin undefined, NaN ni % pegado'); }

console.log(fails ? fails + ' FALLAS' : 'TODO OK'); process.exit(fails ? 1 : 0);
