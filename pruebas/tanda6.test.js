// Tanda 6 · accesibilidad: el pronóstico se anuncia a VoiceOver y se respeta «Reducir movimiento».
const boot = require('./boot'), fs = require('fs'), path = require('path');
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const w = boot({ 'arraigo.settings': { seed: true }, 'arraigo.cfg': { tag: 'Estudiando', dur: 25 } });
  const d = w.document, an = () => d.getElementById('anuncio');

  // 1 la región de avisos vive fuera de la pantalla que se redibuja
  const el = an();
  ok(el && !d.getElementById('app').contains(el) && el.getAttribute('aria-live') === 'polite' && el.getAttribute('aria-atomic') === 'true' && el.className === 'sr', 'región aria-live fija, oculta y fuera de #app');
  w.E("go('c1'); go('c2');");
  ok(an() === el && d.querySelectorAll('#anuncio').length === 1, 'sobrevive a cada redibujo (siempre el mismo elemento)');

  // 2 al entrar a una pantalla no habla (VoiceOver ya la lee)
  await sleep(500);
  ok(an().textContent === '', 'al entrar a la pantalla no anuncia nada');

  // 3 mover la duración cambia el pronóstico y lo anuncia, con el foco aún en el control
  const pAt = (dur) => w.E(`(()=>{ const o = cfg.dur; cfg.dur = ${dur}; const p = context().pct; cfg.dur = o; return p; })()`);
  const target = [90, 120, 60, 45].find((x) => pAt(x) !== pAt(25));
  const slider = d.getElementById('dur');
  slider.focus(); slider.value = String(target);
  slider.dispatchEvent(new w.Event('input', { bubbles: true })); slider.dispatchEvent(new w.Event('change', { bubbles: true }));
  ok(d.activeElement && d.activeElement.id === 'dur', 'tras redibujar, el foco sigue en la duración');
  ok(an().textContent === '', 'espera un momento antes de hablar');
  await sleep(500);
  const p = pAt(target), txt = an().textContent;
  // Desde v25, bajo el 60 % no se dice el porcentaje: «Sesión difícil» (como en la pantalla).
  const said = (q) => (q >= 60 ? 'Pronóstico: ' + q + ' % de éxito.' : 'Sesión difícil: prepárala antes de plantar.');
  ok(txt === said(p), `anuncia el nuevo pronóstico (25 → ${target} min, ${p} %) · «${txt}»`);

  // 4 si el valor no cambia, no repite
  an().textContent = ''; w.E('render()'); await sleep(500);
  ok(an().textContent === '', 'redibujar sin cambio de pronóstico no repite el aviso');

  // 5 cambios seguidos: solo dice el último
  const heard = [], mo = new w.MutationObserver(() => heard.push(an().textContent));
  mo.observe(an(), { childList: true, characterData: true, subtree: true });
  w.E('saveCfg({dur:25}); render(); saveCfg({dur:' + target + '}); render();'); await sleep(500); mo.disconnect();
  ok(heard.length === 1 && heard[0] === said(p), 'cambios seguidos: un solo aviso con el último valor · ' + JSON.stringify(heard));

  // 6 fuera de Configurar sesión no habla del pronóstico
  w.E("go('forest')"); an().textContent = ''; w.E('render()'); await sleep(500);
  ok(an().textContent === '', 'en otras pantallas no anuncia el pronóstico');

  // 7 «Reducir movimiento»
  const css = fs.readFileSync(path.join(__dirname, '..', 'styles.css'), 'utf8');
  const m = css.match(/@media \(prefers-reduced-motion:reduce\)\{([^]*?)\}\}/);
  ok(m && /transition-duration:0s !important/.test(m[1]) && /animation-duration:0s !important/.test(m[1]) && /scroll-behavior:auto !important/.test(m[1]), 'con «Reducir movimiento» se apagan transiciones, animaciones y desplazamiento suave');
  const appJs = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  ok(!/behavior:\s*'smooth'|@keyframes|requestAnimationFrame/.test(appJs), 'app.js no tiene animaciones por código que la regla no alcance');

  console.log(fails ? fails + ' FALLAS' : 'TODO OK'); process.exit(fails ? 1 : 0);
})();
