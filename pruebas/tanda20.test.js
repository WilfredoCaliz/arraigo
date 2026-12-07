// Tanda 20 · v25: consejo solo en lugares donde la etiqueta ocurre, motor de regresión logística, datos de ejemplo
// apagados por defecto y «Sesión difícil» en vez del porcentaje cuando el pronóstico es bajo.
const boot = require('./boot');
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
let seed = 20; const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const day = 864e5, t0 = Date.parse('2025-01-01T08:00:00Z');
const s = (i, tag, place, okv, extra = {}) => ({ at: t0 + i * day / 3 + 45 * 60e3, start: t0 + i * day / 3, from: 'E', ok: okv, elapsed: 45 * 60e3,
  sel: { tag, dur: 45, place, placeName: place || 'Sin ubicación', hour: 'Mañana', sp: 'Roble' }, ...extra });

// 1 Datos de ejemplo apagados por defecto; si los encendiste, se respeta
{ const w = boot({});
  ok(w.E('AR.seed()') === false && w.E('settings.seed') === false, 'sin ajustes guardados, los datos de ejemplo vienen apagados');
  const w2 = boot({ 'arraigo.settings': { seed: true } });
  ok(w2.E('AR.seed()') === true, 'si los encendiste, siguen encendidos'); }

// 2 El consejo no manda a un lugar donde la etiqueta nunca ocurre
{ const H = [];
  for (let i = 0; i < 14; i++) H.push(s(i, 'Entrenando', 'Gimnasio', true));               // el gimnasio siempre se completa
  for (let i = 14; i < 30; i++) H.push(s(i, 'Leyendo', 'Casa', i % 3 !== 0));               // leer en casa cuesta más
  const w = boot({ 'arraigo.hist': H, 'arraigo.settings': { seed: false } });
  const places = JSON.stringify(['Casa', 'Gimnasio']);
  ok(w.E(`AR.placeFits('Leyendo','Gimnasio',hist())`) === false && w.E(`AR.placeFits('Entrenando','Gimnasio',hist())`) === true, 'placeFits: Gimnasio sirve para Entrenando, no para Leyendo');
  const mk = w.E(`(()=>{ const h = hist(); const m = AR.markov({tag:'Leyendo',dur:45,place:'Gimnasio',hour:'Mañana'},'E',h).P, c = AR.markov({tag:'Leyendo',dur:45,place:'Casa',hour:'Mañana'},'E',h).P; return m > c; })()`);
  ok(mk, 'sin la regla, el modelo sí cree que leer en el Gimnasio rinde más (lugar disfrazado de etiqueta)');
  const sg = JSON.parse(w.E(`JSON.stringify(AR.suggest({tag:'Leyendo',dur:45,place:'Casa',hour:'Mañana'},'E',hist(),${places}))`));
  ok(!sg || !sg.changes.some((c) => c.k === 'place'), 'el consejo para Leyendo en Casa no propone el Gimnasio · ' + JSON.stringify(sg && sg.changes.map((c) => c.k + '→' + c.label)));
  // con 10 sesiones de Leyendo en la Biblioteca, la Biblioteca sí puede recomendarse
  const H2 = [...H]; for (let i = 30; i < 41; i++) H2.push(s(i, 'Leyendo', 'Biblioteca', true));
  const w2 = boot({ 'arraigo.hist': H2, 'arraigo.settings': { seed: false } });
  const sg2 = JSON.parse(w2.E(`JSON.stringify(AR.suggest({tag:'Leyendo',dur:45,place:'Casa',hour:'Mañana'},'E',hist(),['Casa','Gimnasio','Biblioteca']))`));
  ok(!!sg2 && sg2.changes.some((c) => c.k === 'place' && c.v === 'Biblioteca') && !sg2.changes.some((c) => c.v === 'Gimnasio'), 'con 10 sesiones de Leyendo allí, la Biblioteca sí se puede recomendar · ' + JSON.stringify(sg2 && sg2.changes.map((c) => c.k + '→' + c.label)));
  // el mapa «¿Cuánto y dónde?» tampoco marca como «mejor» un lugar ajeno a la etiqueta
  w.E(`savePlaces([{name:'Casa'},{name:'Gimnasio'}]); saveCfg({tag:'Leyendo',dur:45,place:'Casa',placeAuto:false});`);
  const best = w.E(`(()=>{ const c = context(); const d = document.createElement('div'); d.innerHTML = heatWhere(c); const m = [...d.querySelectorAll('.hmc')].find((b) => /mejor|sugerida/.test(b.textContent)); return m ? m.getAttribute('aria-label') : ''; })()`);
  ok(!/Gimnasio/.test(best), 'el mapa no marca el Gimnasio para Leyendo · «' + best + '»'); }

// 3 Regresión logística: no cuenta dos veces la evidencia de un lugar que repite la etiqueta
{ const TRUE = { Estudiando: 0.8, Meditando: 0.55, Leyendo: 0.65 }, MIX = [['Estudiando', 0.5], ['Meditando', 0.2], ['Leyendo', 0.3]], PB = { Estudiando: 0.95, Meditando: 0.1, Leyendo: 0.1 };
  const pick = () => { let r = rnd(), a = 0; for (const [t, p] of MIX) { a += p; if (r < a) return t; } return 'Leyendo'; };
  // El lugar no influye; la Biblioteca es casi solo de Estudiando. Promedio de 15 historiales de 1.500 sesiones:
  // una sola corrida de la logística es más ruidosa, pero en promedio no tiene el sesgo de Markov.
  const w = boot({ 'arraigo.settings': { seed: false } }), acc = { lb: 0, lc: 0, mb: 0, mc: 0 }, R = 15;
  for (let k = 0; k < R; k++) {
    const H = []; for (let i = 0; i < 1500; i++) { const tag = pick(); H.push(s(i, tag, rnd() < PB[tag] ? 'Biblioteca' : 'Casa', rnd() < TRUE[tag])); }
    w.E(`window.__H = ${JSON.stringify(H)}`);
    const r = JSON.parse(w.E(`(()=>{ const h = window.__H, m = AR.lrFit(h.filter((x) => x.from));
      const sel = (tag, pl) => ({ tag, dur: 45, place: pl, hour: 'Mañana' });
      return JSON.stringify({ lb: AR.lrProb(m, { from: 'E', sel: sel('Meditando', 'Biblioteca') }), lc: AR.lrProb(m, { from: 'E', sel: sel('Meditando', 'Casa') }),
        mb: AR.markov(sel('Meditando', 'Biblioteca'), 'E', h).P, mc: AR.markov(sel('Meditando', 'Casa'), 'E', h).P }); })()`));
    Object.keys(acc).forEach((x) => { acc[x] += r[x] / R; });
  }
  const pc_ = (x) => (x * 100).toFixed(1) + ' %';
  ok(Math.abs(acc.lb - acc.lc) < 0.025 && Math.abs(acc.lb - 0.55) < 0.03, `logística: Meditando en Biblioteca y en Casa casi igual en promedio (${pc_(acc.lb)} y ${pc_(acc.lc)}; real 55 %)`);
  ok(acc.mb - acc.mc > 0.08, `Markov sí los separa (${pc_(acc.mb)} y ${pc_(acc.mc)}): es el doble conteo que la logística evita`); }

// 4 Cuándo se activa el motor
{ const few = []; for (let i = 0; i < 60; i++) few.push(s(i, 'Leyendo', null, rnd() < 0.7));
  const w = boot({ 'arraigo.hist': few, 'arraigo.settings': { seed: false } });
  const e = JSON.parse(w.E(`JSON.stringify((({mode, gate}) => ({mode, why: gate.why}))(AR.engine(hist())))`));
  ok(e.mode === 'markov' && e.why === 'n', 'con 60 sesiones sigue Markov (pocas sesiones)');
  const ws = boot({ 'arraigo.hist': few, 'arraigo.settings': { seed: true } });
  ok(JSON.parse(ws.E(`JSON.stringify(AR.engine(hist()).gate.why)`)) === 'seed', 'con los datos de ejemplo activados sigue Markov');
  // muchas sesiones con efectos claros: se activa solo si acierta más que Markov en el 30 % reciente
  const P = { A: 0.9, B: 0.5, C: 0.7 }, H = [];
  for (let i = 0; i < 1500; i++) { const tag = ['A', 'B', 'C'][Math.floor(rnd() * 3)], dur = [25, 45, 90][Math.floor(rnd() * 3)];
    H.push({ ...s(i, tag, tag === 'A' ? 'Biblioteca' : rnd() < 0.5 ? 'Casa' : 'Biblioteca', rnd() < P[tag] - (dur === 90 ? 0.2 : 0)), sel: { tag, dur, place: tag === 'A' ? 'Biblioteca' : 'Casa', placeName: 'x', hour: 'Tarde', sp: 'Roble' } }); }
  const w2 = boot({ 'arraigo.hist': H, 'arraigo.settings': { seed: false } });
  const g = JSON.parse(w2.E(`JSON.stringify((({mode, gate}) => ({mode, why: gate.why, lr: gate.lr, mk: gate.mk, epv: gate.epv}))(AR.engine(hist())))`));
  ok(g.epv >= 10 && (g.mode === 'logit') === (g.lr < g.mk), `con 1.500 sesiones decide por el error: ${g.mode} (logística ${g.lr && g.lr.toFixed(4)}, Markov ${g.mk && g.mk.toFixed(4)}, ${g.epv.toFixed(1)} por peso)`);
  const f = JSON.parse(w2.E(`JSON.stringify(AR.forecast({tag:'B',dur:45,place:'Casa',hour:'Tarde'},'E',hist()))`));
  ok(f.engine === g.mode && f.contribs.length === 4 && f.P > 0 && f.P < 1, 'forecast() usa el motor activo y conserva el formato · ' + f.engine);
  const t0_ = Date.now(); for (let i = 0; i < 200; i++) w2.E(`AR.forecast({tag:'B',dur:45,place:'Casa',hour:'Tarde'},'E',hist())`);
  ok(Date.now() - t0_ < 3000, 'el motor se calcula una vez por historial: 200 pronósticos en ' + (Date.now() - t0_) + ' ms');
  w2.E(`go('forest')`); ok(/Motor en uso: (regresión logística|Markov)/.test(w2.text()) || /Motor en uso/.test(w2.E(`accuracyCard()`)), 'la tarjeta «¿Acierta el pronóstico?» dice qué motor está en uso'); }

// 5 Pronóstico bajo: «Sesión difícil», qué hacer y el plan viaja con la sesión
{ const H = []; for (let i = 0; i < 40; i++) H.push(s(i, 'Leyendo', 'Casa', i % 10 < 3));
  const st = { 'arraigo.hist': H, 'arraigo.settings': { seed: false }, 'arraigo.places': [{ name: 'Casa' }], 'arraigo.cfg': { tag: 'Leyendo', dur: 45, place: 'Casa', placeAuto: false } };
  const w = boot(st);
  w.E(`go('c1')`); const t = w.text(), p = w.E('context().pct');
  ok(p < 60 && /Sesión difícil/.test(t) && !/de éxito/.test(t) && !t.includes(p + ' %'), `paso 1 con ${p} %: dice «Sesión difícil» y no da el porcentaje`);
  ok(!!w.document.getElementById('lowPlan'), 'pide el plan «Si…, entonces…»');
  w.E(`go('c2')`); const t2 = w.text();
  ok(/Sesión difícil/.test(t2) && !/de todos modos/.test(t2) && !/Pronóstico de \d/.test(t2), 'paso 2 sin veredicto ni «Plantar de todos modos»');
  const ta = w.document.getElementById('lowPlan'); ta.value = 'Si me distraigo, entonces vuelvo a la página'; ta.dispatchEvent(new w.Event('input', { bubbles: true }));
  w.E('A.plant ? A.plant() : plant()');
  ok(/Si–entonces: Si me distraigo/.test(w.E(`(read(K.active)||{}).note||''`)), 'el plan queda en la sesión activa');
  w.E('finish(true, 45*60e3)');
  const last = JSON.parse(w.E(`JSON.stringify(hist().slice(-1)[0])`));
  ok(last.note === 'Si–entonces: Si me distraigo, entonces vuelvo a la página' && w.E('syncRow(hist().slice(-1)[0]).note') === last.note, 'al terminar, el plan se guarda como nota y viaja a la hoja');
  // con un experimento activo en la etiqueta no se pide el plan: manda la condición
  const wx = boot({ ...st, 'arraigo.exps': [{ id: 'x1', name: 'Prueba', tag: 'Leyendo', status: 'active', conds: ['ctl', 'vis'], assign: 'session', start: Date.now() }] });
  wx.E(`go('c1')`);
  ok(!wx.document.getElementById('lowPlan') && /Tu experimento «Prueba» decide cómo te preparas hoy/.test(wx.text()), 'con experimento activo no pide el plan'); }

console.log(fails ? fails + ' FALLAS' : 'TODO OK'); process.exit(fails ? 1 : 0);
