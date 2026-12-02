// Tanda 5 · los archivos de la app y el modelo por separado.
// Los scripts se nombran en tres sitios: index.html (el teléfono), sw.js (sin conexión) y boot.js (estas pruebas).
// Si uno se queda atrás, la app no abre sin internet o las pruebas no cargan lo mismo que el teléfono.
const fs = require('fs'), path = require('path'), vm = require('vm');
const R = path.join(__dirname, '..') + '/';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

const html = fs.readFileSync(R + 'index.html', 'utf8');
const enHtml = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map((m) => m[1]);
const sw = fs.readFileSync(R + 'sw.js', 'utf8');
const enSw = [...sw.match(/const ASSETS = \[([^]*?)\];/)[1].matchAll(/'\.\/([^']+\.js)'/g)].map((m) => m[1]);
const boot = fs.readFileSync(R + 'pruebas/boot.js', 'utf8');
const enBoot = [...boot.match(/for \(const f of \[([^\]]+)\]/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
const enRaiz = fs.readdirSync(R).filter((f) => f.endsWith('.js') && f !== 'sw.js');

ok(enHtml.length > 0 && JSON.stringify(enBoot) === JSON.stringify(enHtml), 'boot.js carga los mismos scripts y en el mismo orden que index.html · ' + enHtml.join(', '));
ok(JSON.stringify([...enSw].sort()) === JSON.stringify([...enHtml].sort()), 'sw.js guarda para uso sin conexión todos los scripts de index.html · ' + enSw.join(', '));
ok(enRaiz.every((f) => enHtml.includes(f)) && enHtml.every((f) => fs.existsSync(R + f)), 'cada script de la carpeta está en index.html y existe · ' + enRaiz.join(', '));
ok(enHtml.indexOf('model.js') >= 0 && enHtml.indexOf('model.js') < enHtml.indexOf('app.js'), 'model.js se carga antes que app.js');

// El modelo funciona solo: sin pantalla, sin almacenamiento y sin los demás archivos.
const ctx = vm.createContext({});
vm.runInContext(fs.readFileSync(R + 'model.js', 'utf8') + '\n;this.AR = AR;', ctx);
const AR = ctx.AR;
const P = AR.forecast({ tag: 'Estudiando', dur: 45, place: 'Biblioteca', hour: 'Tarde' }, 'E', []).P;
ok(P > 0 && P < 1, 'model.js funciona solo, sin navegador · pronóstico ' + Math.round(P * 100) + ' %');
ok(AR.backtest([]).n === 0 && AR.tune([]) === null, 'sin historial: backtest vacío y tune no ajusta');

console.log(fails ? fails + ' FALLAS' : 'TODO OK'); process.exit(fails ? 1 : 0);
