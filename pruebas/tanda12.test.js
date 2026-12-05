// Tanda 12 · en el bosque, el árbol seco es cuadrado para no depender solo del color.
const boot = require('./boot');
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const w = boot({ 'arraigo.settings': { seed: true } });
w.E("go('forest')");
const cells = [...w.document.querySelectorAll('.forest i b')];
const dead = cells.filter((b) => b.style.background.includes('140, 107, 79') || /8C6B4F/i.test(b.getAttribute('style')));
const live = cells.filter((b) => /7DDB8B|5FB870|F2C94C/i.test(b.getAttribute('style')));
ok(dead.length > 0, 'hay árboles secos en el bosque de ejemplo · ' + dead.length);
ok(dead.every((b) => /border-radius:\s*2px/.test(b.getAttribute('style'))), 'todos los secos son cuadrados');
ok(live.length > 0 && live.every((b) => !/border-radius/.test(b.getAttribute('style'))), 'los vivos siguen redondos');
console.log(fails ? `${fails} FALLA(S)` : 'TODO OK');
process.exit(fails ? 1 : 0);
