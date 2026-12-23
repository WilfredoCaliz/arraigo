// Tanda 22 · estado de partida (E/F/R) de las sesiones del widget: se reconstruye con el historial completo.
const boot = require('./boot');
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const H = 3600e3, T0 = Date.UTC(2026, 11, 20, 13);
const ses = (startH, min, okk, extra = {}) => ({ start: T0 + startH * H, at: T0 + startH * H + min * 60e3, elapsed: min * 60e3, ok: okk, from: 'E', sel: { tag: 'Construyendo', dur: min, place: 'Biblioteca', placeName: 'Biblioteca', hour: 'Mañana' }, ...extra });
const w = boot({ 'arraigo.settings': { seed: false } });
const run = (list) => JSON.parse(w.E(`JSON.stringify(recomputeFrom(${JSON.stringify(list)}))`));

// 1 widget tras una sesión completada de la app (menos de 24 h): E, aunque el widget enviara otra cosa
{ const r = run([ses(0, 30, true), ses(2, 30, false, { src: 'widget', wid: 'w1', from: 'R' })]);
  ok(r[1].from === 'E', 'widget después de un éxito de la app → E · ' + r[1].from); }

// 2 widget tras una sesión abandonada: F
{ const r = run([ses(0, 30, false), ses(3, 30, true, { src: 'widget', wid: 'w2', from: '' })]);
  ok(r[1].from === 'F', 'widget después de un abandono → F · ' + r[1].from); }

// 3 más de 24 h desde la anterior, o sin anterior: R
{ const r = run([ses(0, 30, true), ses(30, 30, true, { src: 'widget', wid: 'w3', from: 'E' })]);
  ok(r[1].from === 'R', 'widget más de 24 h después → R · ' + r[1].from);
  const s = run([ses(0, 30, true, { src: 'widget', wid: 'w4', from: 'E' })]);
  ok(s[0].from === 'R', 'widget sin sesión anterior → R · ' + s[0].from); }

// 4 las sesiones plantadas en la app conservan su estado; una sin estado válido se reconstruye
{ const r = run([ses(0, 30, false), ses(2, 30, true, { from: 'E' }), ses(4, 30, true, { from: undefined })]);
  ok(r[1].from === 'E', 'una sesión de la app conserva el estado que vio el pronóstico');
  ok(r[2].from === 'E', 'una sesión sin estado se reconstruye · ' + r[2].from); }

// 5 Forest sigue igual que antes
{ const r = run([ses(0, 30, false, { src: 'forest', from: null }), ses(1, 30, true, { src: 'forest', from: null })]);
  ok(r[0].from === 'R' && r[1].from === 'F', 'Forest: R y luego F, como antes'); }

// 6 la fila del widget conserva su id en la hoja; las demás, el de siempre
{ ok(w.E(`syncId(${JSON.stringify(ses(0, 30, true, { src: 'widget', wid: 'w1700000000000' }))})`) === 'w1700000000000', 'el widget conserva su id «w…»');
  ok(w.E(`syncId(${JSON.stringify(ses(0, 30, true))})`) === 'a' + (T0), 'las sesiones de la app conservan su id «a…»'); }

console.log(fails ? fails + ' FALLAS' : 'TODO OK'); process.exit(fails ? 1 : 0);
