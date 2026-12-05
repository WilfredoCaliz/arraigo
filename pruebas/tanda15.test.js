// Tanda 15 · textos de los botones (hallazgo 10): cada botón dice adónde lleva.
const boot = require('./boot');
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

// 1 paso 1 de la primera vez: «Elegir duración y lugar» lleva al paso 2
{ const w = boot({ 'arraigo.settings': { seed: false } });
  const b = w.document.querySelector('.cta[data-act=go][data-arg=c2]');
  ok(w.E('context().first') === true && b && b.textContent === 'Elegir duración y lugar' && !/Continuar/.test(w.text()), 'primera vez: «Elegir duración y lugar»');
  b.click(); ok(w.E('ui.screen') === 'c2', 'lleva al paso 2'); }

// 2 también mientras creas una etiqueta
{ const w = boot({ 'arraigo.settings': { seed: true } });
  w.E('ui.creatingTag = true; render()');
  const b = w.document.querySelector('.cta[data-act=go][data-arg=c2]');
  ok(b && b.textContent === 'Elegir duración y lugar', 'creando una etiqueta: el mismo texto'); }

// 3 sesión completada: «Ver la ley que te arraiga» a todo el ancho y «Ver mis votos» debajo
{ const w = boot({ 'arraigo.settings': { seed: true } });
  w.E("saveCfg({ tag: 'Estudiando', dur: 25 }); go('c2'); plant(); const a = read(K.active); a.startAt -= 26 * 60000; write(K.active, a); finish(true);");
  ok(w.E('ui.screen') === 'win', 'pantalla de sesión completada');
  const cta = w.document.querySelector('.cta'), btns = cta ? [...cta.querySelectorAll('button')] : [];
  ok(cta && cta.classList.contains('col') && !cta.classList.contains('grid2'), 'botones apilados (opción A), no en dos columnas');
  ok(btns.length === 2 && btns[0].textContent === 'Ver la ley que te arraiga' && btns[0].dataset.arg === 'law' && !btns[0].classList.contains('ghost'), 'primero y principal: «Ver la ley que te arraiga»');
  ok(btns[1].textContent === 'Ver mis votos' && btns[1].dataset.act === 'seeVotes' && btns[1].classList.contains('ghost'), 'debajo, secundario: «Ver mis votos»');
  ok(!/Continuar/.test(w.text()), 'ya no hay «Continuar»');
  btns[0].click(); ok(w.E('ui.screen') === 'law', 'abre la ley que te arraiga'); }

console.log(fails ? fails + ' FALLAS' : 'TODO OK'); process.exit(fails ? 1 : 0);
