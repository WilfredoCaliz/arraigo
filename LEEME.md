# Arraigo · Tú decides quién eres

App web instalable (PWA) para iPhone: pantalla completa, funciona sin conexión y guarda todo en el propio teléfono.

## Instalar en el iPhone

1. Publica esta carpeta en cualquier alojamiento con **HTTPS** (GitHub Pages, Netlify, Cloudflare Pages…). Safari solo instala apps web servidas por HTTPS.
2. Abre la dirección en **Safari** (no en Chrome).
3. Toca **Compartir** → **Agregar a pantalla de inicio** → **Agregar**.
4. Abre Arraigo desde su ícono: se verá a pantalla completa, sin barra del navegador.
5. La primera vez, permite el acceso a la **ubicación** para que el GPS detecte tus lugares.

Después de la primera apertura, la interfaz queda guardada en el teléfono y abre sin internet.

## Qué hace

- **Configurar sesión (1 y 2):** etiqueta, duración (10–120 min), especie, lugar por GPS real (radio de 150 m) y hora de inicio automática.
- **Pronóstico de Markov:** estados E (éxito), F (abandono) y R (más de 24 h sin sesiones), con el historial por etiqueta, duración, lugar y hora. Lugar y hora pesan 0,7 porque están relacionados.
- **Sugerencias:** solo cambian la duración o el lugar, nunca la etiqueta: quien decides ser no se negocia.
- **Plantar:** temporizador basado en la hora real, que sigue contando aunque cierres la app. Tienes 10 s para cancelar sin penalización. Con **Deep Focus** activo (interruptor arriba de la pantalla, solo se puede cambiar en los primeros 10 s y la app recuerda tu última elección), si sales de Arraigo más de 10 s el árbol se seca; con Deep Focus desactivado puedes usar otras apps sin perderlo (iOS no permite distinguir entre cambiar de app y bloquear la pantalla; la app intenta mantener la pantalla encendida durante la sesión). **Pausa de 5 min** (interruptor a la derecha de «Rendirse», una por sesión): detiene el reloj y te deja salir de la app sin secar el árbol; al terminar la sesión sigue sola y, si no has vuelto, cuentan de nuevo los 10 s. También puedes quitarla antes, pero se gasta igual. El tiempo en pausa no cuenta como enfoque y la sesión queda marcada en el historial (`paused: true`).
- **Votos de identidad (sin monedas):** cada sesión completada es un voto por quien eliges ser según su etiqueta («un voto más por alguien que estudia») y vale uno, dure lo que dure. Las sesiones importadas de Forest también cuentan. Abandonar no resta: la pantalla lo trata como información y muestra tu tasa real de regreso. Completar justo después de un abandono es un **voto de regreso**. No hay saldo, rachas ni tienda; el encabezado muestra tus votos de hoy. Los datos de ejemplo no cuentan como votos.
- **Chequeo corporal:** al terminar puedes anotar qué notas en el cuerpo (Calma, Claridad, Ligereza, Energía, Nada especial) o crear tu propio registro con «+ Crear registro». Es opcional y se guarda con la sesión (`feel`).
- **Resultados:** cada sesión actualiza tu historial, tus votos y tu matriz de transiciones.
- **Bosque y estadísticas:** día, mes y año; **Tus votos** por identidad (Arraigo, Forest y sin voto), tu mayoría, votos de regreso, lo que notaste al terminar y tu declaración («Soy una persona que…»); grafo E/F/R por parámetro y matriz global.

## Importar historial de Forest

Menú → «Importar historial de Forest (CSV)…» y elige el archivo exportado desde Forest (guárdalo antes en la app Archivos o en iCloud Drive). Las etiquetas se cargan tal como están en Forest, con sus emojis. Cada sesión se convierte en una transición E, F o R según cómo terminó la anterior y el tiempo entre ellas. Forest no guarda la ubicación ni la duración planeada de las sesiones abandonadas; esa duración se estima con la duración más usada para esa etiqueta. Importar dos veces el mismo archivo no duplica sesiones. Al importar se desactivan los datos de ejemplo.

## Editar etiquetas

Menú → «Editar etiquetas». Toca «Editar» junto a la etiqueta, escribe el nombre correcto y guarda: el cambio se aplica a todas tus sesiones, así la etiqueta conserva su historial y su pronóstico. Si el nombre nuevo ya existe, la app te avisa cuántas sesiones se van a sumar y te pide confirmar la fusión.

## Sincronizar con Google Drive

Menú → «Sincronizar con Google Drive». Pega la URL del receptor (Apps Script vinculado a tu hoja «Arraigo — historial de sesiones», ver `receptor/Receptor.gs`) con su clave `?k=…`. Desde ahí, cada sesión —las de Arraigo y las importadas de Forest— se envía a la hoja «Sesiones»; sin internet espera y se envía al volver la conexión. Si cambias una etiqueta, el chequeo o el motivo, la fila se actualiza en vez de duplicarse. La URL se guarda solo en el teléfono: no está en este repositorio.

## Datos

- Todo se guarda en el teléfono (almacenamiento local de Safari). Si activas la sincronización, también se copia a tu propia hoja de Google; no hay otro servidor ni cuentas.
- Trae **datos de ejemplo** activados para que el pronóstico tenga sentido desde el primer día. Desactívalos en Menú → «Datos de ejemplo» para usar solo tu historial real.
- Menú → «Borrar mi historial» reinicia tus sesiones.
- Si borras los datos de Safari o desinstalas la app, el historial se pierde.

## Actualizar la app

Cambia `VERSION` en `sw.js` (por ejemplo `arraigo-v2`) cada vez que publiques cambios; así el teléfono descarga la versión nueva.

## Archivos

`index.html`, `styles.css`, `app.js` (interfaz y modelo), `sw.js` (funcionamiento sin conexión), `manifest.webmanifest`, `receptor/Receptor.gs` (receptor de sincronización para Google Apps Script), `icons/`, `fonts/` (Inter y Space Grotesk, licencia SIL OFL).
