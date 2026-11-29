const boot = require('./boot'); let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const at = (h, m = 0) => { const d = new Date(); d.setHours(h, m, 0, 0); return d; };
{ const w = boot(); const b = (h, m) => w.E(`band(new Date(${at(h, m).getTime()}))`);
  ok([b(0), b(4, 59), b(5), b(11, 59), b(12), b(17, 59), b(18), b(23, 59)].join() === 'Madrugada,Madrugada,Mañana,Mañana,Tarde,Tarde,Noche,Noche', 'franjas nuevas');
  ok(w.E('hm(174)') === '2 h 54 min' && w.E('hm(45)') === '45 min', 'unidades h y min'); }
{ const s = at(6, 30).getTime() - 86400e3;
  const w = boot({ 'arraigo.hist': [{ at: s + 45 * 60e3, start: s, from: 'R', sel: { tag: 'X', dur: 45, place: null, placeName: 'x', hour: 'Madrugada' }, ok: true, elapsed: 45 * 60e3 }, { at: at(2).getTime() + 30 * 60e3 - 3 * 86400e3, from: 'E', sel: { tag: 'X', dur: 30, place: null, placeName: 'x', hour: 'Noche' }, ok: true, elapsed: 30 * 60e3 }] });
  ok(w.E("hist().map(h=>h.sel.hour).join()") === 'Mañana,Madrugada' && w.E('settings.bands') === 2, 'historial recalculado con las franjas nuevas: ' + w.E("hist().map(h=>h.sel.hour).join()")); }
// textos
{ const w = boot({ 'arraigo.settings': { seed: true } });
  w.E("go('c1')"); let t = w.text();
  ok(/\d % de abandono/.test(w.document.getElementById('app').textContent) && !/fracaso/.test(t) && /umbral 60 %/.test(w.document.getElementById('app').textContent), 'pronóstico: «% de abandono», umbral con espacio');
  w.E("go('forest')"); t = w.document.getElementById('app').textContent;
  ok(!/fracaso/.test(t) && /abandono/.test(t) && !/\d%/.test(t) && /Por lugar: /.test(t), 'bosque: sin «fracaso», % con espacio, «Por lugar:»');
  const start = Date.now() - 20e3;
  w.E(`write(K.active, { from: 'E', sel: { tag: 'Estudiando', dur: 25, place: 'Biblioteca', hour: 'Tarde', sp: 'Roble', placeName: 'Biblioteca' }, pct: 70, startAt: ${start}, seen: Date.now(), hiddenAt: null, startTime: '12:00', deep: true }); go('plant');`);
  t = w.text(); ok(/Rendirme ?el árbol se seca/.test(t) && /Enfoque profundo activo/.test(t) && !/Deep Focus|muere/.test(t), 'sesión: «Rendirme · el árbol se seca», «Enfoque profundo»'); }
{ const h = [{ at: Date.now() - 2e6, from: 'R', sel: { tag: 'A', dur: 25, place: null, placeName: 'x', hour: 'Tarde' }, ok: true, elapsed: 1.5e6 }, { at: Date.now() - 1e6, from: 'E', sel: { tag: 'B', dur: 25, place: null, placeName: 'x', hour: 'Tarde' }, ok: true, elapsed: 1.5e6 }];
  const w = boot({ 'arraigo.hist': h }); w.E("go('tags'); A.editTag('A'); ui.draft='B'; A.renameTag();");
  ok(/ya existe con 1 sesión\. Si continúas, la sesión de «A» se suma a ella/.test(w.text()), 'fusión en singular');
  w.E("A.renameTag('merge')"); ok(/Fusioné «A» con «B» en 1 sesión/.test(w.text()), 'aviso «Fusioné … con …»'); }
// todas las pantallas sin errores ni «→» de fuente
{ const w = boot({ 'arraigo.settings': { seed: true } }); const errs = [];
  w.addEventListener('error', (e) => errs.push(e.message));
  const now = Date.now();
  w.E(`write(K.hist, [{ at: ${now - 2e6}, start: ${now - 3.5e6}, from: 'F', sel: { tag: 'Reflexionando', dur: 25, place: 'Biblioteca', placeName: 'Biblioteca', hour: 'Tarde', sp: 'Roble' }, ok: true, elapsed: 1.5e6 }]); write(K.result, { idx: 0, run: { from: 'F', sel: { tag: 'Reflexionando', dur: 25, place: 'Biblioteca', placeName: 'Biblioteca', hour: 'Tarde', sp: 'Roble' } }, ok: true, elapsed: 1.5e6, startTime: '12:00' });`);
  const bad = [];
  for (const s of ['c1', 'c2', 'win', 'law', 'journal', 'forest', 'tags', 'places', 'sync', 'sound']) { try { w.E(`go('${s}')`); const t = w.document.getElementById('app').textContent; if (/→|▶/.test(t)) bad.push(s + ':glifo'); if (/\d%/.test(t)) bad.push(s + ':% sin espacio «' + t.match(/.{0,20}\d%.{0,10}/)[0] + '»'); if (/undefined|NaN/.test(t)) bad.push(s + ':undefined/NaN'); } catch (e) { bad.push(s + ':' + e.message); } }
  w.E(`write(K.result, { idx: 0, run: { from: 'E', sel: { tag: 'Reflexionando', dur: 25, place: null, placeName: 'Lugar nuevo', hour: 'Tarde', sp: 'Roble' } }, ok: false, elapsed: 30e3, startTime: '12:00' }); go('lose');`);
  const lt = w.text(); if (/Lugar nuevo, desde/.test(lt)) bad.push('lose: fila de lugar sin nombre');
  ok(/menos de 1 min de 25/.test(lt), 'abandono: «menos de 1 min de 25»');
  ok(!bad.length && !errs.length, 'todas las pantallas renderizan limpias ' + bad.concat(errs).join(' | ')); }
console.log(fails ? fails + ' FALLAS' : 'TODO OK'); process.exit(fails ? 1 : 0);
