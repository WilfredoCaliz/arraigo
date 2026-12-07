// Tanda 19 · Casos límite (revisión de código, OBS-01, OBS-02 y OBS-05).
// 1) Una copia de seguridad con sesiones dañadas no se restaura y no borra nada. 2) Una fila sin «sel» guardada en el
// teléfono no impide abrir la app. 3) Bordes de las duraciones. 4) «Ajustar pesos» con 3.000 sesiones termina en un
// tiempo razonable. 5) rotarClave() en el receptor invalida la clave anterior.
const boot = require('./boot');
const fs = require('fs'), path = require('path'), vm = require('vm');
const R = path.join(__dirname, '..') + '/';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

const good = (i, extra = {}) => ({ at: Date.parse('2026-11-01T12:00:00Z') + i * 864e5, start: Date.parse('2026-11-01T11:15:00Z') + i * 864e5, from: 'E', ok: true, elapsed: 45 * 60e3,
  sel: { tag: 'Estudiando', dur: 45, place: 'Biblioteca', placeName: 'Biblioteca', hour: 'Mañana', sp: 'Roble' }, ...extra });
const mine = [good(0), good(1, { ok: false, from: 'F' })];
const copy = (rows, more = {}) => JSON.stringify({ app: 'arraigo', v: 1, at: Date.now(), data: { 'arraigo.hist': typeof rows === 'string' ? rows : JSON.stringify(rows), 'arraigo.cfg': JSON.stringify({ tag: 'Leyendo' }), ...more } });
const phone = () => boot({ 'arraigo.hist': mine, 'arraigo.cfg': { tag: 'Estudiando' }, 'arraigo.sync': { url: 'https://script.google.com/macros/s/a/exec?k=SECRETO' } });
const intact = (w) => w.localStorage.getItem('arraigo.hist') === JSON.stringify(mine) && JSON.parse(w.localStorage.getItem('arraigo.cfg')).tag === 'Estudiando';

// 1 copias dañadas: se rechazan con el motivo y el historial del teléfono queda igual
const broken = [
  ['una sesión sin «sel»', copy([good(0), { at: 1, ok: true }]), /1 sesión dañada \(la n\.º 2: le faltan la etiqueta/],
  ['duración 0', copy([good(0, { sel: { ...good(0).sel, dur: 0 } })]), /la duración no es un número de minutos/],
  ['duración negativa', copy([good(0, { sel: { ...good(0).sel, dur: -5 } })]), /la duración no es un número/],
  ['duración de texto', copy([good(0, { sel: { ...good(0).sel, dur: '45' } })]), /la duración no es un número/],
  ['estado de partida desconocido', copy([good(0, { from: 'X' })]), /no es E, F ni R/],
  ['«ok» como texto', copy([good(0, { ok: 'true' })]), /no dice si se completó/],
  ['sin hora de fin', copy([good(0, { at: undefined })]), /la hora en que terminó no es válida/],
  ['una fila que no es sesión', copy([good(0), 5, good(2)]), /la n\.º 2: no es una sesión/],
  ['varias dañadas', copy([{ ok: true }, good(1), { ok: true }]), /2 sesiones dañadas \(la n\.º 1/],
  ['historial que no es una lista', copy('{"a":1}'), /El historial de esta copia está dañado/],
  ['historial que no es JSON', copy('[{"at":'), /El historial de esta copia está dañado/],
  ['lugares que no son una lista', copy([good(0)], { 'arraigo.places': '{"x":1}' }), /Los ajustes de esta copia están dañados/],
  ['no es una copia de Arraigo', JSON.stringify({ app: 'otra', data: {} }), /no es una copia de Arraigo/]
];
broken.forEach(([name, text, why]) => {
  const w = phone();
  w.E(`importBackupText(${JSON.stringify(text)})`);
  const t = w.text();
  ok(why.test(t) && w.E('ui.restore') === null && !w.document.querySelector('[data-act=restoreBackup]'), 'copia rechazada · ' + name);
  ok(intact(w) && /SECRETO/.test(w.localStorage.getItem('arraigo.sync')), 'nada se borró · ' + name);
});
{ const w = phone();
  ok(/No la restauré: tu historial sigue igual/.test((w.E(`importBackupText(${JSON.stringify(broken[0][1])})`), w.text())), 'el aviso dice que tu historial sigue igual'); }

// 1b aunque algo salte la revisión de la pantalla, restoreBackup vuelve a revisar antes de borrar
{ const w = phone();
  w.E(`ui.restore = JSON.parse(${JSON.stringify(broken[0][1])}); A.restoreBackup();`);
  ok(intact(w) && /sesión dañada/.test(w.text()), 'restoreBackup no borra nada con una copia dañada'); }

// 1c una copia sana se sigue restaurando (con sesiones de Arraigo y de Forest, y una antigua sin estado de partida)
{ const rows = [good(0), good(1, { src: 'forest', from: 'R', durEst: true }), { at: 5, sel: { tag: 'X' }, ok: true }];
  const w = phone();
  w.E(`importBackupText(${JSON.stringify(copy(rows))})`);
  ok(/tiene <b>3<\/b> sesiones/.test(w.html()) && !!w.document.querySelector('[data-act=restoreBackup]'), 'copia sana: muestra 3 sesiones y pide confirmar');
  try { w.E('A.restoreBackup()'); } catch (e) {}
  ok(JSON.parse(w.localStorage.getItem('arraigo.hist')).length === 3 && JSON.parse(w.localStorage.getItem('arraigo.cfg')).tag === 'Leyendo', 'copia sana restaurada'); }

// 2 filas rotas ya guardadas en el teléfono: la app abre y las ignora
{ const w = boot({ 'arraigo.hist': [good(0), { at: 2, ok: true }, 5, null, { at: 3, ok: true, sel: [1] }, good(1)], 'arraigo.cfg': { tag: 'Estudiando' } });
  let opened = true; try { w.E("go('c1'); go('forest'); go('yo'); go('c1');"); } catch (e) { opened = false; }
  ok(opened && w.E('hist().length') === 2, 'abre con filas sin «sel» y solo usa las 2 sesiones sanas');
  let model = true; try { w.E("AR.counts('tag', 'Estudiando', 'E', hist()); AR.usage('Biblioteca', hist()); AR.totals(hist()); AR.backtest(hist());"); } catch (e) { model = false; }
  ok(model, 'counts, usage, totals y backtest no fallan con lo que devuelve hist()');
  ok(!/undefined|NaN/.test(w.text()), 'sin undefined ni NaN en pantalla'); }
{ const w = boot({ 'arraigo.hist': { a: 1 } });
  let opened = true; try { w.E("go('c1')"); } catch (e) { opened = false; }
  ok(opened && w.E('Array.isArray(hist()) && hist().length === 0'), 'un historial que no es lista se lee como vacío'); }

// 3 bordes de la duración: el deslizador (10–120, de 5 en 5) siempre cae en una franja conocida
{ const w = boot({});
  const cases = [[10, '25'], [25, '25'], [26, '45'], [45, '45'], [46, '60'], [60, '60'], [61, '90'], [120, '90']];
  ok(cases.every(([d, k]) => w.E(`AR.bucket(${d})`) === k), 'bucket: 25→25, 26→45, 45→45, 46→60, 60→60, 61→90');
  const slider = Array.from({ length: 23 }, (_, i) => 10 + i * 5);
  ok(slider.every((d) => w.E('AR.DUR.keys').includes(w.E(`AR.bucket(${d})`))), 'cada valor del deslizador (10 a 120) cae en una franja conocida'); }

// 4 «Ajustar pesos» con 3.000 sesiones: termina en menos de 20 s en Node (en el teléfono puede tardar más)
{ const ctx = vm.createContext({});
  vm.runInContext(fs.readFileSync(R + 'model.js', 'utf8') + '\n;this.AR = AR;', ctx);
  const AR = ctx.AR; let s = 7; const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const pick = (a) => a[Math.floor(rnd() * a.length)], list = []; let t = Date.parse('2023-12-01'), prev = null;
  for (let i = 0; i < 3000; i++) {
    t += 3600e3 * (2 + rnd() * 20); const h = { at: t + 45 * 60e3, start: t, ok: rnd() < 0.8, from: !prev ? 'R' : t - prev.at > 864e5 ? 'R' : prev.ok ? 'E' : 'F',
      sel: { tag: pick(['Estudiando', 'Leyendo', 'Construyendo']), dur: pick([25, 45, 60, 90]), place: pick(['Biblioteca', 'Oficina', null]), hour: pick(AR.HOURS) } };
    list.push(h); prev = h;
  }
  const t0 = Date.now(), r = AR.tune(list), ms = Date.now() - t0;
  ok(r && r.w && r.n > 0 && ms < 20000, `tune con 3.000 sesiones: ${ms.toLocaleString('es-CO')} ms (límite 20.000)`); }

// 5 receptor: rotarClave() cambia la clave y la anterior deja de servir
const receptor = (url) => { const props = {}, logs = [];
  const ctx = vm.createContext({
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = v; }, deleteProperty: (k) => { delete props[k]; } }) },
    Utilities: { getUuid: () => require('crypto').randomUUID() },
    Logger: { log: (x) => logs.push(String(x)) },
    ScriptApp: { getService: () => ({ getUrl: () => url }) },
    ContentService: { createTextOutput: (s) => ({ setMimeType: () => s }), MimeType: { JSON: 'json' } }
  });
  vm.runInContext(fs.readFileSync(R + 'receptor/Receptor.gs', 'utf8') + '\n;this.clave_ = clave_;', ctx);
  return { ctx, props, logs }; };
// Desde el editor, getUrl() suele dar la URL de prueba (/dev), que no sirve para Arraigo: se muestra la clave y dónde está la /exec.
{ const { ctx, props, logs } = receptor('https://script.google.com/macros/s/DEV/dev');
  ctx.rotarClave();
  ok(logs.includes('Clave: ' + props.CLAVE) && logs.some((l) => /termina en \/exec/.test(l)) && !logs.some((l) => /\/dev\?k=/.test(l)), 'con URL /dev: muestra la clave y dónde está la URL /exec, nunca una URL /dev con clave'); }
{ const props = {}, logs = [];
  const ctx = vm.createContext({
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = v; }, deleteProperty: (k) => { delete props[k]; } }) },
    Utilities: { getUuid: () => require('crypto').randomUUID() },
    Logger: { log: (x) => logs.push(String(x)) },
    ScriptApp: { getService: () => ({ getUrl: () => 'https://script.google.com/macros/s/ABC/exec' }) },
    ContentService: { createTextOutput: (s) => ({ setMimeType: () => s }), MimeType: { JSON: 'json' } }
  });
  vm.runInContext(fs.readFileSync(R + 'receptor/Receptor.gs', 'utf8') + '\n;this.clave_ = clave_;', ctx);
  const old = ctx.clave();
  ok(ctx.clave_({ parameter: { k: old } }) === true, 'la clave inicial sirve');
  ctx.rotarClave();
  const nueva = props.CLAVE;
  ok(nueva && nueva !== old && /^[0-9a-f]{32}$/.test(nueva), 'rotarClave genera otra clave de 32 caracteres');
  ok(ctx.clave_({ parameter: { k: old } }) === false && ctx.clave_({ parameter: { k: nueva } }) === true, 'la clave anterior deja de servir y la nueva sí');
  ok(logs.some((l) => l === 'https://script.google.com/macros/s/ABC/exec?k=' + nueva), 'el registro muestra la URL nueva para pegar en Arraigo');
  ok(JSON.parse(ctx.doPost({ parameter: { k: old }, postData: { contents: '{"rows":[]}' } })).error === 'token', 'doPost rechaza la clave anterior'); }

console.log(fails ? fails + ' FALLAS' : 'TODO OK'); process.exit(fails ? 1 : 0);
