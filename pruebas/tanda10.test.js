// Tanda 10 · experimentos: crear, asignar la condición, cumplirla antes de plantar y registrarla en la sesión.
const boot = require('./boot');
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const base = { 'arraigo.settings': { seed: false }, 'arraigo.cfg': { tag: 'Estudiando', customTags: ['Estudiando', 'Leyendo'], dur: 25, placeAuto: false, place: 'Biblioteca' }, 'arraigo.places': [{ name: 'Biblioteca' }] };
const click = (w, sel) => { const el = w.document.querySelector(sel); if (!el) throw new Error('no encontré ' + sel); el.click(); };
const typeIn = (w, id, v) => { const el = w.document.getElementById(id); el.value = v; el.dispatchEvent(new w.Event('input', { bubbles: true })); };
const DAY = 864e5;

// 1 crear un experimento desde el menú
{ const w = boot(base);
  w.E("go('yo')"); ok(!!w.document.querySelector('[data-act=go][data-arg=exps]'), '«Yo» tiene «Experimentos»');
  w.E("go('exps')"); click(w, '[data-act=expNew]');
  typeIn(w, 'expName', 'Visualizar o planificar');
  click(w, '[data-act=expCondT][data-arg=vis]'); click(w, '[data-act=expCondT][data-arg=obs]'); click(w, '[data-act=expCondT][data-arg=plan]');
  click(w, '[data-act=expCreate]');
  ok(/al menos dos condiciones/.test(w.text()), 'pide al menos dos condiciones');
  click(w, '[data-act=expCondT][data-arg=vis]'); click(w, '[data-act=expCreate]');
  const xs = JSON.parse(w.localStorage.getItem('arraigo.exps'));
  ok(xs.length === 1 && xs[0].tag === 'Estudiando' && xs[0].conds.join() === 'vis,ctl' && xs[0].assign === 'random' && xs[0].status === 'active', 'crea el experimento activo · ' + JSON.stringify(xs[0].conds));
  ok(/Visualizar o planificar/.test(w.text()) && /Aún sin sesiones/.test(w.text()), 'lo muestra sin sesiones todavía');
  click(w, '[data-act=expNew]');
  ok(/Estudiando · en curso/.test(w.text()), 'la etiqueta ocupada aparece como «en curso»');
  click(w, '[data-act=expTag][data-arg=Estudiando]'); click(w, '[data-act=expCreate]');
  ok(JSON.parse(w.localStorage.getItem('arraigo.exps')).length === 1, 'no deja dos experimentos activos en la misma etiqueta'); }

// 2 semanas alternas: la condición depende de la semana desde el inicio
{ const now = Date.now();
  const x = (start) => ({ id: 'xA', name: 'Prueba', tag: 'Estudiando', conds: ['vis', 'plan', 'ctl'], assign: 'week', laws: [], hyp: '', start, status: 'active' });
  const w = boot({ ...base, 'arraigo.exps': [x(now)] });
  ok(w.E("expPending(exps()[0]).cond") === 'vis', 'semana 0 → Visualizar');
  const w1 = boot({ ...base, 'arraigo.exps': [x(now - 7 * DAY)] });
  ok(w1.E("expPending(exps()[0]).cond") === 'plan', 'semana 1 → Si–entonces');
  const w2 = boot({ ...base, 'arraigo.exps': [x(now - 14 * DAY)] });
  ok(w2.E("expPending(exps()[0]).cond") === 'ctl', 'semana 2 → Control');
  const w3 = boot({ ...base, 'arraigo.exps': [x(now - 21 * DAY)] });
  ok(w3.E("expPending(exps()[0]).cond") === 'vis', 'semana 3 vuelve a Visualizar'); }

// 3 al azar: la condición sorteada se mantiene hasta registrar una sesión
{ const w = boot({ ...base, 'arraigo.exps': [{ id: 'xR', name: 'Azar', tag: 'Estudiando', conds: ['plan', 'ctl'], assign: 'random', laws: [], hyp: '', start: Date.now(), status: 'active' }] });
  const c1 = w.E("expPending(exps()[0]).cond"), same = [1, 2, 3, 4, 5].every(() => w.E("expPending(exps()[0]).cond") === c1);
  ok(same, 'no se vuelve a sortear al redibujar · ' + c1);
  const seen = new Set();
  for (let i = 0; i < 60; i++) { w.localStorage.removeItem('arraigo.expPend'); seen.add(w.E("expPending(exps()[0]).cond")); }
  ok(seen.size === 2, 'el sorteo usa todas las condiciones'); }

// 4 condición Si–entonces: sin plan no planta; con plan, la sesión lo guarda
{ const w = boot({ ...base, 'arraigo.exps': [{ id: 'xP', name: 'Plan', tag: 'Estudiando', conds: ['plan', 'ctl'], assign: 'week', laws: [], hyp: '', start: Date.now(), status: 'active' }] });
  w.E("go('c2')");
  ok(/Experimento · Plan/.test(w.text()) && !!w.document.getElementById('expPlan'), 'el paso 2 muestra la condición y el campo del plan');
  click(w, '[data-act=plant]');
  ok(w.E('ui.screen') === 'c2' && !w.localStorage.getItem('arraigo.active') && /Escribe tu plan/.test(w.text()), 'sin plan no planta y lo explica');
  typeIn(w, 'expPlan', 'Si son las 5:00, entonces abro el libro');
  click(w, '[data-act=plant]');
  const a = JSON.parse(w.localStorage.getItem('arraigo.active'));
  ok(a && a.exp && a.exp.cond === 'plan' && /abro el libro/.test(a.exp.plan), 'con plan planta y lo lleva a la sesión');
  w.E('finish(true, 25*60000, Date.now())');
  const h = JSON.parse(w.localStorage.getItem('arraigo.hist')).pop();
  ok(h.exp === 'xP' && h.cond === 'plan' && /abro el libro/.test(h.expPlan), 'la sesión queda con exp, cond y plan');
  ok(!w.localStorage.getItem('arraigo.expPend'), 'libera la condición pendiente');
  const row = JSON.parse(w.E('JSON.stringify(syncRow(hist()[hist().length-1]))'));
  ok(row.exp === 'Plan' && row.cond === 'Si–entonces', 'la fila de la hoja lleva experimento y condición');
  w.E("go('exps')");
  ok(/Te presentaste 1 vez · 100 % de éxito/.test(w.text()), 'la pantalla cuenta la sesión · ' + (w.text().match(/Si–entonces[^C]*/) || [''])[0]); }

// 5 condición Visualizar: 30 s antes de plantar, o plantar sin terminar (queda marcada)
{ const w = boot({ ...base, 'arraigo.exps': [{ id: 'xV', name: 'Vis', tag: 'Estudiando', conds: ['vis', 'ctl'], assign: 'week', laws: [], hyp: '', start: Date.now(), status: 'active' }] });
  w.E("go('c2')");
  ok(/Visualizar y plantar/.test(w.text()), 'el botón dice «Visualizar y plantar»');
  click(w, '[data-act=plant]');
  ok(w.E('ui.screen') === 'vis' && /Entra en la escena: estás en plena sesión y ya eres alguien que estudia/.test(w.text()) && !w.localStorage.getItem('arraigo.active'), 'abre la visualización antes de plantar');
  w.E("expPatch({ vis: true }); render()");
  click(w, '[data-act=plant]');
  let a = JSON.parse(w.localStorage.getItem('arraigo.active'));
  ok(a && a.exp.cond === 'vis' && a.exp.vis === true, 'terminada la visualización, planta con vis: true');
  w.E('finish(false, 5*60000, Date.now())');
  const h = JSON.parse(w.localStorage.getItem('arraigo.hist')).pop();
  ok(h.cond === 'vis' && h.expVis === true && h.ok === false, 'el abandono también cuenta en su condición');
  w.E("go('c2')"); click(w, '[data-act=plant]'); click(w, '[data-act=visSkip]');
  a = JSON.parse(w.localStorage.getItem('arraigo.active'));
  ok(a && a.exp.vis === false, 'plantar sin terminar queda marcado como incompleto'); }

// 6 cancelar en los 10 s no cambia la condición; cerrar archiva y libera la etiqueta
{ const w = boot({ ...base, 'arraigo.exps': [{ id: 'xC', name: 'Ctl', tag: 'Estudiando', conds: ['ctl', 'plan'], assign: 'random', laws: [], hyp: '', start: Date.now(), status: 'active' }], 'arraigo.expPend': { exp: 'xC', cond: 'ctl', plan: '', vis: false } });
  w.E("go('c2')"); click(w, '[data-act=plant]');
  ok(!!w.localStorage.getItem('arraigo.active'), 'Control planta directamente');
  click(w, '[data-act=cancelGrace]');
  ok(JSON.parse(w.localStorage.getItem('arraigo.expPend')).cond === 'ctl', 'cancelar sin penalización conserva la condición (no se re-sortea)');
  w.E("go('exps')"); click(w, '[data-act=expAskClose]'); click(w, '[data-act=expClose]');
  const x = JSON.parse(w.localStorage.getItem('arraigo.exps'))[0];
  ok(x.status === 'closed' && x.closedAt && /Cerrados/.test(w.text()), 'cerrar lo archiva');
  w.E("go('c2')");
  ok(!/Experimento ·/.test(w.text()), 'sin experimento activo, el paso 2 queda como siempre');
  w.E("renameTag('Estudiando', 'Estudio')");
  ok(JSON.parse(w.localStorage.getItem('arraigo.exps'))[0].tag === 'Estudio', 'renombrar la etiqueta también la cambia en el experimento'); }

// 7 sesiones sin experimento: la fila de la hoja no cambia (no se reenvía el historial)
{ const w = boot(base);
  const r = JSON.parse(w.E("JSON.stringify(syncRow({ at: 1, start: 0, from: 'E', sel: { tag: 'Leyendo', dur: 25 }, ok: true, elapsed: 1 }))"));
  ok(!('exp' in r) && !('cond' in r), 'sin experimento no agrega campos'); }

console.log(fails ? fails + ' FALLAS' : 'TODO OK'); process.exit(fails ? 1 : 0);
