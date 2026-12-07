/**
 * Arraigo · receptor de sesiones (Google Apps Script)
 *
 * Recibe las sesiones que envía Arraigo y las guarda en la hoja «Sesiones»
 * de la hoja de cálculo a la que está vinculado este script.
 * Cada sesión tiene un id estable: si llega de nuevo (por ejemplo, tras
 * renombrar una etiqueta), su fila se actualiza en vez de duplicarse.
 *
 * Instalación: Extensiones → Apps Script en la hoja «Arraigo — historial de sesiones»,
 * pega este código, ejecuta «instalar» una vez (crea la hoja y una clave secreta propia)
 * e implementa como «Aplicación web» (Ejecutar como: yo · Quién tiene acceso: cualquier persona).
 * Luego ejecuta «mostrarUrl»: el registro de ejecución muestra la URL completa que va en Arraigo.
 * La clave vive en las propiedades del script, no en este código.
 *
 * Para actualizar el código sin cambiar la URL: Implementar → Administrar las implementaciones →
 * editar (lápiz) → Versión: Nueva versión → Implementar. «Nueva implementación» crea otra URL.
 */
const HOJA = 'Sesiones';
const ZONA = 'America/Bogota';
const COLUMNAS = ['id', 'inicio', 'fin', 'fecha', 'etiqueta', 'minutos_planeados', 'minutos_reales', 'resultado', 'fuente', 'especie',
  'lugar', 'franja', 'estado_partida', 'motivo_abandono', 'chequeo', 'pausa', 'deep_focus', 'nota', 'sincronizado', 'experimento', 'condicion'];
const COL_SINC = COLUMNAS.indexOf('sincronizado') + 1;

function doGet(e) {
  return salida_({ ok: clave_(e), app: 'arraigo-receptor' });
}

function doPost(e) {
  if (!clave_(e)) return salida_({ ok: false, error: 'token' });
  let cuerpo;
  try { cuerpo = JSON.parse(e.postData.contents); } catch (err) { return salida_({ ok: false, error: 'JSON inválido' }); }
  const filas = Array.isArray(cuerpo.rows) ? cuerpo.rows : [];
  if (cuerpo.ping || !filas.length) return salida_({ ok: true, added: 0, updated: 0 });

  const candado = LockService.getScriptLock();
  candado.waitLock(25000);
  try {
    const hoja = hoja_();
    // Las filas escritas antes de agregar columnas nuevas se completan con celdas vacías.
    const datos = hoja.getDataRange().getValues().map((f) => (f.length < COLUMNAS.length ? f.concat(new Array(COLUMNAS.length - f.length).fill('')) : f.slice(0, COLUMNAS.length)));
    const pos = {};
    for (let i = 1; i < datos.length; i++) if (datos[i][0] !== '') pos[String(datos[i][0])] = i;
    const ahora = new Date();
    let nuevas = 0, actualizadas = 0;
    filas.forEach((r) => {
      if (!r || !r.id) return;
      const fila = aFila_(r, ahora);
      const i = pos[String(r.id)];
      if (i != null) { datos[i] = fila; actualizadas++; }
      else { pos[String(r.id)] = datos.length; datos.push(fila); nuevas++; }
    });
    const cuerpoHoja = datos.slice(1).sort((a, b) => toMs_(a[1]) - toMs_(b[1]));
    if (cuerpoHoja.length) hoja.getRange(2, 1, cuerpoHoja.length, COLUMNAS.length).setValues(cuerpoHoja);
    hoja.getRange(2, 2, Math.max(1, cuerpoHoja.length), 2).setNumberFormat('yyyy-mm-dd hh:mm');
    hoja.getRange(2, COL_SINC, Math.max(1, cuerpoHoja.length), 1).setNumberFormat('yyyy-mm-dd hh:mm');
    return salida_({ ok: true, added: nuevas, updated: actualizadas, total: cuerpoHoja.length });
  } finally {
    candado.releaseLock();
  }
}

function aFila_(r, ahora) {
  const ini = new Date(Number(r.start)), fin = new Date(Number(r.end));
  return [
    String(r.id), ini, fin, Utilities.formatDate(ini, ZONA, 'yyyy-MM-dd'), r.tag || '',
    r.plan === '' || r.plan == null ? '' : Number(r.plan), Number(r.real) || 0, r.ok ? 'completada' : 'abandonada',
    r.src || 'arraigo', r.sp || '', r.place || '', r.band || '', r.from || '', r.reason || '', r.feel || '',
    r.paused ? 'sí' : '', r.deep || '', r.note || '', ahora, r.exp || '', r.cond || ''
  ];
}

function hoja_() {
  const libro = SpreadsheetApp.getActive();
  if (libro.getSpreadsheetTimeZone() !== ZONA) libro.setSpreadsheetTimeZone(ZONA);
  let hoja = libro.getSheetByName(HOJA);
  if (!hoja) {
    const primera = libro.getSheets()[0];
    hoja = primera.getLastRow() <= 1 ? primera.setName(HOJA) : libro.insertSheet(HOJA);
  }
  hoja.getRange(1, 1, 1, COLUMNAS.length).setValues([COLUMNAS]).setFontWeight('bold');
  hoja.setFrozenRows(1);
  return hoja;
}

const toMs_ = (v) => (v instanceof Date ? v.getTime() : Number(new Date(v)) || 0);
const clave_ = (e) => !!(e && e.parameter && e.parameter.k && e.parameter.k === clave());

// La clave secreta se genera sola la primera vez y queda guardada en las propiedades del script.
function clave() {
  const p = PropertiesService.getScriptProperties();
  let k = p.getProperty('CLAVE');
  if (!k) { k = Utilities.getUuid().replace(/-/g, ''); p.setProperty('CLAVE', k); }
  return k;
}

// Ejecútala una vez: prepara la hoja «Sesiones» y la clave.
function instalar() {
  hoja_();
  clave();
  Logger.log('Listo. Ahora implementa como aplicación web y ejecuta «mostrarUrl».');
}

// Cambia la clave secreta: úsala si la URL se compartió o quedó a la vista (un chat, una captura de pantalla).
// La clave anterior deja de servir al instante y no hace falta volver a implementar. Después, en Arraigo
// (Yo → Datos y copias → Google Drive): Desconectar y pegar la URL nueva que indica el registro de ejecución.
function rotarClave() {
  PropertiesService.getScriptProperties().deleteProperty('CLAVE');
  clave();
  mostrarUrl();
}

// Muestra la URL que se pega en Arraigo (Yo → Datos y copias → Google Drive).
// Ejecutada desde el editor, getUrl() suele dar la URL de prueba (termina en /dev), que no sirve para Arraigo.
// En ese caso muestra la clave y dónde está la URL /exec a la que se le añade.
function mostrarUrl() {
  const url = ScriptApp.getService().getUrl();
  if (!url) { Logger.log('Aún no hay implementación web: Implementar → Nueva implementación → Aplicación web.'); return; }
  if (/\/exec$/.test(url)) { Logger.log(url + '?k=' + clave()); return; }
  Logger.log('Clave: ' + clave());
  Logger.log('La URL para Arraigo es la de «App web» en Implementar → Administrar las implementaciones (termina en /exec), seguida de ?k= y esta clave. La que termina en /dev no sirve para Arraigo.');
}
const salida_ = (o) => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
