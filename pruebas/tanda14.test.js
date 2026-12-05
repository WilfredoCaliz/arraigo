// Tanda 14 · ruido de color: mezcla por posición del pad, preferencias y pantalla «Sintonizar ruido».
// El audio real (pendiente de cada color y volumen igualado) se midió renderizando sonido.js en Chromium.
const boot = require('./boot');
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

const w = boot({ 'arraigo.settings': { seed: true } });
const S = (js) => w.E(js);

// 1 mezcla por posición
ok(S('Sonido.NOISES.length') === 8 && S("Sonido.NOISES.map(n=>n.id).join()") === 'marron,rosa,blanco,gris,azul,violeta,profundo,verde', 'ocho ruidos en el pad');
const at = (id) => S(`(()=>{const n=Sonido.NOISES.find(n=>n.id==='${id}');const m=Sonido.noiseMix({x:n.x,y:n.y});return m.top[0].id+':'+m.top[0].share+':'+m.gate})()`);
ok(S("Sonido.NOISES").every((n) => { const [id, sh, g] = at(n.id).split(':'); return id === n.id && +sh >= 95 && +g === 1; }), 'sobre cada punto suena ese color (≥ 95 %) a volumen pleno');
ok(S('Sonido.noiseMix({x:0.5,y:0.5}).silent') === true && S('Sonido.noiseLabel({x:0.5,y:0.5})') === 'Sin ruido', 'el centro es silencio');
const g = [0.05, 0.1, 0.15, 0.2].map((d) => S(`Sonido.noiseMix({x:${0.5 + d},y:0.5}).gate`));
ok(g[0] === 0 && g[1] > 0 && g[1] < g[2] && g[3] === 1, 'al alejarse del centro el ruido entra suave · ' + g.map((x) => x.toFixed(2)).join(' → '));
ok(Math.abs(S('Sonido.noiseMix({x:0.3,y:0.1}).weights.reduce((a,b)=>a+b,0)') - 1) < 1e-9, 'los pesos suman 1 (volumen constante al mezclar)');
ok(S('Sonido.noiseLabel({x:0.3,y:0.1})') === 'Marrón 50 % · Rosa 50 %' && S('Sonido.noiseLabel({x:0.5,y:0.1})') === 'Ruido rosa', 'nombre de la mezcla · «Marrón 50 % · Rosa 50 %», «Ruido rosa»');

// 2 preferencias
ok(S('Sonido.settings().noise') === null, 'por defecto, sin ruido');
S('Sonido.save({ noise: { x: 0.1234, y: 0.9 } })');
ok(JSON.stringify(S('Sonido.settings().noise')) === '{"x":0.123,"y":0.9}' && JSON.parse(w.localStorage.getItem('arraigo.sound')).noise.x === 0.123, 'se guarda la posición');
S('Sonido.save({ noise: { x: 0.52, y: 0.5 } })'); ok(S('Sonido.settings().noise') === null, 'guardar en el centro equivale a quitarlo');
S('Sonido.save({ noise: { x: 7, y: -3 } })'); ok(JSON.stringify(S('Sonido.settings().noise')) === '{"x":1,"y":0}', 'valores fuera del pad se recortan');
S("Sonido.save({ noise: { x: 'a', y: null } })"); ok(S('Sonido.settings().noise') === null, 'valores inválidos se descartan');
S('Sonido.save({ noise: { x: 0.5, y: 0.1 } })');
ok(S('Sonido.describe()').startsWith('Ruido rosa · 528 Hz'), 'aparece en el resumen del sonido · ' + S('Sonido.describe()'));

// 3 tarjeta en «Sonido de la sesión»
S("go('sound')");
ok(/Ruido de fondo/.test(w.text()) && /Ruido rosa/.test(w.text()) && !!w.document.querySelector('[data-act=go][data-arg=noise]'), 'tarjeta «Ruido de fondo» con lo que suena');
w.document.querySelector('[data-act=noiseOff]').click();
ok(S('Sonido.settings().noise') === null && /Sin ruido/.test(w.text()) && !w.document.querySelector('[data-act=noiseOff]'), 'quitar el ruido desde la tarjeta');
S('Sonido.save({ on: false })'); S('render()');
ok(!!w.document.querySelector('[inert] [data-arg=noise]'), 'con el sonido apagado, la tarjeta queda inactiva'); S('Sonido.save({ on: true })');

// 4 pantalla del pad
S('Sonido.save({ noise: { x: 0.9, y: 0.1 } })');
w.document.querySelector('[data-act=go][data-arg=noise]').click();
const pad = w.document.getElementById('noisePad');
ok(S('ui.screen') === 'noise' && /Sintonizar ruido/.test(w.text()) && pad && pad.tagName === 'BUTTON' && w.document.querySelectorAll('.ndot').length === 8, 'pantalla con el pad, 8 puntos y aro');
ok(w.document.getElementById('noiseRing').getAttribute('style') === 'left:90.0%;top:10.0%' && w.document.querySelector('.ndot.on').dataset.nid === 'blanco', 'abre en lo guardado (blanco), con su punto encendido');
pad.focus();
for (let i = 0; i < 10; i++) pad.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
ok(S('ui.noiseDraft.x').toFixed(2) === '0.50' && w.document.getElementById('noiseTxt').textContent === 'Ruido rosa', 'con flechas se mueve el aro y cambia el nombre · ' + w.document.getElementById('noiseTxt').textContent);
ok(w.document.getElementById('anuncio').textContent === 'Ruido rosa', 'VoiceOver lo anuncia al usar flechas');
ok(JSON.stringify(S('Sonido.settings().noise')) === '{"x":0.9,"y":0.1}', 'mientras sintonizas no se guarda');
w.document.querySelector('[data-act=noiseClose]').click();
ok(S('ui.screen') === 'sound' && JSON.stringify(S('Sonido.settings().noise')) === '{"x":0.9,"y":0.1}' && S('ui.noiseDraft') === null, 'la ✕ vuelve sin cambiar el ruido');

S("go('noise')"); const pad2 = w.document.getElementById('noisePad'); pad2.focus();
for (let i = 0; i < 10; i++) pad2.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
for (let i = 0; i < 5; i++) pad2.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
w.document.querySelector('[data-act=noiseApply]').click();
const saved = S('Sonido.settings().noise');
ok(S('ui.screen') === 'sound' && saved && saved.x.toFixed(2) === '0.50' && saved.y.toFixed(2) === '0.30', '«Aplicar» guarda la posición y vuelve · ' + JSON.stringify(saved));
S("go('noise')"); for (let i = 0; i < 5; i++) w.document.getElementById('noisePad').dispatchEvent(new w.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
ok(w.document.getElementById('noiseTxt').textContent === 'Sin ruido', 'en el centro dice «Sin ruido»');
w.document.querySelector('[data-act=noiseApply]').click();
ok(S('Sonido.settings().noise') === null, 'aplicar en el centro quita el ruido');

// 5 la sesión guarda el ruido que sonó
const w2 = boot({ 'arraigo.settings': { seed: true }, 'arraigo.sound': { on: true, tone: null, elems: ['lluvia'], vol: 60, noise: { x: 0.1, y: 0.1 } } });
w2.E("go('c2'); plant();"); w2.E('const a = read(K.active); a.startAt -= 26*60000; write(K.active, a); finish(true)');
const last = w2.E('hist()[hist().length-1]');
ok(last && last.snd && last.snd.noise && last.snd.noise.x === 0.1 && last.snd.elems.join() === 'lluvia', 'el historial de la sesión guarda el ruido usado');

console.log(fails ? fails + ' FALLAS' : 'TODO OK'); process.exit(fails ? 1 : 0);
