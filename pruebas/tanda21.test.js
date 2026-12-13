// Tanda 21 · v26: cambiar la etiqueta de una sesión ya terminada (al completarla o abandonarla, y luego desde el
// Bosque o la lista). No se cambian las de un experimento ni las importadas de Forest; toda sesión lleva etiqueta.
const boot = require('./boot');
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const d0 = new Date(); d0.setHours(0, 0, 0, 0); const base = d0.getTime() + 6 * 3600e3; // hoy a las 6:00
const ses = (k, tag, okv, extra = {}) => ({ at: base + k * 3600e3 + 25 * 60e3, start: base + k * 3600e3, from: 'E', ok: okv, elapsed: okv ? 25 * 60e3 : 10 * 60e3,
  sel: { tag, dur: 25, place: 'Casa', placeName: 'Casa', hour: 'Mañana', sp: 'Roble' }, ...extra });
const H = () => [ses(0, 'Leyendo', true), ses(1, 'Programando', false), ses(2, 'Estudiando', true), ses(3, 'Programando', true),
  ses(4, 'Estudiando', true, { exp: 'x1', cond: 'ctl' }), ses(5, 'Leyendo', true, { src: 'forest', from: null, sel: { tag: 'Leyendo', dur: 25, place: null, placeName: 'Sin ubicación', hour: 'Mañana', sp: 'Pino' } })];
const st = () => ({ 'arraigo.settings': { seed: false }, 'arraigo.hist': H(), 'arraigo.cfg': { tag: 'Leyendo', customTags: ['Leyendo', 'Programando', 'Estudiando'] },
  'arraigo.exps': [{ id: 'x1', name: 'Estudiar con plan', tag: 'Estudiando', status: 'active', conds: ['ctl', 'vis'], assign: 'session', start: base }] });
const click = (w, sel) => { const el = w.document.querySelector(sel); if (el) el.click(); return !!el; };
const tags = (w) => JSON.parse(w.E('JSON.stringify(hist().map((x) => x.sel.tag))'));

// 1 Bosque: con 1 árbol = 1 sesión, cada árbol es un botón y hay enlace a la lista
{ const w = boot(st());
  w.E("ui.per = 'Día'; go('forest')");
  const trees = [...w.document.querySelectorAll('.forest .tree[data-act=sessOpen]')];
  ok(trees.length === 6, 'Día con 6 sesiones: 6 árboles tocables · ' + trees.length);
  ok(trees.every((b) => /, (vivo|seco)$/.test(b.getAttribute('aria-label'))), 'cada árbol dice su etiqueta, hora y si vive o se secó');
  ok(w.document.querySelector('.forest').getAttribute('role') === 'group', 'el bosque es un grupo de botones');
  ok(/Toca un árbol para ver su sesión/.test(w.text()) && /Ver las 6 sesiones/.test(w.text()), 'pista y enlace «Ver las 6 sesiones»'); }
{ const h = []; for (let i = 0; i < 80; i++) h.push(ses(i * 0.2, 'Leyendo', i % 5 !== 0));
  const w = boot({ 'arraigo.settings': { seed: false }, 'arraigo.hist': h });
  w.E("ui.per = 'Día'; go('forest')");
  ok(!w.document.querySelector('.forest .tree') && /Cada árbol reúne varias sesiones/.test(w.text()) && /Ver las 80 sesiones/.test(w.text()), 'con más de 72, los árboles no se tocan y la lista sigue disponible'); }
{ const w = boot({ 'arraigo.settings': { seed: true } });
  w.E("go('forest')");
  ok(!w.document.querySelector('.forest .tree') && !w.document.querySelector('.forest-more'), 'con datos de ejemplo no hay árboles tocables ni lista'); }

// 2 Detalle y cambio: solo esa sesión, sin «Sin etiqueta», con Deshacer
{ const w = boot(st());
  w.E("ui.per = 'Día'; go('forest')");
  w.E('A.sessOpen(1)');
  ok(!!w.document.querySelector('.ssheet[role=dialog]') && /Se secó a los 10 min/.test(w.text()) && /Programando/.test(w.document.querySelector('.stagrow').textContent), 'el árbol abre el detalle de su sesión');
  ok(!!w.document.querySelector('.forest .tree.sel'), 'el árbol abierto queda marcado');
  click(w, '[data-act=sessChange]');
  ok(!/Sin etiqueta/.test(w.document.querySelector('.ssheet').textContent), 'el selector no ofrece «Sin etiqueta»');
  ok(w.document.querySelector('[data-act=sessSave]').hasAttribute('disabled'), 'Guardar empieza desactivado');
  w.E("A.sessPick('Estudiando')");
  const imp = [...w.document.querySelectorAll('.scard .str, .scard .muted')].map((r) => r.children.length ? [...r.children].map((c) => c.textContent).join(' ') : r.textContent).join(' | ');
  ok(/alguien que programa 1\/2 1\/1/.test(imp) && /alguien que estudia 2\/2 2\/3/.test(imp), 'tabla de antes y después de votos / sesiones · ' + imp);
  ok(/no era un voto y sigue sin serlo/.test(imp), 'una sesión seca no mueve votos');
  const sig0 = w.E('JSON.stringify(syncRow(hist()[1]))');
  w.E("btCache = { sig: hist().length + ':' + JSON.stringify(AR.W), r: 'viejo' }"); // misma firma: sin reinicio, se quedaría con lo viejo
  click(w, '[data-act=sessSave]');
  ok(JSON.stringify(tags(w)) === JSON.stringify(['Leyendo', 'Estudiando', 'Estudiando', 'Programando', 'Estudiando', 'Leyendo']), 'cambia solo esa sesión; la otra de «Programando» queda igual');
  ok(w.E('syncRow(hist()[1]).id') === JSON.parse(sig0).id && w.E('syncRow(hist()[1]).tag') === 'Estudiando', 'la fila de la hoja conserva su id y lleva la etiqueta nueva');
  ok(w.E('btCache === null || btCache.r !== "viejo"'), 'el recuadro de acierto del pronóstico no se queda con el cálculo viejo');
  ok(!w.document.querySelector('.ssheet') && /Esta sesión ahora es de «Estudiando»/.test(w.text()), 'se cierra la hoja y aparece el aviso');
  click(w, '[data-act=sessUndo]');
  ok(tags(w)[1] === 'Programando' && !/ahora es de/.test(w.text()), 'Deshacer devuelve la etiqueta anterior'); }

// 3 Etiqueta nueva desde el selector: no cambia la etiqueta elegida para plantar
{ const w = boot(st());
  w.E("ui.per = 'Día'; go('forest'); A.sessOpen(3); A.sessChange(); A.sessCreate()");
  const inp = w.document.getElementById('draft');
  inp.value = 'Escribiendo'; inp.dispatchEvent(new w.Event('input', { bubbles: true }));
  w.E('A.sessNewTag(); A.sessSave()');
  ok(tags(w)[3] === 'Escribiendo' && w.E('cfg.customTags.includes("Escribiendo")') && w.E('cfg.tag') === 'Leyendo', 'crea la etiqueta, la asigna a la sesión y no toca la etiqueta de plantar'); }

// 4 Sesiones que no se cambian: experimento y Forest
{ const w = boot(st());
  w.E("ui.per = 'Día'; go('forest'); A.sessOpen(4)");
  const t = w.document.querySelector('.ssheet').textContent;
  ok(/Estudiar con plan/.test(t) && /no se cambia/.test(t) && !w.document.querySelector('[data-act=sessChange]'), 'sesión de un experimento: muestra el experimento y no ofrece cambiarla');
  w.E("A.sessChange(); ui.sess.pick = 'Leyendo'; A.sessSave()");
  ok(tags(w)[4] === 'Estudiando', 'ni forzando la acción se cambia');
  w.E('A.sessClose(); A.sessOpen(5)');
  const t5 = w.document.querySelector('.ssheet').textContent;
  ok(/Importada de Forest/.test(t5) && /conserva su etiqueta original/.test(t5) && !w.document.querySelector('[data-act=sessChange]'), 'sesión de Forest: no ofrece cambiarla');
  w.E("ui.sess.step = 'pick'; ui.sess.pick = 'Estudiando'; A.sessSave()");
  ok(tags(w)[5] === 'Leyendo', 'la de Forest conserva su etiqueta'); }

// 5 Al terminar: completada y abandonada; nunca durante la sesión
{ const w = boot(st());
  w.E("saveCfg({ tag: 'Programando' }); go('c2'); plant()");
  ok(!w.document.querySelector('[data-act=sessOpen]') && !w.document.querySelector('.stag'), 'durante la sesión no se puede cambiar');
  w.E('finish(true, 25 * 60e3)');
  ok(w.E('ui.screen') === 'win' && /Etiqueta: Programando/.test(w.document.querySelector('.stag').textContent), 'sesión completada: «Etiqueta: Programando · Cambiar»');
  click(w, '.stag');
  ok(!!w.document.querySelector('[data-act=sessSave]'), 'Cambiar abre directo el selector');
  w.E("A.sessPick('Leyendo'); A.sessSave()");
  ok(tags(w).slice(-1)[0] === 'Leyendo' && w.E('read(K.result).run.sel.tag') === 'Leyendo', 'la sesión y el resultado quedan con la etiqueta nueva');
  ok(/alguien que lee/.test(w.document.querySelector('.who').textContent) && /ahora es de «Leyendo»/.test(w.text()), 'el voto se lee con la etiqueta nueva y hay aviso con Deshacer'); }
{ const w = boot(st());
  w.E("saveCfg({ tag: 'Programando' }); go('c2'); plant(); finish(false, 5 * 60e3)");
  ok(w.E('ui.screen') === 'lose' && /Etiqueta: Programando/.test(w.document.querySelector('.stag').textContent), 'sesión abandonada: también se puede cambiar'); }
{ const w = boot(st());
  w.E(`(() => { const h = hist(); h.push({ ...h[4], at: Date.now(), start: Date.now() - 25 * 60e3 }); write(K.hist, h); write(K.result, { idx: h.length - 1, run: { sel: h[4].sel, from: 'E', startAt: Date.now() - 25 * 60e3 }, ok: true }); go('win'); })()`);
  ok(!w.document.querySelector('.stag'), 'si la sesión terminada es de un experimento, no aparece «Cambiar»'); }

// 6 Lista de sesiones del período
{ const w = boot(st());
  w.E("ui.per = 'Día'; go('forest')");
  click(w, '.forest-more [data-arg=sessions]');
  const rows = [...w.document.querySelectorAll('.srow[data-act=sessOpen]')];
  ok(w.E('ui.screen') === 'sessions' && rows.length === 6, 'la lista muestra las 6 sesiones de hoy · ' + rows.length);
  ok(/Leyendo/.test(rows[0].textContent) && /· Forest/.test(rows[0].textContent) && /· experimento/.test(rows[1].textContent), 'de la más reciente a la más antigua, marcando Forest y experimento');
  ok(w.document.querySelector('.tab-bar .on, .tabbar .on') ? /Bosque/.test(w.document.querySelector('.tab-bar .on, .tabbar .on').textContent) : true, 'la pestaña Bosque sigue activa');
  rows[2].click();
  ok(/Programando/.test(w.document.querySelector('.stagrow').textContent), 'tocar una fila abre su detalle');
  w.document.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  ok(!w.document.querySelector('.ssheet'), 'Escape cierra la hoja'); }
{ const h = []; for (let i = 0; i < 200; i++) h.push(ses(-i * 0.25, 'Leyendo', true));
  const w = boot({ 'arraigo.settings': { seed: false }, 'arraigo.hist': h });
  w.E("ui.per = 'Año'; go('sessions')");
  ok(w.document.querySelectorAll('.srow').length === 60 && /Ver 120 más/.test(w.text()), 'con muchas sesiones muestra 60 y ofrece ver más');
  w.E('A.sessMore()');
  ok(w.document.querySelectorAll('.srow').length === 180, 'Ver más agrega 120'); }

console.log(fails ? fails + ' FALLAS' : 'TODO OK'); process.exit(fails ? 1 : 0);
