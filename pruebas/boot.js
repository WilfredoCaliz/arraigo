const { JSDOM } = require('jsdom'); const fs = require('fs');
const R = require('path').join(__dirname, '..') + '/';
module.exports = function boot(storage = {}, pre) {
  const dom = new JSDOM('<!doctype html><main id="app"></main>', { runScripts: 'dangerously', url: 'https://wilfredocaliz.github.io/arraigo/' });
  const w = dom.window;
  w.matchMedia = () => ({ matches: false }); w.scrollTo = () => {};
  w.HTMLElement.prototype.scrollIntoView = () => {};
  w.HTMLCanvasElement.prototype.getContext = () => null; // jsdom no dibuja: la imagen se prueba en un navegador real
  for (const [k, v] of Object.entries(storage)) w.localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
  Object.defineProperty(w.navigator, 'geolocation', { value: { getCurrentPosition() {} }, configurable: true });
  if (pre) pre(w);
  for (const f of ['sonido.js', 'leyes.js', 'model.js', 'app.js']) { if (!fs.existsSync(R + f)) continue; const sc = w.document.createElement('script'); sc.textContent = fs.readFileSync(R + f, 'utf8'); w.document.body.appendChild(sc); }
  w.E = (code) => w.eval(code);
  w.html = () => w.document.getElementById('app').innerHTML;
  w.text = () => w.document.getElementById('app').textContent.replace(/\s+/g, ' ');
  return w;
};
