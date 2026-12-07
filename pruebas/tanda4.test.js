const boot = require('./boot'); let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const tags = ['Estudiando', 'Leyendo', 'Reflexionando', 'Descansando'], places = ['Biblioteca', 'Sofá', null], hours = ['Mañana', 'Tarde', 'Noche'];
const pOk = { Estudiando: 0.85, Leyendo: 0.7, Reflexionando: 0.5, Descansando: 0.25 };
const H = []; let t = Date.now() - 400 * 86400e3, prev = null;
for (let i = 0; i < 400; i++) { const tag = tags[Math.floor(rnd() * 4)], dur = [25, 45, 60, 90][Math.floor(rnd() * 4)], ok_ = rnd() < pOk[tag] - (dur > 60 ? 0.15 : 0); t += 86400e3 * (0.3 + rnd() * 0.9);
  const from = !prev ? 'R' : t - prev > 86400e3 ? 'R' : H[H.length - 1].ok ? 'E' : 'F';
  H.push({ at: t + dur * 60e3, start: t, from, sel: { tag, dur, place: places[Math.floor(rnd() * 3)], placeName: 'x', hour: hours[Math.floor(rnd() * 3)] }, ok: ok_, elapsed: dur * 60e3, src: 'forest' }); prev = t + dur * 60e3; }
const w = boot({ 'arraigo.hist': H, 'arraigo.settings': { seed: false, bands: 2 } });
// equivalencia con el motor de Markov (backtest() lo evalúa a él; forecast() puede usar la regresión logística desde v25)
const diff = w.E(`(()=>{ const L = hist(); const r = []; let mx = 0; const bt = AR.backtest(L); let j = 0;
  for (let i = 0; i < L.length; i++) { if (!L[i].from) continue; const p = AR.markov(L[i].sel, L[i].from, L.slice(0, i)).P; r.push(p); }
  return JSON.stringify({ n: r.length, bt: bt.n }); })()`);
const eq = w.E(`(()=>{ const L = hist(); let mx = 0; const preds = [];
  const tab = AR.backtest(L); // recompute per-item via tiny wrapper
  for (let i = 0; i < L.length; i += 37) { const one = AR.backtest(L, AR.W, i, i + 1); const p = AR.markov(L[i].sel, L[i].from, L.slice(0, i)).P; mx = Math.max(mx, Math.abs(Math.sqrt(one.brier) - Math.abs(p - (L[i].ok ? 1 : 0)))); }
  return mx; })()`);
ok(eq < 1e-9, 'backtest = Markov sesión por sesión (dif. máx ' + eq + ') ' + diff);
const r = JSON.parse(w.E('JSON.stringify(AR.backtest(hist()))'));
ok(r.brier < r.base, `Brier del modelo ${r.brier.toFixed(3)} < solo estado de partida ${r.base.toFixed(3)}`);
w.E("go('forest')"); const tx = w.document.getElementById('app').textContent;
ok(/¿Acierta el pronóstico\?/.test(tx) && /Probé el pronóstico con tus 400 sesiones/.test(tx) && /TramoDijoPasóSesiones/.test(tx), 'tarjeta en Bosque y estadísticas');
const t0 = Date.now(); w.E('A.tuneW()'); const ms = Date.now() - t0;
const tn = JSON.parse(w.E('JSON.stringify(ui.tuned)'));
ok(tn && tn.n > 50 && typeof tn.test === 'number', `ajuste 70/30 en ${ms} ms: actual ${tn.current.toFixed(3)} → ajustado ${tn.test.toFixed(3)} · ${JSON.stringify(tn.w)}`);
if (tn.test < tn.current - 0.001) { w.E('A.useTune()'); ok(w.E('JSON.stringify(settings.weights)') === JSON.stringify(tn.w) && /\(ajustados\)/.test(w.document.getElementById('app').textContent), 'usar pesos ajustados');
  w.E('A.resetW()'); ok(w.E('AR.W.place') === 0.7 && w.E('settings.weights') === null, 'volver a los originales'); }
const w2 = boot({ 'arraigo.settings': { seed: true } }); w2.E("go('forest')"); ok(/Hace falta más historial/.test(w2.document.getElementById('app').textContent), 'con poco historial lo dice');
console.log(fails ? fails + ' FALLAS' : 'TODO OK'); process.exit(fails ? 1 : 0);
