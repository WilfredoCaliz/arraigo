// Tanda 9 · alerta de lugar recurrente: con la app abierta, el GPS reconoce un lugar guardado y propone plantar.
const boot = require('./boot');
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const now = Date.now();
const ses = (tag, place, k, okk = true) => ({ at: now - k * 864e5, start: now - k * 864e5 - 25 * 60e3, from: 'E', sel: { tag, dur: 25, place, placeName: place, hour: 'Tarde' }, ok: okk, elapsed: 25 * 60e3 });
const hist = [ses('Estudiando', 'Biblioteca', 9), ses('Leyendo', 'Biblioteca', 8), ses('Estudiando', 'Biblioteca', 7), ses('Estudiando', 'Biblioteca', 6, false), ses('Estudiando', 'Biblioteca', 5), ses('Construyendo', 'Oficina', 4)];
const places = [{ name: 'Biblioteca', lat: 4.7, lng: -74.05 }, { name: 'Oficina', lat: 4.65, lng: -74.1 }, { name: 'Sofá' }];
const gpsAt = (w, lat, lng, acc = 20) => w.E(`gps.status='ok'; gps.lat=${lat}; gps.lng=${lng}; gps.acc=${acc}; gps.at=Date.now();`);
const banner = (w) => w.document.querySelector('[data-act=geoPlant]') || w.document.querySelector('[data-act=geoLater]');

// 1 en un lugar guardado: alerta con la identidad habitual, el pronóstico y Plantar
{ const w = boot({ 'arraigo.hist': hist, 'arraigo.places': places, 'arraigo.settings': { seed: false } });
  gpsAt(w, 4.7, -74.05); w.E('render()');
  const t = w.text(), pa = JSON.parse(w.E('JSON.stringify(placeAlert())'));
  ok(/Estás en Biblioteca/.test(t) && /Aquí has sido alguien que estudia 3 veces/.test(t), 'reconoce el lugar y la identidad habitual (sin contar abandonos) · ' + w.E('placeAlertText(placeAlert())'));
  // Bajo el 60 % no hay veredicto: «Sesión difícil» y qué hacer (v25).
  ok(t.includes(pa.pct >= 60 ? 'Pronóstico para Estudiando: ' + pa.pct + ' % de éxito' : 'Sesión difícil para Estudiando: prepárala con un plan antes de plantar.') && /Plantar · Estudiando/.test(t), 'muestra el pronóstico y el botón Plantar · ' + pa.pct + ' %');
  if (pa.pct < 60) ok(!t.includes(pa.pct + ' % de éxito'), 'con pronóstico bajo, la alerta no da el porcentaje como veredicto');
  ok(w.document.getElementById('anuncio').textContent.startsWith('Estás en Biblioteca.'), 'VoiceOver lo anuncia');
  w.document.getElementById('anuncio').textContent = ''; w.E('render()');
  ok(w.document.getElementById('anuncio').textContent === '', 'no lo repite en cada redibujo');
  w.E("go('c2')"); ok(!!banner(w), 'también aparece en el paso 2');
  w.E("go('forest')"); ok(!banner(w), 'no aparece en otras pantallas');

  // Plantar ya: sesión con la etiqueta habitual en ese lugar, y la alerta se silencia
  w.E("saveCfg({ tag: 'Leyendo', placeAuto: false, place: 'Sofá' }); go('c1');");
  w.document.querySelector('[data-act=geoPlant]').click();
  const a = JSON.parse(w.localStorage.getItem('arraigo.active'));
  ok(a && a.sel.tag === 'Estudiando' && a.sel.place === 'Biblioteca' && w.E('ui.screen') === 'plant', 'Plantar inicia la sesión con Estudiando en Biblioteca');
  ok(w.E('placeAlert()') === null && w.E('cfg.placeAuto') === true, 'durante la sesión no hay alerta y el lugar vuelve a automático'); }

// 2 «Ahora no» la silencia 4 horas en ese lugar, aunque cierres y abras la app
{ const st = { 'arraigo.hist': hist, 'arraigo.places': places, 'arraigo.settings': { seed: false } };
  const w = boot(st); gpsAt(w, 4.7, -74.05); w.E('render()');
  w.document.querySelector('[data-act=geoLater]').click();
  ok(!banner(w), '«Ahora no» oculta la alerta');
  const w2 = boot({ ...st, 'arraigo.geoAlert': w.localStorage.getItem('arraigo.geoAlert') }); gpsAt(w2, 4.7, -74.05); w2.E('render()');
  ok(!banner(w2), 'sigue oculta al volver a abrir la app');
  gpsAt(w2, 4.65, -74.1); w2.E('render()');
  ok(/Estás en Oficina/.test(w2.text()) && /alguien que construye 1 vez|Construyendo/.test(w2.text()), 'en otro lugar guardado sí avisa · ' + w2.E('placeAlertText(placeAlert())'));
  const w3 = boot({ ...st, 'arraigo.geoAlert': { place: 'Biblioteca', at: now - 5 * 3600e3 } }); gpsAt(w3, 4.7, -74.05); w3.E('render()');
  ok(!!banner(w3), 'pasadas 4 horas vuelve a avisar'); }

// 3 lugares sin ubicación, GPS impreciso o lejos: no hay alerta
{ const w = boot({ 'arraigo.hist': hist, 'arraigo.places': places, 'arraigo.settings': { seed: false } });
  gpsAt(w, 4.7, -74.05, 1800); w.E('render()'); ok(!banner(w), 'GPS impreciso: sin alerta');
  gpsAt(w, 4.0, -73.0); w.E('render()'); ok(!banner(w), 'lejos de todo lugar guardado: sin alerta');
  ok(w.E("places.find(p=>p.name==='Sofá').lat") == null, '(Sofá no tiene ubicación, nunca alerta)'); }

// 4 lugar guardado sin historial: pronóstico con tu etiqueta actual
// (el texto depende del pronóstico: desde v25, bajo el 60 % dice «Sesión difícil» sin porcentaje; lo que se prueba es la etiqueta)
{ const w = boot({ 'arraigo.hist': [ses('Estudiando', 'Biblioteca', 3)], 'arraigo.places': [...places, { name: 'Casa', lat: 4.6, lng: -74.08 }], 'arraigo.cfg': { tag: 'Leyendo' }, 'arraigo.settings': { seed: true } });
  gpsAt(w, 4.6, -74.08); w.E('render()');
  ok(/Estás en Casa/.test(w.text()) && !/has sido/.test(w.text()) && /(Pronóstico|Sesión difícil) para Leyendo/.test(w.text()), 'sin historial allí: usa tu etiqueta actual · ' + w.E('placeAlertText(placeAlert())')); }

// 5 con la app abierta vuelve a mirar el GPS y solo redibuja si cambió el lugar
{ let pos = { latitude: 4.0, longitude: -73.0, accuracy: 20 }, renders = 0;
  const w = boot({ 'arraigo.hist': hist, 'arraigo.places': places, 'arraigo.settings': { seed: false } }, (win) => {
    Object.defineProperty(win.navigator, 'geolocation', { value: { getCurrentPosition(okf) { okf({ coords: pos }); } }, configurable: true });
    Object.defineProperty(win.document, 'visibilityState', { value: 'visible', configurable: true });
  });
  w.E('const _r = render; render = () => { window.__n = (window.__n || 0) + 1; _r(); };');
  ok(!banner(w), 'lejos al abrir: sin alerta');
  w.__n = 0; w.E('watchPlace()'); ok(w.__n === 0, 'sin cambio de lugar no redibuja');
  pos = { latitude: 4.7, longitude: -74.05, accuracy: 15 }; w.E('watchPlace()');
  ok(w.__n === 1 && /Estás en Biblioteca/.test(w.text()), 'al llegar a Biblioteca con la app abierta, aparece la alerta'); }

console.log(fails ? fails + ' FALLAS' : 'TODO OK'); process.exit(fails ? 1 : 0);
