// Tanda 23 · lectura de las sesiones del widget (pestaña «Widget» a través del receptor con clave).
const boot = require('./boot');
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const H = 3600e3, T0 = Date.UTC(2026, 11, 20, 13);
const app = (startH, min, okk) => ({ start: T0 + startH * H, at: T0 + startH * H + min * 60e3, elapsed: min * 60e3, ok: okk, from: 'E', sel: { tag: 'Construyendo', dur: min, place: 'Biblioteca', placeName: 'Biblioteca', hour: 'Mañana' } });
const wrow = (n, startH, min, state, extra = {}) => ({ id: 'w' + String(1700000000000 + n), start: T0 + startH * H, end: T0 + startH * H + min * 60e3, tag: 'Entrenando', plan: min, real: min, ok: state === 'completada', state, place: 'Gimnasio', band: 'Mañana', from: 'R', reason: state === 'abandonada' ? 'Rendición desde el widget' : '', ...extra });
const URL0 = 'https://script.google.com/macros/s/X/exec?k=abc';
const store = (h, sync = { url: URL0 }) => ({ 'arraigo.settings': { seed: false, bands: 2 }, 'arraigo.hist': h, 'arraigo.sync': sync });
const H_ = (w) => JSON.parse(w.localStorage.getItem('arraigo.hist'));
const S_ = (w) => JSON.parse(w.localStorage.getItem('arraigo.sync'));
let calls = [];
const withFetch = (reply) => (w) => { w.fetch = async (u, o) => { calls.push({ u: String(u), o }); if (/leer=widget/.test(String(u))) return { json: async () => reply }; return { json: async () => ({ ok: true, added: 0, updated: 0 }) }; }; };

(async () => {
  // 1 trae las terminadas, ignora las «iniciada», reconstruye el estado de partida y no duplica
  { calls = [];
    const reply = { ok: true, hasta: 5000, rows: [wrow(1, 2, 30, 'completada'), wrow(2, 3, 30, 'abandonada'), wrow(3, 4, 30, 'iniciada'), wrow(1, 2, 30, 'completada')] };
    const w = boot(store([app(0, 30, false)]), withFetch(reply));
    const n = await w.E('pullWidget(true)');
    const h = H_(w), ws = h.filter((x) => x.src === 'widget');
    ok(n === 2 && ws.length === 2, 'suma 2 terminadas y omite la iniciada y el duplicado · ' + n);
    ok(ws[0].from === 'F' && ws[1].from === 'E', 'estado de partida reconstruido con el historial completo: F y luego E · ' + ws.map((x) => x.from));
    ok(ws[0].ok === true && ws[1].ok === false && ws[1].reason === 'Rendición desde el widget', 'completada como éxito y rendida como abandono, con su motivo');
    ok(ws[0].sel.tag === 'Entrenando' && ws[0].sel.dur === 30 && ws[0].sel.placeName === 'Gimnasio' && ws[0].wid === 'w1700000000001', 'etiqueta, duración, lugar e id «w…» conservados');
    ok(/leer=widget/.test(calls[0].u) && /k=abc/.test(calls[0].u) && /desde=0/.test(calls[0].u), 'pide con la clave de la URL guardada y desde 0');
    ok(S_(w).widgetAt === 5000 && S_(w).widgetAdded === 2, 'guarda hasta dónde leyó');
    const last = JSON.parse(w.localStorage.getItem('arraigo.last'));
    ok(last && last.state === 'F', 'la próxima sesión de la app parte del resultado del widget (rendida → F)');
    ok(w.E("syncId(hist().find(h => h.src === 'widget'))") === 'w1700000000001', 'al reenviarse a «Sesiones» conserva su id');
    // una segunda lectura con las mismas filas no duplica
    const n2 = await w.E('pullWidget(true)');
    ok(n2 === 0 && H_(w).filter((x) => x.src === 'widget').length === 2, 'una segunda lectura no duplica'); }

  // 2 lee desde la última marca
  { calls = [];
    const w = boot(store([], { url: URL0, widgetAt: 777 }), withFetch({ ok: true, hasta: 900, rows: [] }));
    await w.E('pullWidget(true)');
    ok(/desde=777/.test(calls[0].u) && S_(w).widgetAt === 900, 'pide solo lo nuevo desde la última marca'); }

  // 3 sin receptor conectado no pide nada; con clave mala guarda el error y no toca el historial
  { calls = [];
    const w = boot({ 'arraigo.settings': { seed: false, bands: 2 }, 'arraigo.hist': [app(0, 30, true)] }, withFetch({ ok: true, rows: [wrow(1, 2, 30, 'completada')] }));
    ok((await w.E('pullWidget(true)')) === 0 && !calls.some((c) => /leer=widget/.test(c.u)), 'sin receptor conectado no pide nada');
    const w2 = boot(store([app(0, 30, true)]), withFetch({ ok: false, app: 'arraigo-receptor' }));
    ok((await w2.E('pullWidget(true)')) === 0 && /clave/.test(S_(w2).widgetError) && H_(w2).length === 1, 'clave mala: avisa y no toca el historial'); }

  // 4 rechaza ids y fechas inválidos
  { const w = boot(store([]), withFetch({ ok: true, rows: [wrow(1, 2, 30, 'completada', { id: 'a123' }), wrow(2, 2, 30, 'completada', { end: 0 })] }));
    ok((await w.E('pullWidget(true)')) === 0, 'rechaza ids que no son del widget y fechas inválidas'); }

  // 5 la pantalla de sincronización muestra la revisión del widget
  { const w = boot(store([], { url: URL0, widgetPull: T0, widgetAdded: 3 }), withFetch({ ok: true, rows: [] }));
    w.E("go('sync')");
    ok(/Widget: revisado .* 3 sesiones nuevas/.test(w.text()), 'Sincronizar muestra «Widget: revisado … 3 sesiones nuevas»'); }

  console.log(fails ? fails + ' FALLAS' : 'TODO OK'); process.exit(fails ? 1 : 0);
})();
