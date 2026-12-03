// Tanda 7 · «Compartir mi día»: votos de hoy, ley de la etiqueta líder y hoja Compartir del teléfono.
// jsdom no dibuja en canvas: aquí se prueban los datos y el flujo; la imagen se revisa en un navegador real.
const boot = require('./boot');
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const now = Date.now(), day = 864e5;
const ses = (tag, ago, okk = true, dur = 25) => ({ at: now - ago * 60e3, start: now - ago * 60e3 - dur * 60e3, from: 'E', sel: { tag, dur, place: 'Biblioteca', placeName: 'Biblioteca', hour: 'Tarde' }, ok: okk, elapsed: dur * 60e3 });
// Sesiones lo bastante recientes para caer hoy aunque la prueba corra poco después de medianoche.
const mins = Math.max(1, Math.floor((now - new Date(new Date().toDateString()).getTime()) / 60e3) - 1);
const ago = (k) => Math.max(0, Math.min(k, mins));
const result = (h) => ({ idx: h.length - 1, run: { from: h[h.length - 1].from, sel: h[h.length - 1].sel }, ok: h[h.length - 1].ok, elapsed: h[h.length - 1].elapsed });

(async () => {
  // 1 datos del día: abandonos y días anteriores no cuentan; la líder es la de más votos
  const h1 = [ses('Leyendo', 2 * 24 * 60 + 30), ses('Estudiando', ago(50)), ses('Leyendo', ago(40), false), ses('Estudiando', ago(30)), ses('Leyendo', ago(5))];
  h1[0].at = now - 2 * day;
  const w = boot({ 'arraigo.hist': h1, 'arraigo.result': result(h1) });
  const s = JSON.parse(w.E('JSON.stringify((()=>{const s=dayShare();return {v:s.votes,lead:s.lead,kind:s.kind,rows:s.rows.map(r=>r.tag+":"+r.n),law:s.law.n}})())'));
  ok(s.v === 3 && s.lead === 'Estudiando' && s.rows.join() === 'Estudiando:2,Leyendo:1', 'votos de hoy sin abandonos ni días anteriores · ' + s.rows.join(', '));
  ok(s.v === w.E('AR.totals(hist()).votesToday'), 'cuenta lo mismo que «votos hoy» de la app');
  ok(s.kind === 'tag' && w.E('lawPool("Estudiando", true).pool').includes(s.law), 'la ley sale del grupo de la etiqueta líder (ley ' + s.law + ')');

  // 2 empate: gana la etiqueta usada más recientemente
  const h2 = [ses('Estudiando', ago(60)), ses('Leyendo', ago(10))];
  const w2 = boot({ 'arraigo.hist': h2 });
  ok(w2.E('dayShare().lead') === 'Leyendo', 'empate: gana la última usada');

  // 3 si la sesión recién terminada es de la líder, va la misma ley que estás viendo
  const h3 = [ses('Estudiando', ago(30)), ses('Estudiando', ago(5))];
  const w3 = boot({ 'arraigo.hist': h3, 'arraigo.result': result(h3) });
  w3.E("go('law')");
  const shown = w3.E('read(K.result).law');
  ok(shown && w3.E('dayShare().law.n') === shown, 'misma ley que la pantalla (ley ' + shown + ')');
  const btn = w3.document.querySelector('[data-act=shareDay]');
  ok(btn && /Compartir mi día/.test(btn.textContent) && /2 votos de hoy y la ley \d+/.test(btn.getAttribute('aria-label')), 'botón en la pantalla de la ley · «' + (btn && btn.getAttribute('aria-label')) + '»');

  // 4 sin votos hoy no hay botón
  const h4 = [ses('Estudiando', ago(5), false)];
  const w4 = boot({ 'arraigo.hist': h4, 'arraigo.result': result(h4) });
  w4.E("go('law')");
  ok(w4.E('dayShare()') === null && !w4.document.querySelector('[data-act=shareDay]'), 'sin votos hoy: sin botón');

  // 5 comparte la imagen ya preparada con la hoja Compartir
  const shared = [];
  const w5 = boot({ 'arraigo.hist': h3, 'arraigo.result': result(h3) }, (win) => {
    Object.defineProperty(win.navigator, 'canShare', { value: (d) => !!(d && d.files && d.files.length), configurable: true });
    Object.defineProperty(win.navigator, 'share', { value: async (d) => { shared.push(d); }, configurable: true });
  });
  w5.E("buildShareFile = async (s) => new File(['png'], 'arraigo-mi-dia.png', { type: 'image/png' });");
  w5.E("go('law')"); await sleep(20);
  ok(w5.E('!!shareCache.file'), 'la imagen se prepara al entrar a la pantalla de la ley');
  w5.document.querySelector('[data-act=shareDay]').click(); await sleep(20);
  ok(shared.length === 1 && shared[0].files[0].type === 'image/png' && shared[0].title === 'Mi día en Arraigo' && !shared[0].url, 'abre Compartir con la imagen, sin enlaces ni redes');
  w5.document.querySelector('[data-act=shareDay]').click(); await sleep(20);
  ok(shared.length === 2 && w5.E('shareCache.file') === shared[0].files[0], 'segundo toque: reutiliza la misma imagen');

  // 6 iOS rechaza Compartir si hubo que esperar la imagen: lo explica
  const w6 = boot({ 'arraigo.hist': h3, 'arraigo.result': result(h3) }, (win) => {
    Object.defineProperty(win.navigator, 'canShare', { value: () => true, configurable: true });
    Object.defineProperty(win.navigator, 'share', { value: async () => { const e = new Error('x'); e.name = 'NotAllowedError'; throw e; }, configurable: true });
  });
  w6.E("buildShareFile = async () => new File(['png'], 'a.png', { type: 'image/png' }); go('law'); shareCache = { key: null, file: null, busy: null };");
  w6.E('A.shareDay()'); await sleep(20);
  ok(/toca «Compartir mi día» otra vez/.test(w6.text()), 'si iOS no deja abrir Compartir, pide tocar otra vez');
  w6.E("go('forest'); go('law')");
  ok(!/otra vez/.test(w6.text()), 'el aviso se borra al cambiar de pantalla');

  // 7 sin Compartir con archivos: descarga la imagen
  const w7 = boot({ 'arraigo.hist': h3, 'arraigo.result': result(h3) });
  let dl = null;
  w7.URL.createObjectURL = () => 'blob:x'; w7.URL.revokeObjectURL = () => {};
  w7.HTMLAnchorElement.prototype.click = function () { dl = this.download; };
  w7.E("buildShareFile = async () => new File(['png'], 'arraigo-mi-dia-2026-12-01.png', { type: 'image/png' }); go('law');"); await sleep(20);
  w7.E('A.shareDay()'); await sleep(20);
  ok(dl === 'arraigo-mi-dia-2026-12-01.png', 'sin Compartir: descarga la imagen');

  // 8 si no se puede dibujar, lo dice
  const w8 = boot({ 'arraigo.hist': h3, 'arraigo.result': result(h3) });
  w8.E("go('law')"); await sleep(20); w8.E('A.shareDay()'); await sleep(20);
  ok(/No pude crear la imagen/.test(w8.text()), 'sin canvas: aviso claro');

  console.log(fails ? fails + ' FALLAS' : 'TODO OK'); process.exit(fails ? 1 : 0);
})();
