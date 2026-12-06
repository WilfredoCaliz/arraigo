// Tanda 17 · experimentos con el marco de «El Arquitecto de la Realidad»: escena desde dentro, Diapositiva + obstáculo,
// hoja de diseño del ciclo (identidad, prueba del alma, plan B), asignación al azar por defecto y ajustes que
// quedan en la bitácora y solo se aplican al siguiente experimento si los confirmas.
const boot = require('./boot');
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const base = { 'arraigo.settings': { seed: false }, 'arraigo.cfg': { tag: 'Estudiando', customTags: ['Estudiando', 'Leyendo'], dur: 25, placeAuto: false, place: 'Biblioteca' }, 'arraigo.places': [{ name: 'Biblioteca' }] };
const click = (w, sel) => { const el = w.document.querySelector(sel); if (!el) throw new Error('no encontré ' + sel); el.click(); };
const typeIn = (w, id, v) => { const el = w.document.getElementById(id); el.value = v; el.dispatchEvent(new w.Event('input', { bubbles: true })); };
const exp = (o) => ({ id: 'xO', name: 'Obstáculo', tag: 'Estudiando', conds: ['obs', 'ctl'], assign: 'week', laws: [], hyp: '', start: Date.now(), status: 'active', ...o });
const done = (w) => w.E('clearInterval(visTimer)');

// 1 Diapositiva + obstáculo: primero la escena, luego el obstáculo (obligatorio), y la sesión guarda ambos
{ const w = boot({ ...base, 'arraigo.exps': [exp()] });
  w.E("go('c2')");
  ok(/Visualizar y plantar/.test(w.text()) && /Diapositiva \+ obstáculo/.test(w.text()), 'el paso 2 anuncia la condición y «Visualizar y plantar»');
  click(w, '[data-act=plant]');
  ok(w.E('ui.screen') === 'vis' && /Vive la escena/.test(w.text()) && /20/.test(w.document.getElementById('visN').textContent), 'abre la escena de 20 s');
  click(w, '[data-act=visSkip]');
  ok(w.E('ui.screen') === 'vis' && /El obstáculo/.test(w.text()) && !w.localStorage.getItem('arraigo.active'), '«Pasar al obstáculo» no planta: pide el obstáculo');
  click(w, '[data-act=plant]');
  ok(!w.localStorage.getItem('arraigo.active') && /Escribe el obstáculo/.test(w.text()), 'sin obstáculo no planta y lo explica');
  typeIn(w, 'expPlan', 'Si me escribe alguien, entonces respondo al final');
  click(w, '[data-act=plant]');
  const a = JSON.parse(w.localStorage.getItem('arraigo.active'));
  ok(a && a.exp.cond === 'obs' && a.exp.vis === false && /respondo al final/.test(a.exp.plan), 'planta con el obstáculo y la escena marcada como incompleta');
  w.E('finish(true, 25*60000, Date.now())');
  const h = JSON.parse(w.localStorage.getItem('arraigo.hist')).pop();
  ok(h.cond === 'obs' && h.expVis === false && /respondo al final/.test(h.expPlan), 'la sesión guarda condición, escena y obstáculo');
  done(w); }

// 2 escena completa en Diapositiva + obstáculo
{ const w = boot({ ...base, 'arraigo.exps': [exp()] });
  w.E("go('c2')"); click(w, '[data-act=plant]');
  w.E("expPatch({ vis: true }); render()");
  ok(/El obstáculo/.test(w.text()) && !!w.document.getElementById('expPlan'), 'terminada la escena pasa al obstáculo');
  typeIn(w, 'expPlan', 'Si tengo sueño, entonces me pongo de pie');
  click(w, '[data-act=plant]');
  ok(JSON.parse(w.localStorage.getItem('arraigo.active')).exp.vis === true, 'escena completa: vis true');
  done(w); }

// 3 Visualizar: la escena se vive desde dentro (no la postal de la victoria)
{ const w = boot({ ...base, 'arraigo.exps': [exp({ conds: ['vis', 'ctl'] })] });
  w.E("go('c2')"); click(w, '[data-act=plant]');
  ok(/Desde dentro/.test(w.text()) && !/ya terminaste/.test(w.text()) && w.document.getElementById('visN').textContent === '30', 'Visualizar: escena desde dentro, 30 s');
  done(w); }

// 4 hoja de diseño: al azar por defecto, identidad, prueba del alma y plan B; advertencia de semanas alternas
{ const w = boot(base);
  w.E("go('exps')"); click(w, '[data-act=expNew]');
  const t = w.text();
  ok(w.E('ui.expForm.assign') === 'random' && w.E('ui.expForm.conds.join()') === 'vis,obs,plan,ctl', 'por defecto: al azar y las cuatro condiciones');
  ok(/cada sesión es un voto por alguien que estudia/.test(t) && /Prueba del alma/.test(t) && /Plan B/.test(t), 'muestra identidad, prueba del alma y plan B');
  click(w, '[data-act=expAssign][data-arg=week]');
  ok(/valle de la decepción/.test(w.text()), 'semanas alternas advierte la confusión con la semana');
  click(w, '[data-act=expSoul][data-arg=push]');
  ok(/quizá no es tu práctica/.test(w.text()), '«Tengo que convencerme» muestra la advertencia del cap. 9');
  click(w, '[data-act=expSoul][data-arg=light]');
  typeIn(w, 'expPlanB', 'Al día siguiente, versión corta');
  click(w, '[data-act=expCreate]');
  const x = JSON.parse(w.localStorage.getItem('arraigo.exps'))[0];
  ok(x.soul === 'light' && x.planB === 'Al día siguiente, versión corta' && x.assign === 'week', 'guarda prueba del alma y plan B');
  ok(/Vota por alguien que estudia · prueba del alma: ligereza/.test(w.text()) && /Plan B: Al día siguiente/.test(w.text()), 'la tarjeta los muestra'); }

// 5 ajustes: se anotan sin tocar el experimento en curso y se preguntan al crear el siguiente
{ const w = boot({ ...base, 'arraigo.exps': [exp({ id: 'xA', name: 'Primero', conds: ['vis', 'ctl'] })] });
  w.E("go('exps')");
  click(w, '[data-act=adjNew]'); click(w, '[data-act=adjSave]');
  ok(/Elige qué pieza/.test(w.text()), 'pide la pieza del ciclo');
  click(w, '[data-act=adjPiece][data-arg=Señal]'); typeIn(w, 'adjText', 'Plantar después del café'); click(w, '[data-act=adjSave]');
  click(w, '[data-act=adjNew]'); click(w, '[data-act=adjPiece][data-arg=Recompensa]'); typeIn(w, 'adjText', 'Anotar el chequeo corporal'); click(w, '[data-act=adjSave]');
  click(w, '[data-act=adjNew]'); click(w, '[data-act=adjPiece][data-arg=Anhelo]'); typeIn(w, 'adjText', 'Escuchar música antes'); click(w, '[data-act=adjSave]');
  let xs = JSON.parse(w.localStorage.getItem('arraigo.exps'));
  ok(xs[0].adj.length === 3 && xs[0].adj.every((a) => a.status === 'pending') && xs[0].conds.join() === 'vis,ctl', 'guarda los ajustes como pendientes y no cambia el experimento en curso');
  ok(/te preguntaré antes de aplicarla|pendiente/.test(w.text()), 'los muestra como pendientes');
  const [a1, a2] = xs[0].adj.map((a) => a.at);
  click(w, '[data-act=expNew]');
  ok(/Ajustes pendientes de experimentos anteriores/.test(w.text()) && /¿Los aplico a este experimento\?/.test(w.text()), 'al crear el siguiente, pregunta por los ajustes');
  click(w, `[data-act=adjDec][data-arg="${a1}:yes"]`); click(w, `[data-act=adjDec][data-arg="${a2}:no"]`);
  typeIn(w, 'expName', 'Segundo'); click(w, '[data-act=expTag][data-arg=Leyendo]'); click(w, '[data-act=expCreate]');
  xs = JSON.parse(w.localStorage.getItem('arraigo.exps'));
  const st = xs[0].adj.map((a) => a.status).join();
  ok(st === 'applied,declined,pending', 'aplica el confirmado, descarta el rechazado y deja pendiente el no decidido · ' + st);
  ok(xs[1].fromAdj.length === 1 && xs[1].fromAdj[0].text === 'Plantar después del café' && xs[0].adj[0].toName === 'Segundo', 'el nuevo experimento lleva el ajuste aplicado');
  ok(/Ajustes aplicados: Señal: Plantar después del café/.test(w.text()) && /aplicado en «Segundo»/.test(w.text()), 'ambas tarjetas lo reflejan');
  click(w, '[data-act=expNew]');
  ok(/Escuchar música antes/.test(w.text()) && !/Plantar después del café/.test(w.text().split('Nuevo experimento')[1].split('Nombre')[0]), 'en el siguiente formulario solo queda el pendiente'); }

console.log(fails ? fails + ' FALLAS' : 'TODO OK'); process.exit(fails ? 1 : 0);
