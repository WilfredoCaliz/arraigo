// Tanda 13 · navegación: barra Plantar · Bosque · Yo, cabecera tocable sin menú ni avatar, «Yo» y «Datos y copias».
const boot = require('./boot');
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const click = (w, sel) => { const el = w.document.querySelector(sel); if (!el) throw new Error('no encontré ' + sel); el.click(); };
const now = Date.now();
const past = { at: now - 3600e3, start: now - 2 * 3600e3, from: 'E', sel: { tag: 'Estudiando', dur: 50, place: 'Biblioteca', placeName: 'Biblioteca', hour: 'Tarde', sp: 'Roble' }, ok: true, elapsed: 50 * 60e3 };
const base = { 'arraigo.settings': { seed: false }, 'arraigo.cfg': { tag: 'Estudiando', customTags: ['Estudiando'], dur: 50, placeAuto: false, place: 'Biblioteca' }, 'arraigo.places': [{ name: 'Biblioteca' }], 'arraigo.hist': [past] };
const tabs = (w) => [...w.document.querySelectorAll('.tabbar .tabbtn')];
const cur = (w) => { const t = w.document.querySelector('.tabbar [aria-current=page]'); return t && t.dataset.arg; };

// 1 cabecera y barra en el paso 1
{ const w = boot(base);
  ok(!w.document.querySelector('[data-act=menu]') && !w.document.querySelector('.avatar'), 'sin menú ni avatar');
  ok(tabs(w).map((t) => t.textContent.trim()).join() === 'Plantar,Bosque,Yo' && cur(w) === 'c1', 'barra con Plantar activo');
  ok(w.document.body.classList.contains('has-tabbar'), 'el paso 1 reserva espacio para la barra');
  const v = w.document.querySelector('[data-act=todayVotes]');
  ok(v && v.tagName === 'BUTTON' && /1 voto hoy/.test(v.textContent), '«1 voto hoy» es un botón');
  ok(!w.document.querySelector('.stat').closest('button'), 'los minutos de hoy son un dato, no un botón');
  click(w, '[data-act=todayVotes]');
  ok(w.E('ui.screen') === 'forest' && w.E('ui.per') === 'Día', '«votos hoy» abre tus votos del día');
  ok(cur(w) === 'forest' && !w.document.querySelector('[aria-label="Volver a configurar sesión"]'), 'el Bosque es pestaña, sin botón de volver');
}
// 2 Yo y sus pantallas
{ const w = boot(base);
  click(w, '.tabbar [data-arg=yo]');
  ok(w.E('ui.screen') === 'yo' && cur(w) === 'yo', 'pestaña Yo');
  ok(/Tu declaración/.test(w.text()), '«Yo» muestra tu declaración');
  ['tags', 'places', 'journal', 'exps', 'remind', 'datos'].forEach((s) => ok(!!w.document.querySelector(`[data-act=go][data-arg=${s}]`), '«Yo» lleva a ' + s));
  click(w, '[data-act=go][data-arg=tags]');
  ok(cur(w) === 'yo' && !!w.document.querySelector('[data-act=go][data-arg=yo][aria-label="Volver a Yo"]'), 'Etiquetas vuelve a «Yo» y mantiene la barra');
  w.E("go('places')");
  ok(!!w.document.querySelector('[data-act=relocate]'), '«Volver a detectar» está en Lugares');
}
// 3 Datos y copias
{ const w = boot(base);
  w.E("go('datos')");
  ['importForest', 'exportBackup', 'importBackup', 'toggleSeed', 'askClear'].forEach((a) => ok(!!w.document.querySelector(`[data-act=${a}]`), 'Datos y copias tiene ' + a));
  click(w, '[data-act=askClear]');
  ok(!!w.document.querySelector('[data-act=clearHist]') && !!w.document.querySelector('[data-act=cancelClear]'), 'borrar pide confirmación');
  click(w, '[data-act=cancelClear]');
  ok(JSON.parse(w.localStorage.getItem('arraigo.hist')).length === 1 && !!w.document.querySelector('[data-act=askClear]'), 'cancelar no borra');
  click(w, '[data-act=toggleSeed]');
  ok(w.E('settings.seed') === true, 'el interruptor activa los datos de ejemplo');
  click(w, '[data-act=go][data-arg=sync]');
  ok(!!w.document.querySelector('[data-arg=datos][aria-label="Volver a Datos y copias"]'), 'Google Drive vuelve a Datos y copias');
}
// 4 sin barra en la sesión, el paso 2 y los resultados
{ const w = boot(base);
  ['c2', 'sound'].forEach((s) => { w.E(`go('${s}')`); ok(!w.document.querySelector('.tabbar') && !w.document.body.classList.contains('has-tabbar'), 'sin barra en ' + s); });
  w.E("go('c1')"); click(w, '.plantq');
  ok(w.E('ui.screen') === 'plant' && !w.document.querySelector('.tabbar'), 'sin barra durante la sesión');
}
console.log(fails ? `${fails} FALLA(S)` : 'TODO OK');
process.exit(fails ? 1 : 0);
