const boot = require('./boot'); let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
// 1 hora real
{ const now = Date.now(), startAt = now - 3 * 3600e3;
  const w = boot({ 'arraigo.active': { from: 'E', sel: { tag: 'Estudiando', dur: 60, place: 'Biblioteca', hour: 'Tarde', sp: 'Roble', placeName: 'Biblioteca' }, pct: 70, startAt, seen: startAt + 20 * 60e3, hiddenAt: startAt + 20 * 60e3, startTime: '12:00', deep: false } });
  const h = JSON.parse(w.localStorage.getItem('arraigo.hist'))[0];
  ok(h.at === startAt + 3600e3 && h.start === startAt, 'fin real = inicio + 60 min (diff ' + Math.round((h.at - startAt - 3600e3) / 60000) + ' min)');
  ok(JSON.parse(w.localStorage.getItem('arraigo.last')).at === startAt + 3600e3, 'estado de partida usa el fin real'); }
// 1b abandono al salir con Deep Focus: fin = momento en que saliste
{ const now = Date.now(), startAt = now - 3600e3, away = startAt + 20 * 60e3;
  const w = boot({ 'arraigo.active': { from: 'E', sel: { tag: 'Estudiando', dur: 60, place: null, hour: 'Tarde', sp: 'Roble', placeName: 'Lugar nuevo' }, pct: 70, startAt, seen: away, hiddenAt: away, startTime: '12:00', deep: true } });
  const h = JSON.parse(w.localStorage.getItem('arraigo.hist'))[0];
  ok(!h.ok && h.at === away && h.start === startAt, 'abandono fechado al salir'); }
const gpsAt = (w, lat, lng, acc = 20) => w.E(`gps.status='ok'; gps.lat=${lat}; gps.lng=${lng}; gps.acc=${acc}; gps.at=Date.now();`);
// Los consejos dependen de la franja horaria: estas pruebas fijan el reloj a las 21:00 para no depender de cuándo se corren.
const noche = (win) => { const RD = win.Date, b = new RD(); b.setHours(21, 0, 0, 0); const off = b.getTime() - RD.now();
  class D extends RD { constructor(...a) { if (a.length) super(...a); else super(RD.now() + off); } static now() { return RD.now() + off; } }
  win.Date = D; };
// 2 consejo de lugar sin confirmar
{ const w = boot({ 'arraigo.settings': { seed: true } }, noche);
  gpsAt(w, 4.6, -74.08);
  w.E(`savePlaces([{name:'Biblioteca'},{name:'Oficina'},{name:'Escritorio'},{name:'Sofá', lat:4.6, lng:-74.08}]); saveCfg({tag:'Estudiando',dur:25}); go('c2');`);
  const t = w.text();
  // Pronóstico bajo: «Sesión difícil» con qué hacer, sin el porcentaje como veredicto (v25).
  ok(/Sesión difícil\. En Biblioteca sería más fácil/.test(t) && !/Aplicar: el lugar/.test(t) && !/Pronóstico de \d/.test(t), 'lugar no confirmado: texto sin botón · «' + (t.match(/Sesión difícil[^.]*\.[^.]*\./) || [''])[0] + '»');
  w.E('A.applyFix(); A.plant();');
  ok(w.E('read(K.active).sel.place') === 'Sofá' && w.E("places.find(p=>p.name==='Biblioteca').lat") == null, 'la sesión queda en Sofá y Biblioteca no recibe coordenadas'); }
// 2b lugar + duración sin confirmar: botón aplica solo duración
{ const w = boot({ 'arraigo.settings': { seed: true } }, noche); gpsAt(w, 4.6, -74.08);
  w.E(`savePlaces([{name:'Biblioteca'},{name:'Oficina'},{name:'Escritorio'},{name:'Sofá', lat:4.6, lng:-74.08}]);`);
  let found = null;
  for (const tag of ['Estudiando','Leyendo','Aprendiendo','Negociando','Construyendo']) for (const dur of [25,45,60,90,120]) {
    w.E(`saveCfg({tag:${JSON.stringify(tag)},dur:${dur}})`);
    const a = JSON.parse(w.E(`(()=>{const c=context();const a=c.pct<60?advice(c.sel,c.from,c.h):null;return JSON.stringify(a&&{n:a.sg&&a.sg.changes.length,ap:a.apply&&a.apply.changes.map(x=>x.k),p:a.placeOk})})()`));
    if (a && a.n === 2 && !found) found = { tag, dur, a };
  }
  if (found) { w.E(`saveCfg({tag:${JSON.stringify(found.tag)},dur:${found.dur}}); go('c2');`); const t = w.text();
    ok(JSON.stringify(found.a.ap) === '["dur"]' && /Sin cambiar de lugar, ayuda cambiar la duración a/.test(t) && /Aplicar: la duración a/.test(t), 'lugar+duración: el botón aplica solo la duración · ' + (t.match(/Sesión difícil[^]*?Aplicar: la duración a \S+ min/) || [''])[0].slice(0, 200));
    w.E('A.applyFix()'); ok(w.E('context().ap.place') === 'Sofá' && w.E('cfg.dur') === 25, 'tras aplicar: cambia duración, no lugar');
  } else ok(false, 'no se encontró caso lugar+duración'); }
// 3 lugar confirmado por GPS: botón y vuelve a automático
{ const w = boot({ 'arraigo.settings': { seed: true } }, noche); gpsAt(w, 4.7, -74.05);
  w.E(`savePlaces([{name:'Biblioteca', lat:4.7, lng:-74.05},{name:'Oficina'},{name:'Escritorio'},{name:'Sofá', lat:4.6, lng:-74.08}]); saveCfg({tag:'Estudiando',dur:25, place:'Sofá', placeAuto:false}); go('c2');`);
  const t = w.text(); ok(/Más fácil si cambias el lugar a Biblioteca/.test(t) && /Aplicar: el lugar a Biblioteca/.test(t), 'lugar confirmado: con botón');
  w.E('A.applyFix()'); ok(w.E('cfg.placeAuto') === true && w.E('context().ap.place') === 'Biblioteca', 'aplicar → lugar automático por GPS (Biblioteca)'); }
// 3b GPS impreciso no asigna lugar
{ const w = boot({}); gpsAt(w, 4.7, -74.05, 1800);
  w.E(`savePlaces([{name:'Biblioteca', lat:4.7, lng:-74.05},{name:'Sofá'}]); saveCfg({place:'Sofá', placeAuto:true});`);
  ok(/imprecisa/.test(w.E('context().ap.label')) && w.E('gpsMatch()') === null, 'GPS ±1,8 km: no reconoce lugar · ' + w.E('context().ap.label')); }
// 4 lugares: renombrar, fijar, quitar, borrar
{ const w = boot({ 'arraigo.hist': [{ at: Date.now() - 1e6, start: Date.now() - 4e6, from: 'R', sel: { tag: 'Estudiando', dur: 45, place: 'Sofá', placeName: 'Sofá', hour: 'Tarde' }, ok: true, elapsed: 2.7e6 }], 'arraigo.places': [{ name: 'Sofá' }, { name: 'Oficina', lat: 1, lng: 1 }] });
  gpsAt(w, 4.6, -74.08); w.E("go('places'); A.editPlace('Sofá'); ui.draft='Sala'; A.renamePlace();");
  ok(w.E("hist()[0].sel.place") === 'Sala' && w.E("placeNames().join()") === 'Sala,Oficina' && /Renombré «Sofá» como «Sala» en 1 sesión/.test(w.text()), 'renombrar lugar actualiza historial');
  w.E("A.editPlace('Sala'); A.pinPlace();"); ok(w.E("places[0].lat") === 4.6, 'fijar aquí');
  w.E("A.unpinPlace();"); ok(w.E("places[0].lat") === undefined, 'quitar ubicación');
  w.E("A.editPlace('Oficina'); ui.draft='Sala'; A.renamePlace();"); ok(/Ya tienes un lugar con ese nombre/.test(w.text()), 'nombre repetido rechazado');
  w.E("A.askDelPlace(); A.delPlace();"); ok(w.E("placeNames().join()") === 'Sala' && w.E('hist().length') === 1, 'borrar lugar conserva sesiones'); }
// 5 copia de seguridad
{ const w = boot({ 'arraigo.hist': [{ at: 1, sel: { tag: 'X' }, ok: true }], 'arraigo.sync': { url: 'https://script.google.com/macros/s/a/exec?k=SECRETO' }, 'arraigo.cfg': { tag: 'X' } });
  const b = w.E('JSON.stringify(backupData())'); ok(!/SECRETO/.test(b) && /arraigo.hist/.test(b), 'la copia no lleva la clave del receptor');
  const w2 = boot({ 'arraigo.hist': [], 'arraigo.sync': { url: 'https://script.google.com/macros/s/a/exec?k=SECRETO' } });
  w2.E(`importBackupText(${JSON.stringify(b)})`); ok(/tiene 1 sesión/.test(w2.text()), 'restaurar pide confirmación');
  try { w2.E('A.restoreBackup()'); } catch (e) {}
  ok(JSON.parse(w2.localStorage.getItem('arraigo.hist')).length === 1 && /SECRETO/.test(w2.localStorage.getItem('arraigo.sync')), 'restaurado y conserva la sincronización'); }
// 6 fallo de guardado visible
{ const w = boot({}); w.E("Storage.prototype.setItem = function(){ const e = new Error('lleno'); e.name='QuotaExceededError'; throw e; }; write(K.hist, [1]); render();");
  ok(/No pude guardar en este teléfono/.test(w.text()), 'aviso si falla el guardado'); }
console.log(fails ? fails + ' FALLAS' : 'TODO OK'); process.exit(fails ? 1 : 0);
