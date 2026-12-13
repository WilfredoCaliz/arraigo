// Tanda 16 · sin especies en el paso 2, el mismo árbol de siempre y un Bosque con 1 árbol por sesión.
const boot = require('./boot');
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
// Fechas fijas dentro de hoy (desde la medianoche local), para no depender de la hora a la que se corren las pruebas.
const d0 = new Date(); d0.setHours(0, 0, 0, 0); const now = d0.getTime() + 240 * 60e3;
const ses = (k, okk) => ({ at: now - k * 60e3, start: now - k * 60e3 - 25 * 60e3, from: 'E', sel: { tag: 'Estudiando', dur: 25, place: 'Biblioteca', placeName: 'Biblioteca', hour: 'Tarde', sp: 'Roble' }, ok: okk, elapsed: 25 * 60e3 });
const cellsOf = (w) => [...w.document.querySelectorAll('.forest i b, .forest .tree b')]; // desde v26, con 1 árbol = 1 sesión cada árbol es un botón
const isDead = (b) => /8C6B4F/i.test(b.getAttribute('style'));

// 1 paso 2 sin especies
{ const w = boot({ 'arraigo.settings': { seed: true }, 'arraigo.cfg': { sp: 'Ceiba' } });
  w.E("go('c2')");
  ok(!w.document.querySelector('[data-act=pickSp]') && !w.document.querySelector('.sp') && !/\bEspecie\b/.test(w.text()), 'el paso 2 ya no ofrece especies');
  ok(typeof w.E('A.pickSp') === 'undefined', 'la acción para cambiar de especie ya no existe');
  // 2 el mismo árbol: la especie guardada no cambia y se sigue registrando en la sesión
  w.E("go('c1')");
  const html1 = w.document.getElementById('app').innerHTML;
  ok(w.E('cfg.sp') === 'Ceiba' && /9FDDB0/i.test(html1), 'la pantalla principal muestra el mismo árbol de antes (Ceiba)');
  w.E("go('c2'); plant();");
  ok(JSON.parse(w.localStorage.getItem('arraigo.active')).sel.sp === 'Ceiba', 'la sesión sigue registrando esa especie'); }
{ const w = boot({ 'arraigo.settings': { seed: true } });
  ok(w.E('cfg.sp') === 'Guayacán', 'sin especie guardada, se mantiene el árbol de siempre (Guayacán)'); }

// 3 bosque: 1 casilla = 1 sesión, sin semillas ni casillas vacías, en orden de llegada
{ const w = boot({ 'arraigo.settings': { seed: false }, 'arraigo.hist': [ses(90, true), ses(60, false), ses(30, true)] });
  w.E("ui.per = 'Día'; go('forest')");
  const c = cellsOf(w);
  ok(c.length === 3, 'Día con 3 sesiones: 3 árboles, sin casillas vacías · ' + c.length);
  ok(!isDead(c[0]) && isDead(c[1]) && !isDead(c[2]), 'en orden de llegada: vivo, seco, vivo');
  ok(!c.some((b) => /2B4235/i.test(b.getAttribute('style'))), 'no hay semillas sin germinar');
  ok(/1 vivo|2 vivos/.test(w.text()) && /1 seco/.test(w.text()) && /1 árbol = 1 sesión/.test(w.text()), 'leyenda: vivos, secos y 1 árbol = 1 sesión');
  ok(/2 sesiones completadas y 1 abandonada/.test(w.document.querySelector('.forest').getAttribute('aria-label')), 'VoiceOver lee las sesiones reales'); }
{ const w = boot({ 'arraigo.settings': { seed: false } });
  w.E("ui.per = 'Día'; go('forest')");
  ok(cellsOf(w).length === 0 && /Aún no hay árboles en este período/.test(w.text()) && !w.document.querySelector('.forest-leg'), 'período vacío: mensaje y sin leyenda'); }

// 4 escala con aviso: más de 72 sesiones
{ const h = []; for (let i = 0; i < 150; i++) h.push(ses(i + 1, i % 10 !== 0));
  const w = boot({ 'arraigo.settings': { seed: false }, 'arraigo.hist': h });
  w.E("ui.per = 'Día'; go('forest')");
  const c = cellsOf(w), d = c.filter(isDead).length;
  ok(c.length <= 72 && c.length === 50 && d === 5, '150 sesiones (135 + 15): 50 árboles de 3 sesiones · ' + (c.length - d) + ' vivos, ' + d + ' secos');
  ok(/1 árbol = 3 sesiones \(150 en el período\)/.test(w.text()), 'la leyenda avisa la escala');
  ok(/150|135/.test(w.text()), 'las cifras de abajo siguen siendo las reales'); }

// 5 con datos de ejemplo (Año): cuadrícula llena sin pasar de 72
{ const w = boot({ 'arraigo.settings': { seed: true } });
  w.E("ui.per = 'Año'; go('forest')");
  const c = cellsOf(w);
  ok(c.length > 0 && c.length <= 72 && /1 árbol = \d+ sesiones/.test(w.text()), 'Año de ejemplo: ' + c.length + ' árboles con escala'); }

console.log(fails ? fails + ' FALLAS' : 'TODO OK'); process.exit(fails ? 1 : 0);
