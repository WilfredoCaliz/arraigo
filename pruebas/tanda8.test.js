// Tanda 8 · recordatorios en el Calendario (.ics): propuesta desde el historial, ajustes y archivo válido.
const boot = require('./boot'), fs = require('fs'), path = require('path');
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Historial: Estudiando casi siempre lunes y miércoles por la mañana (~7:10) con éxito; por la noche suele abandonar.
const base = new Date(); base.setHours(0, 0, 0, 0);
const at = (daysAgo, h, m) => { const d = new Date(base); d.setDate(d.getDate() - daysAgo); d.setHours(h, m); return d.getTime(); };
const ses = (tag, start, okk, dur) => ({ at: start + dur * 60e3, start, from: 'E', sel: { tag, dur, place: 'Biblioteca', placeName: 'Biblioteca', hour: 'Mañana' }, ok: okk, elapsed: dur * 60e3 });
const hist = [];
for (let k = 1; k <= 60; k++) {
  const d = new Date(at(k, 0, 0)), wd = (d.getDay() + 6) % 7;
  if (wd === 0 || wd === 2) hist.push(ses('Estudiando', at(k, 7, 5 + (k % 3) * 5), true, 45));
  if (wd === 4) hist.push(ses('Estudiando', at(k, 20, 0), k % 4 === 0, 45));
  if (wd === 5) hist.push(ses('Leyendo', at(k, 15, 40), true, 25));
}

(async () => {
  const w = boot({ 'arraigo.hist': hist, 'arraigo.settings': { seed: false } });
  const P = JSON.parse(w.E('JSON.stringify(remindProposal())'));
  const est = P.find((r) => r.tag === 'Estudiando'), lee = P.find((r) => r.tag === 'Leyendo');
  ok(P[0].tag === 'Estudiando' && est.on && lee.on, 'propone las etiquetas con más votos, activas · ' + P.map((r) => r.tag).join(', '));
  ok(est.time === '07:00' && /Mañana/.test(est.why), 'Estudiando: franja con más éxito (Mañana) y hora habitual redondeada · ' + est.time + ' · ' + est.why);
  ok(JSON.stringify(est.days) === '[0,2,4]' || JSON.stringify(est.days) === '[0,2]', 'días habituales · ' + est.days.map((d) => 'LMXJVSD'[d]).join(''));
  ok(est.dur === 45 && lee.dur === 25 && lee.time === '15:30' && JSON.stringify(lee.days) === '[5]', 'Leyendo: sábado 15:30, 25 min');

  // Sin historial: una propuesta inicial
  const w0 = boot({ 'arraigo.settings': { seed: false } });
  const P0 = JSON.parse(w0.E('JSON.stringify(remindProposal())'));
  ok(P0.length === 1 && P0[0].on && P0[0].days.join() === '0,1,2,3,4' && P0[0].time === '07:00', 'sin historial: lunes a viernes 07:00');

  // Pantalla y menú
  w.E("ui.menu = true; render()");
  ok(!!w.document.querySelector('[data-act=go][data-arg=remind]'), 'entrada en el menú');
  w.E("go('remind')");
  ok(/Recordatorios en el Calendario/.test(w.text()) && /Propuesta a partir de tu historial/.test(w.text()) && w.document.querySelectorAll('[data-act=remToggle]').length === P.length, 'pantalla con la propuesta');

  // Ajustes: apagar, día, hora, duración, alarma; luego volver a la propuesta
  w.document.querySelector('[data-act=remDay][data-arg="0:6"]').click();
  ok(w.E('cfg.reminders[0].days.includes(6)') && /Estos son tus ajustes/.test(w.text()), 'tocar un día lo agrega y guarda tus ajustes');
  const t = w.document.getElementById('remTime0'); t.value = '06:30'; t.dispatchEvent(new w.Event('change', { bubbles: true }));
  const du = w.document.getElementById('remDur0'); du.value = '60'; du.dispatchEvent(new w.Event('change', { bubbles: true }));
  const al = w.document.getElementById('remAlarm'); al.focus(); al.value = '15'; al.dispatchEvent(new w.Event('change', { bubbles: true }));
  ok(w.E('cfg.reminders[0].time') === '06:30' && w.E('cfg.reminders[0].dur') === 60 && w.E('cfg.remAlarm') === 15, 'hora, duración y alarma se guardan');
  ok(w.document.activeElement && w.document.activeElement.id === 'remAlarm', 'el foco se queda en el control tras redibujar');

  // Archivo .ics
  const ics = w.E('buildIcs(remList(), remAlarm(), new Date())');
  fs.writeFileSync(path.join(__dirname, 'node_modules', '.prueba.ics'), ics);
  const lines = ics.split('\r\n');
  ok(!/[^\r]\n/.test(ics) && ics.endsWith('\r\n'), 'líneas con CRLF');
  ok(lines.every((l) => Buffer.byteLength(l) <= 75), 'ninguna línea pasa de 75 bytes (plegado)');
  const evs = ics.split('BEGIN:VEVENT').length - 1, on = w.E('remList().filter(r=>r.on&&r.days.length).length');
  ok(evs === on && (ics.match(/END:VEVENT/g) || []).length === on && ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0'), on + ' eventos, uno por recordatorio activo');
  ok(/RRULE:FREQ=WEEKLY;BYDAY=MO,WE(,FR)?,SU/.test(ics) && /DTSTART:\d{8}T063000/.test(ics) && /DURATION:PT60M/.test(ics) && /TRIGGER:-PT15M/.test(ics), 'semanal sin fin, 06:30, 60 min y alarma 15 min antes');
  const unf = ics.replace(/\r\n /g, '');
  const m = unf.match(/DTSTART:(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})/), first = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  ok(first > new Date() && [0, 2, 4, 6].includes((first.getDay() + 6) % 7), 'el primer evento es futuro y cae en uno de los días elegidos · ' + first.toDateString());
  ok(/SUMMARY:Arraigo · alguien que estudia/.test(unf) && /URL:https:\/\/wilfredocaliz.github.io\/arraigo\//.test(unf), 'título con la identidad y enlace a la app');
  ok(w.E("icsEsc('a, b; c\\\\ d\\nfin')") === 'a\\, b\\; c\\\\ d\\nfin', 'escapa comas, punto y coma, barras y saltos');
  w.E("saveCfg({remAlarm:-1})"); ok(!/VALARM/.test(w.E('buildIcs(remList(), remAlarm())')), '«Sin alarma» no agrega alarma');

  // Descarga
  let dl = null, blobType = null;
  w.URL.createObjectURL = (b) => { blobType = b.type; return 'blob:x'; }; w.URL.revokeObjectURL = () => {};
  w.HTMLAnchorElement.prototype.click = function () { dl = this.download; };
  w.document.querySelector('[data-act=downloadIcs]').click();
  ok(dl === 'arraigo-recordatorios.ics' && blobType === 'text/calendar' && /Agregar todo/.test(w.text()), 'descarga arraigo-recordatorios.ics (text/calendar) y explica el paso');

  // Todo apagado: aviso
  w.E('remEdit((l) => l.forEach((r) => { r.on = false; }))'); dl = null;
  w.document.querySelector('[data-act=downloadIcs]').click();
  ok(dl === null && /Activa al menos un recordatorio/.test(w.text()), 'sin recordatorios activos no descarga');

  w.document.querySelector('[data-act=remReset]').click();
  ok(w.E('cfg.reminders') === null && /Propuesta a partir de tu historial/.test(w.text()), 'volver a la propuesta');

  // Compartir el archivo cuando el teléfono lo permite
  const shared = [];
  const w2 = boot({ 'arraigo.hist': hist }, (win) => {
    Object.defineProperty(win.navigator, 'canShare', { value: (d) => !!(d && d.files), configurable: true });
    Object.defineProperty(win.navigator, 'share', { value: async (d) => { shared.push(d); }, configurable: true });
  });
  w2.E("go('remind')"); w2.document.querySelector('[data-act=shareIcs]').click(); await sleep(20);
  ok(shared.length === 1 && shared[0].files[0].name === 'arraigo-recordatorios.ics', 'compartir el archivo .ics');

  console.log(fails ? fails + ' FALLAS' : 'TODO OK'); process.exit(fails ? 1 : 0);
})();
