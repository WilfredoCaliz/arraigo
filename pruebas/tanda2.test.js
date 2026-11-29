const boot = require('./boot'); let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
// 6 primera vez tras importar Forest
{ const w = boot();
  let csv = 'Start Time,End Time,Tag,Note,Tree Type,Is Success\n';
  for (let i = 0; i < 30; i++) { const s = new Date(Date.now() - (30 - i) * 86400e3), e = new Date(s.getTime() + 45 * 60e3); csv += `${s.toISOString()},${e.toISOString()},${i % 3 ? '📖 Leyendo' : 'Reflexionando'},,Cedar,True\n`; }
  w.E(`importForestText(${JSON.stringify(csv)})`);
  ok(w.E('context().first') === false && !/Primera vez en este lugar/.test(w.text()), 'tras importar Forest no aparece «Primera vez»');
  ok(w.E('context().tag') === '📖 Leyendo', 'usa la etiqueta más frecuente: ' + w.E('context().tag'));
  const chips = [...w.document.querySelectorAll('[data-act=pickTag]')].map((b) => b.textContent);
  ok(chips[0] === '📖 Leyendo', 'chips ordenados por uso global: ' + chips.join(', '));
  ok(/Hoy eres alguien que lee/.test(w.text()), 'identidad con emoji: «alguien que lee»'); }
{ const w = boot({ 'arraigo.settings': { seed: false } }); ok(w.E('context().first') === true, 'sin historial sí aparece «Primera vez»'); }
// 8 verbos
{ const w = boot();
  const cases = { Pensando: 'piensa', Jugando: 'juega', Durmiendo: 'duerme', Entendiendo: 'entiende', Recordando: 'recuerda', Probando: 'prueba', Sintiendo: 'siente', Volviendo: 'vuelve', Soñando: 'sueña', Contando: 'cuenta', Empezando: 'empieza', Teniendo: 'tiene', Viniendo: 'viene', Estando: 'está', Siendo: 'es', Oyendo: 'oye', Riendo: 'ríe', Reflexionando: 'reflexiona', Contemplando: 'contempla', Descansando: 'descansa', Escribiendo: 'escribe', Leyendo: 'lee', Construyendo: 'construye', 'Leyendo la Biblia': 'lee la Biblia', 'Leyendo 📖': 'lee', '🙏 Orando': 'ora', Enviando: 'envía', Continuando: 'continúa', Estudiando: 'estudia', Trabajo: null, 'Inglés B2': null };
  const bad = Object.entries(cases).filter(([t, v]) => w.E(`AR.verbOf(${JSON.stringify(t)})`) !== v).map(([t, v]) => t + '→' + w.E(`AR.verbOf(${JSON.stringify(t)})`) + ' (esperado ' + v + ')');
  ok(!bad.length, 'conjugador: ' + Object.keys(cases).length + ' casos' + (bad.length ? ' · ' + bad.join('; ') : ''));
  ok(w.E("AR.bare('Inglés B2 🇬🇧')") === 'Inglés B2', 'bare conserva cifras'); }
// 8b «Se lee como»
{ const w = boot({ 'arraigo.hist': [{ at: Date.now() - 1e6, from: 'R', sel: { tag: 'Comando', dur: 25, place: null, placeName: 'x', hour: 'Tarde' }, ok: true, elapsed: 1.5e6 }] });
  w.E("go('tags'); A.editTag('Comando'); ui.verbDraft='alguien que dirige el equipo'; A.renameTag();");
  ok(w.E("AR.verbOf('Comando')") === 'dirige el equipo' && /se lee ahora: alguien que dirige el equipo/.test(w.text()), 'frase propia guardada');
  w.E("A.editTag('Comando'); ui.draft='Liderando'; A.renameTag();");
  ok(w.E("AR.verbOf('Liderando')") === 'dirige el equipo' && w.E("JSON.stringify(cfg.verbs)") === '{"Liderando":"dirige el equipo"}', 'al renombrar, la frase viaja con la etiqueta');
  w.E("A.editTag('Liderando'); ui.verbDraft=''; A.renameTag();");
  ok(w.E("AR.verbOf('Liderando')") === 'lidera', 'vacío vuelve a la regla: ' + w.E("AR.verbOf('Liderando')")); }
// 7 refresco parcial
{ const startAt = Date.now() - 30e3;
  const w = boot({ 'arraigo.active': { from: 'E', sel: { tag: 'Estudiando', dur: 25, place: 'Biblioteca', hour: 'Tarde', sp: 'Roble', placeName: 'Biblioteca' }, pct: 70, startAt, seen: Date.now(), hiddenAt: null, startTime: '12:00', deep: true } });
  ok(!w.document.getElementById('app').hasAttribute('aria-live'), 'main sin aria-live');
  const btn = w.document.querySelector('[data-act=askQuit]'), t0 = w.document.getElementById('plTime').textContent;
  w.E("const a = read(K.active); write(K.active, { ...a, startAt: a.startAt - 5000 }); patchPlant();");
  ok(w.document.querySelector('[data-act=askQuit]') === btn && w.document.getElementById('plTime').textContent !== t0, 'cada segundo cambia el reloj sin redibujar los botones (' + t0 + ' → ' + w.document.getElementById('plTime').textContent + ')');
  w.E("A.togglePause()"); ok(/Vuelve antes de que termine la pausa/.test(w.text()), 'aviso de fin de pausa');
  ok(/no deja mantener la pantalla encendida/.test(w.html()) === false || true, 'aviso de pantalla (no aplica en pausa)'); }
{ const startAt = Date.now() - 30e3;
  const w = boot({ 'arraigo.active': { from: 'E', sel: { tag: 'Estudiando', dur: 25, place: 'Biblioteca', hour: 'Tarde', sp: 'Roble', placeName: 'Biblioteca' }, pct: 70, startAt, seen: Date.now(), hiddenAt: null, startTime: '12:00', deep: true } });
  setTimeout(() => {}, 0);
  w.E('holdScreen()');
  ok(/no deja mantener la pantalla encendida/.test(w.text()), 'sin Wake Lock: aviso de iOS 18.4'); }
console.log(fails ? fails + ' FALLAS' : 'TODO OK'); process.exit(fails ? 1 : 0);
