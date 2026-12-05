// Tanda 11 · plantar con un toque desde el paso 1, con la última configuración; «Cambiar ajustes» lleva al paso 2.
const boot = require('./boot');
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const click = (w, sel) => { const el = w.document.querySelector(sel); if (!el) throw new Error('no encontré ' + sel); el.click(); };
const now = Date.now();
const past = { at: now - 2 * 3600e3, start: now - 3 * 3600e3, from: 'E', sel: { tag: 'Estudiando', dur: 50, place: 'Biblioteca', placeName: 'Biblioteca', hour: 'Tarde', sp: 'Roble' }, ok: true, elapsed: 50 * 60e3 };
const base = { 'arraigo.settings': { seed: false }, 'arraigo.cfg': { tag: 'Estudiando', customTags: ['Estudiando', 'Leyendo'], dur: 50, sp: 'Roble', placeAuto: false, place: 'Biblioteca' }, 'arraigo.places': [{ name: 'Biblioteca' }], 'arraigo.hist': [past] };

// 1 con historial: el paso 1 ofrece plantar con la última configuración
{ const w = boot(base);
  const b = w.document.querySelector('.plantq');
  ok(!!b, 'aparece el botón de plantar con un toque');
  ok(b && /Plantar · 50 min/.test(b.textContent) && /Estudiando · Biblioteca/.test(b.textContent), 'muestra duración, etiqueta y lugar · ' + (b && b.textContent.replace(/\s+/g, ' ')));
  ok(b && b.getAttribute('aria-label') === 'Plantar: Estudiando, 50 minutos, en Biblioteca', 'VoiceOver lee la sesión completa');
  ok(!w.document.querySelector('[data-act=go][data-arg=c2].big'), 'ya no hay «Continuar» como botón principal');
  click(w, '.plantq');
  const a = JSON.parse(w.localStorage.getItem('arraigo.active'));
  ok(w.E('ui.screen') === 'plant' && a && a.sel.tag === 'Estudiando' && a.sel.dur === 50 && a.sel.place === 'Biblioteca' && a.sel.sp === 'Roble', 'un toque planta con la última configuración');
}

// 2 «Cambiar ajustes» lleva al paso 2
{ const w = boot(base);
  click(w, '.btn.link[data-arg=c2]');
  ok(w.E('ui.screen') === 'c2', '«Cambiar ajustes» abre el paso 2');
}

// 3 cambiar de etiqueta en el paso 1 se refleja en el botón
{ const w = boot(base);
  click(w, '[data-act=pickTag][data-arg=Leyendo]');
  ok(/Leyendo · Biblioteca/.test(w.document.querySelector('.plantq').textContent), 'el botón sigue la etiqueta elegida');
}

// 4 sin historial: «Elegir duración y lugar» lleva al paso 2
{ const w = boot({ ...base, 'arraigo.hist': [] , 'arraigo.cfg': { customTags: [], placeAuto: false, place: 'Biblioteca' } });
  ok(!w.document.querySelector('.plantq') && !!w.document.querySelector('[data-act=go][data-arg=c2]'), 'la primera vez: «Elegir duración y lugar» al paso 2');
}

// 5 mientras se crea una etiqueta, no se ofrece plantar
{ const w = boot(base);
  click(w, '[data-act=startCreateTag]');
  ok(!w.document.querySelector('.plantq'), 'al crear etiqueta no aparece el botón de plantar');
}

// 6 sin señal de GPS y lugar automático: usa el lugar guardado y ofrece plantar
{ const w = boot({ ...base, 'arraigo.cfg': { ...base['arraigo.cfg'], placeAuto: true } });
  const c = w.E('context()');
  ok(c.ap.place === 'Biblioteca' && !!w.document.querySelector('.plantq'), 'sin GPS usa Biblioteca y ofrece plantar');
}

console.log(fails ? `${fails} FALLA(S)` : 'TODO OK');
process.exit(fails ? 1 : 0);
