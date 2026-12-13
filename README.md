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

- **Configurar sesión (1 y 2):** etiqueta, duración (10–120 min), lugar por GPS real (radio de 150 m; si el GPS tiene un margen mayor, la app avisa «ubicación imprecisa» y no asigna lugar) y hora de inicio automática. Franjas: Madrugada 0:00–4:59, Mañana 5:00–11:59, Tarde 12:00–17:59 y Noche 18:00–23:59.
- **Plantar con un toque:** con historial, el paso 1 muestra «Plantar · 60 min» con tu etiqueta y lugar, y planta con tu última duración, lugar y sonido. «Cambiar ajustes» abre el paso 2. La primera vez, mientras creas una etiqueta o en un lugar nuevo sin nombre, el botón dice «Elegir duración y lugar» y lleva al paso 2. Si un experimento pide un plan «Si–entonces», el toque te lleva al paso 2 para escribirlo; si pide visualizar, abre la visualización.
- **Navegación:** una barra abajo con tres pestañas: **Plantar**, **Bosque** y **Yo**. «Yo» reúne tu declaración, Etiquetas, Lugares, Bitácora de leyes, Experimentos, Recordatorios y «Datos y copias» (Google Drive, Forest, copias de seguridad, datos de ejemplo y, aparte, borrar el historial). En el paso 1, «N votos hoy ›» abre tus votos del día. La barra no aparece en el paso 2, durante la sesión ni en sus resultados. «Volver a detectar» la ubicación está en Lugares.
- **Pronóstico:** estados E (éxito), F (abandono) y R (más de 24 h sin sesiones), con el historial por etiqueta, duración, lugar y hora. Hay dos motores. **Markov** suma por separado lo que aporta cada parámetro (lugar y hora pesan 0,7 porque están relacionados). La **regresión logística** estima todos los pesos a la vez con todo el historial, sin partirlo por estado ni por parámetro: un lugar que casi siempre va con la misma etiqueta no cuenta dos veces la misma evidencia, y un valor con menos de 10 sesiones no tiene peso propio. La app usa la regresión logística cuando hay al menos 10 sesiones del resultado menos frecuente por cada peso que estima y, en el 30 % más reciente de tu historial, su error (Brier) es menor que el de Markov; si no, sigue con Markov. Con los datos de ejemplo activados usa siempre Markov. La tarjeta «¿Acierta el pronóstico?» dice qué motor está en uso y por qué.
- **Sugerencias:** solo cambian la duración o el lugar, nunca la etiqueta: quien decides ser no se negocia. Un cambio de duración se aplica con botón. Un cambio de lugar tiene botón solo si el GPS confirma que estás en ese lugar (y entonces el lugar vuelve a automático); si no, aparece como dato («En Biblioteca tu pronóstico sería 75 %») y el botón aplica solo la duración, con su propio porcentaje. Seguir una sugerencia nunca copia coordenadas a otro lugar. Una sugerencia solo propone un lugar donde la etiqueta ya tiene al menos 10 sesiones (contando los datos de ejemplo si están activados): no manda a leer al gimnasio porque allí siempre completas el entrenamiento. La celda «mejor» de «¿Cuánto y dónde?» sigue la misma regla.
- **Sesión difícil:** si el pronóstico queda por debajo del 60 %, la app no muestra el porcentaje como veredicto. Dice «Sesión difícil», propone lo que la haría más fácil (con las reglas de las sugerencias) y pide un plan «Si…, entonces…» opcional, que se guarda con la sesión como nota (columna «nota» de la hoja). Con un experimento activo en esa etiqueta no pide el plan: manda la condición del experimento. Lo mismo vale para la alerta de lugar y para la pantalla después de abandonar.
- **Plantar:** temporizador basado en la hora real, que sigue contando aunque cierres la app. Tienes 10 s para cancelar sin penalización. Con **Enfoque profundo** activo (interruptor arriba de la pantalla, solo se puede cambiar en los primeros 10 s y la app recuerda tu última elección), si sales de Arraigo más de 10 s el árbol se seca; con Enfoque profundo desactivado puedes usar otras apps sin perderlo (iOS no permite distinguir entre cambiar de app y bloquear la pantalla; la app mantiene la pantalla encendida durante la sesión, lo que en apps de pantalla de inicio exige iOS 18.4 o posterior, y avisa si no lo consigue). **Pausa de 5 min** (interruptor a la derecha de «Rendirme», una por sesión): detiene el reloj y te deja salir de la app sin secar el árbol; al terminar, la sesión sigue sola y, si no has vuelto, cuentan de nuevo los 10 s (la app lo avisa durante la pausa). También puedes quitarla antes, pero se gasta igual. El tiempo en pausa no cuenta como enfoque y la sesión queda marcada en el historial (`paused: true`).
- **Votos de identidad (sin monedas):** cada sesión completada es un voto por quien eliges ser según su etiqueta («un voto más por alguien que estudia») y vale uno, dure lo que dure. Las sesiones importadas de Forest también cuentan. Abandonar no resta: la pantalla lo trata como información y muestra tu tasa real de regreso. Completar justo después de un abandono es un **voto de regreso**. No hay saldo, rachas ni tienda; el encabezado muestra tus votos de hoy. Los datos de ejemplo no cuentan como votos.
- **Chequeo corporal:** al terminar puedes anotar qué notas en el cuerpo (Calma, Claridad, Ligereza, Energía, Nada especial) o crear tu propio registro con «+ Crear registro». Es opcional y se guarda con la sesión (`feel`).
- **Sonidos de sesión:** tono de fondo y sonidos de la naturaleza sintetizados en el teléfono, que acompañan la sesión (ver abajo).
- **Resultados:** cada sesión actualiza tu historial, tus votos y tu matriz de transiciones.
- **Bosque y estadísticas:** día, mes y año. La cuadrícula muestra **1 árbol por sesión**: vivos en círculo y secos en cuadrado, sin casillas vacías, y crece fila a fila. Con más de 72 sesiones en el período, cada árbol vale N sesiones y la leyenda lo dice («1 árbol = 3 sesiones»). El árbol de la sesión es siempre el mismo: ya no se elige especie; **Tus votos** por identidad (Arraigo, Forest y sin voto), tu mayoría, votos de regreso, lo que notaste al terminar y tu declaración («Soy una persona que…»); **mapa de calor** por parámetro (etiqueta, duración, lugar u hora): cada fila es un valor y cada columna un estado de partida (E, F, R; «aquí» marca el tuyo); el color es la diferencia con tu promedio desde ese estado (verde por encima, naranja por debajo), una celda punteada tiene menos de 10 sesiones y al tocarla ves el dato crudo y cómo lo suaviza el modelo. Debajo, **¿Cuánto y dónde?** cruza duración × lugar con tu pronóstico completo (tu etiqueta, la franja actual y tu estado de partida): borde verde desde el 60 %, tu celda «actual» y la «sugerida» (o la «mejor» si ya pasas el umbral). Al tocar una celda puedes usarla con las mismas reglas que la sugerencia: la duración siempre; el lugar, solo si el GPS confirma que estás allí. Al final, la matriz global.
- **La ley que te arraiga:** al terminar una sesión, «Ver la ley que te arraiga» (con «Ver mis votos» debajo) abre una ley de *El Código del Poder* que refuerza la identidad de la etiqueta («La ley de alguien que estudia»), con su frase, la ley, una acción para tu vida personal o tus negocios y la fuente. Cada etiqueta tiene cuatro leyes (Estudiando, Aprendiendo, Leyendo, Negociando, Entrenando, Construyendo, Reflexionando, Contemplando y Descansando; la etiqueta se reconoce aunque lleve emojis de Forest): primero salen las que no has visto y, cuando ya viste las cuatro, la que menos veces has visto. «Otra ley» pasa a la siguiente del grupo. Si abandonas, sale una ley de regreso (27, 334 o 36). Una sesión sin etiqueta, o con una etiqueta que aún no tiene leyes asignadas, muestra la ley del día del libro. «Guardar en mi bitácora» la guarda con la acción elegida; la ves en Yo → «Bitácora de leyes». Las 365 leyes están en `leyes.js` y funcionan sin internet; los grupos por etiqueta se editan en `LEYES.POOLS`.
- **Compartir mi día:** en la pantalla de la ley, el botón «Compartir mi día» crea una imagen vertical (1080×1920) con tus votos de hoy por identidad, tus minutos de enfoque y la ley de la etiqueta con más votos, y abre la hoja Compartir del iPhone. No se conecta con ninguna red: tú eliges dónde enviarla. Aparece cuando tienes al menos un voto hoy.
- **Alerta de lugar recurrente:** con Arraigo abierta en Configurar sesión, si el GPS te ubica en un lugar guardado (con ubicación fijada) aparece «Estás en …» con la identidad que sueles votar allí, el pronóstico y un botón para plantar ya. «Ahora no» o plantar la silencian 4 horas en ese lugar. iOS no permite usar el GPS con la app cerrada, así que solo avisa con la app en pantalla.
- **Recordatorios en el Calendario:** en Yo → «Recordatorios», Arraigo propone un recordatorio semanal por etiqueta a partir de tu historial (la franja con más éxito, tu hora y tus días habituales, tu duración), lo ajustas y descargas un archivo `.ics`. El Calendario del iPhone guarda los eventos con su alarma y avisa aunque Arraigo esté cerrada y sin internet; no pide permisos de notificación.

## Experimentos

Yo → «Experimentos». Pon a prueba una idea con tus propias sesiones de una etiqueta. El diseño sigue el marco de *El Arquitecto de la Realidad*: la hoja de diseño del ciclo (Apéndice B), la advertencia del capítulo 10 sobre la visualización y la revisión semanal (Apéndice C).

- **Crear (hoja de diseño del ciclo):** nombre, etiqueta (la identidad por la que vota cada sesión), **prueba del alma** (¿ligereza o tengo que convencerme?; si tienes que convencerte, la app lo advierte), condiciones (mínimo dos), asignación, leyes que pone a prueba, hipótesis y **plan B** (qué harás si un día no sale). Un solo experimento activo por etiqueta.
- **Condiciones:**
  - *Visualizar*: 30 s para vivir la escena desde dentro y con los sentidos, como si ya fueras esa persona (no la postal de la victoria).
  - *Diapositiva + obstáculo*: 20 s de escena y después, obligatorio, el obstáculo probable y cómo lo atraviesas. Es la versión que el capítulo 10 recomienda: fantasear solo con el resultado puede reducir el esfuerzo.
  - *Si–entonces*: escribir el plan antes de plantar.
  - *Control*: plantar como siempre.
- **Asignación:** la app elige la condición, no tú. Por defecto **al azar por sesión**: la condición sorteada se mantiene hasta que registres esa sesión (cancelar en los 10 s o cerrar la app no vuelve a sortear). Con **semanas alternas** cada semana (lunes a domingo) toca una condición, en orden; la app advierte que una diferencia puede venir de la semana —la novedad del comienzo o el valle de la decepción— y no de la condición.
- **Registro:** cada sesión del experimento guarda `exp` y `cond` (y `expPlan` o `expVis`). Los abandonos cuentan en su condición.
- **Avance:** «Te presentaste N veces» y la tasa de éxito por condición, con los abandonos incluidos. El 30 es el umbral para concluir, no una racha que defender.
- **Ajustes (revisión semanal):** en cada experimento puedes anotar un ajuste por pieza del ciclo (señal, anhelo, respuesta, recompensa, importancia, identidad u otro). **No cambian el experimento en curso.** Al crear el siguiente, la app te pregunta uno por uno si lo aplica; los que no decidas siguen pendientes, y el nuevo experimento muestra los que aplicaste.
- **Cerrar** un experimento lo archiva con sus sesiones y sus ajustes.
- **Hoja de Google:** las sesiones de un experimento llevan las columnas `experimento` y `condicion`. El receptor ya está actualizado (versión 2 de la implementación, misma URL). Para futuras actualizaciones: Implementar → Administrar las implementaciones → editar → Nueva versión; así la URL no cambia.

## Sonidos de sesión

En el paso 2, toca **Sonido de la sesión** para elegir qué acompaña tu sesión. Durante la sesión, la barra de sonido (encima de «Rendirme») muestra lo que suena, lo pausa o lo reanuda sin detener el reloj, y con **Ajustar** abre la misma pantalla: los cambios suenan al instante.

- **Sonar durante la sesión:** interruptor general. Encendido, el sonido empieza al plantar y se desvanece al terminar, al rendirte o al cancelar. Apagado, la sesión transcurre en silencio.
- **Tono de fondo:** uno a la vez o ninguno, entre 174, 396, 417, 528, 639, 741 y 852 Hz. Es una opción estética: no hay evidencia científica sólida de que cada frecuencia tenga efectos propios, así que la app no les atribuye beneficios.
- **Ruido de fondo:** toca la tarjeta y se abre **Sintonizar ruido**, un pad con ocho ruidos de color: marrón, rosa, blanco, gris, azul, violeta, profundo y verde. La posición del aro decide la mezcla (por ejemplo «Marrón 50 % · Rosa 50 %») y el centro es silencio. Mientras arrastras suena en vivo; **Aplicar** lo guarda y la ✕ vuelve a lo que tenías. También se mueve con las flechas y VoiceOver anuncia el ruido. Los ocho tienen el mismo volumen percibido (medido con ponderación A), así que cambiar de color no da saltos. Suena junto al tono y la naturaleza, y cada sesión guarda en el historial qué ruido usaste.
- **Naturaleza:** lluvia, viento, olas, fuego, tormenta y arroyo. Combina hasta **3 a la vez**.
- **Volumen de la mezcla** y **Escuchar** para oír una muestra antes de plantar.
- Con la **pausa de 5 min**, el sonido también descansa y vuelve cuando la sesión sigue.

Cómo funciona:

- Todo se **sintetiza en el teléfono** (Web Audio, archivo `sonido.js`): no hay grabaciones, no pesa casi nada y suena sin internet. Cada elemento tiene su volumen calibrado para que se escuchen parejos.
- Cada sesión recibe una **semilla** (un número que guía el azar del generador): con la misma semilla, las gotas, los chasquidos del fuego y los truenos caen en los mismos momentos. Al terminar, la sesión guarda qué sonó en el historial (`snd: { tone, elems, seed }`), listo para estudiar más adelante qué sonidos acompañan tus éxitos. Este campo no se envía a la hoja de Google.
- Tus preferencias de sonido se guardan en el teléfono (`arraigo.sound`).

Límites del iPhone:

- En iOS 17 o posterior, el sonido se oye aunque el iPhone esté en **silencio**, como una app de música; por eso también detiene la música o el pódcast que estés escuchando en otra app.
- iOS **pausa el audio** de las apps web al bloquear la pantalla o salir de la app. Arraigo ya intenta mantener la pantalla encendida durante la sesión; si el sonido se detiene, la barra dice «Toca ▶ para activar el sonido» y basta un toque para que vuelva.
- Si abres Arraigo con una sesión ya en curso, iOS exige un primer toque para empezar a sonar.

## Importar historial de Forest

Yo → «Datos y copias» → «Importar historial de Forest» y elige el archivo exportado desde Forest (guárdalo antes en la app Archivos o en iCloud Drive). Las etiquetas se cargan tal como están en Forest, con sus emojis. Cada sesión se convierte en una transición E, F o R según cómo terminó la anterior y el tiempo entre ellas. Forest no guarda la ubicación ni la duración planeada de las sesiones abandonadas; esa duración se estima con la duración más usada para esa etiqueta. Importar dos veces el mismo archivo no duplica sesiones. Al importar se desactivan los datos de ejemplo.

## Editar etiquetas

Yo → «Etiquetas». Toca «Editar» junto a la etiqueta, escribe el nombre correcto y guarda: el cambio se aplica a todas tus sesiones; así, la etiqueta conserva su historial y su pronóstico. Si el nombre nuevo ya existe, la app te avisa cuántas sesiones se van a sumar y te pide confirmar la fusión.

**La etiqueta de una sola sesión:** si al plantar elegiste la etiqueta equivocada, puedes corregir esa sesión sin tocar las demás. Al terminarla, la pantalla de sesión completada o abandonada muestra «Etiqueta: … · Cambiar». Después, en el Bosque toca un árbol (cuando 1 árbol = 1 sesión) o abre «Ver las N sesiones», que lista las sesiones del período de la más reciente a la más antigua. Antes de guardar ves cómo quedan los votos y las sesiones del mes de las dos etiquetas; al guardar, el pronóstico se recalcula, la fila de tu hoja de Google Drive se actualiza (su id sale de la hora de inicio) y un aviso ofrece «Deshacer». No se puede cambiar durante la sesión, ni en las sesiones de un experimento (para no alterar sus resultados) ni en las importadas de Forest, que conservan su etiqueta original. Toda sesión lleva etiqueta: no existe la opción «Sin etiqueta».

**Se lee como:** la app convierte la etiqueta en identidad («Pensando» → «alguien que piensa», «Leyendo la Biblia» → «alguien que lee la Biblia»), con los verbos irregulares y las tildes resueltos. Si una etiqueta no es un gerundio o quieres otra frase, escríbela en «Se lee como: alguien que…»; vacío vuelve a la regla.

## Lugares

Yo → «Lugares». Renombra un lugar (el cambio llega a todas sus sesiones), bórralo de la lista (sus sesiones se conservan con ese nombre), **fija aquí** su ubicación con el GPS actual o **quita su ubicación** para que deje de reconocerse solo. Si dos lugares guardados quedan a menos de 150 m, la app lo advierte.

## ¿Acierta el pronóstico?

En «Bosque y estadísticas», la tarjeta **¿Acierta el pronóstico?** pronostica cada sesión de tu historial usando solo las anteriores (sin datos de ejemplo) y muestra el error medio (puntuación de Brier: más bajo es mejor) frente a un pronóstico que solo mira el estado de partida, y una tabla «cuando dijo… ¿cuántas veces pasó?». **Ajustar los pesos con mi historial** prueba combinaciones de pesos con el 70 % más antiguo y las juzga en el 30 % más reciente; solo propone usarlas si mejoran ahí. Siempre puedes volver a los pesos originales. La tarjeta también dice qué motor da el pronóstico (Markov o regresión logística) y el error de cada uno en tus sesiones recientes; la tabla y los pesos son los del motor de Markov.

## Copia de seguridad

Yo → «Datos y copias» → «Exportar copia de seguridad» guarda un archivo JSON con tu historial, ajustes, lugares, etiquetas y bitácora (no incluye la URL del receptor, que lleva tu clave). Yo → «Datos y copias» → «Restaurar una copia» lo carga en otro teléfono o tras borrar datos; antes de reemplazar, revisa cada sesión de la copia, te muestra cuántas trae y te pide confirmar. Si alguna está dañada (por ejemplo, un archivo editado a mano), no restaura nada y te dice cuál: tu historial sigue igual. Si el teléfono no deja guardar (almacenamiento lleno), la app lo avisa en pantalla.

## Sincronizar con Google Drive

Yo → «Datos y copias» → «Google Drive». Pega la URL del receptor (Apps Script vinculado a tu hoja «Arraigo — historial de sesiones», ver `receptor/Receptor.gs`) con su clave `?k=…`. Desde ahí, cada sesión —las de Arraigo y las importadas de Forest— se envía a la hoja «Sesiones»; sin internet espera y se envía al volver la conexión. Si cambias una etiqueta, el chequeo o el motivo, la fila se actualiza en vez de duplicarse. La URL se guarda solo en el teléfono: no está en este repositorio.

**Si la URL se compartió o quedó a la vista** (un chat, una captura de pantalla), cambia la clave: pega en Apps Script la versión actual de `receptor/Receptor.gs`, guarda y ejecuta `rotarClave`. La clave anterior deja de servir al instante. La URL nueva es la de «App web» en Implementar → Administrar las implementaciones (termina en `/exec`), seguida de `?k=` y la clave que muestra el registro de ejecución; la que termina en `/dev` no sirve para Arraigo. En Yo → «Datos y copias» → «Google Drive», toca «Desconectar», confirma y pega la URL nueva. No hace falta volver a implementar. Las sesiones que no se pudieron enviar mientras tanto siguen en el teléfono y se envían al reconectar, sin duplicar filas.

## Datos

- Todo se guarda en el teléfono (almacenamiento local de Safari). Si activas la sincronización, también se copia a tu propia hoja de Google; no hay otro servidor ni cuentas.
- Los **datos de ejemplo** vienen desactivados: el pronóstico usa solo tu historial real. Si quieres ver la app con datos desde el primer día, actívalos en Yo → «Datos y copias» → «Datos de ejemplo». Si ya los habías activado, siguen así hasta que los apagues allí.
- Yo → «Datos y copias» → «Borrar mi historial» (en la zona de riesgo) reinicia tus sesiones.
- Si borras los datos de Safari o desinstalas la app, el historial se pierde: exporta una copia de seguridad de vez en cuando. Safari y el ícono de la pantalla de inicio guardan sus datos por separado.

## Pruebas

`pruebas/` comprueba la app en un navegador simulado: `cd pruebas && npm install && npm test`. Corre todas las tandas, aunque alguna falle, y al final dice cuáles fallaron. No forma parte de lo que instala el teléfono.

## Actualizar la app

Cambia `VERSION` en `sw.js` (por ejemplo `arraigo-v2`) cada vez que publiques cambios; así el teléfono descarga la versión nueva.

## Archivos

`index.html`, `styles.css`, `model.js` (modelo de Markov: pronóstico, consejo, backtest y ajuste de pesos), `app.js` (interfaz, guardado y sincronización), `leyes.js` (las 365 leyes y sus grupos por etiqueta), `sonido.js` (motor de sonidos de sesión), `sw.js` (funcionamiento sin conexión), `manifest.webmanifest`, `receptor/Receptor.gs` (receptor de sincronización para Google Apps Script), `icons/`, `fonts/` (Inter y Space Grotesk, licencia SIL OFL).
