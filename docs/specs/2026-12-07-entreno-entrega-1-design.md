# Entreno · entrega 1: WODs, kg y volumen semanal

**Estado:** aprobado por la persona el 2026-12-07.

## Intención

La persona entrena CrossFit casi a diario y su objetivo es **ganar masa muscular**. Sus grupos prioritarios son **pierna, glúteo y hombro/brazo**. Hoy no sabe cuánto volumen hace realmente en esos grupos.

Esta entrega convierte el WOD del box (una captura de Cross Hero) en datos estructurados con el mínimo esfuerzo. También guarda los kg que movió de verdad y muestra el volumen semanal por grupo. Es la base de la entrega 2: generar la sesión de fuerza del jueves con progresión de cargas.

## Objetivos

- Pasar de la captura a ejercicios revisables en menos de un minuto, **sin pagar API**: se usa la acción «Preguntar a Claude» de la app de Claude del iPhone, con la cuenta de la persona.
- Revisar y corregir lo que haya entendido Claude: fecha, ejercicios y grupos.
- Apuntar los **kg reales por serie** en los bloques de fuerza y complementarios, y **un peso** en el metcon.
- Ver las **series efectivas de la semana** por grupo prioritario frente al objetivo de 10–20, y la carga de las últimas 48 h.
- Ver en un **mapa corporal (delante y detrás)** qué grupos musculares se han trabajado más en la semana.

## No objetivos (entrega 2 o posteriores)

- Generar la sesión de fuerza del jueves, su registro con temporizador y la regla de progresión.
- Estimar 1RM a partir de porcentajes y kg. Se guardan los datos para poder hacerlo después.
- Entrenos de gimnásticos y piscina.
- Pegar el WOD como texto dentro de la app. Hoy la vía es solo la captura compartida con el atajo.

## Anti-objetivos

- Que revisar el WOD se convierta en un trámite largo: los kg son opcionales y se puede confirmar sin ellos.
- Que un WOD mal leído contamine el volumen: nada cuenta hasta que se confirma.
- Inventar datos: si Claude no da series o carga, se quedan vacías.

## Restricciones

- Coste cero: sin API de Anthropic para esta vía.
- Repositorio público: ningún secreto en el código. El atajo pide el token al añadirse, como el de Salud.
- Mismo stack: Supabase (Postgres + Edge Functions), React PWA y TDD.
- Formato que devuelve Claude, fijado en `WOD_PROMPT` de `tools/build-shortcut.mjs`:
  `{"fecha":"AAAA-MM-DD|null","bloques":[{"tipo":"fuerza|metcon|gimnasticos|accesorio|otro","formato":"…","ejercicios":[{"nombre","patron","grupos":[…],"series":n|null,"reps":"…"|null,"carga":"…"|null}]}]}`.
  Puede venir con texto o bloque de código alrededor, o con errores.

## Enfoques considerados

1. **El atajo envía la respuesta de Claude a una función `ingest-wod` (elegido).** Es igual que el Atajo de Salud: mismo token y mismo patrón. El WOD queda «por revisar» en el servidor y la app lo muestra al abrirse.
2. **El atajo abre la app con el JSON en la URL** (`…/#entreno/importar?d=…`). No necesita token, pero las URL largas se cortan y obliga a abrir la app en ese momento.
3. **El atajo copia el JSON al portapapeles y abre la app.** iOS pide permiso cada vez que se pega, y es frágil si se copia otra cosa entre medias.

Se elige el 1 por robustez y coherencia con lo existente. La persona lo aprobó al validar el flujo de la prueba.

## Diseño

### Flujo

1. Captura en Cross Hero → Compartir → **«Hábitos · WOD»**.
2. El atajo hace tres pasos. Acepta **una o varias capturas** del mismo WOD:
   1. «Extraer texto de la imagen» (Apple), para cada captura, uniendo los textos en orden.
   2. «Preguntar a Claude» con `WOD_PROMPT` + texto.
   3. POST del texto devuelto a `ingest-wod` con `Authorization: Bearer <token>`. Termina con una notificación que muestra la respuesta de la función.
3. `ingest-wod`:
   - Extrae el primer objeto JSON del texto: quita los bloques de código y toma desde la primera `{` hasta su `}` de cierre.
   - Valida con zod. Normaliza tipo, patrón y grupos fuera de lista a `otro` o los descarta, y redondea las series a entero ≥ 1 o null.
   - Guarda el WOD como `pendiente`.
   - Responde «WOD recibido: N ejercicios. Revísalo en Entreno.».
   - Si no hay JSON válido, responde 422 «No se pudo leer el WOD. Vuelve a intentarlo.» y guarda el texto en bruto en `wod_ingest_log` (tabla nueva, como `health_ingest_log`, con limpieza a los 7 días) para depurar.
4. **Fecha por defecto** cuando `fecha` es null o tiene más de 7 días o está en el futuro: el día más reciente ≤ hoy (Europe/Madrid) con CrossFit o CF equipo en el plan (semana guardada o, si no hay, semana tipo). Si no hay ninguno en 7 días, hoy.
5. **Entreno** muestra arriba «WOD por revisar (fecha)». Al abrirlo:
   - bloques con su tipo y formato;
   - cada ejercicio con nombre y reps editables, grupos editables (chips, se pueden quitar y añadir de la lista) y botón para quitar el ejercicio;
   - botón «Añadir ejercicio» por bloque (nombre, patrón y grupos);
   - selector de fecha;
   - **kg**:
     - en bloques `fuerza` y `accesorio` hay una fila por serie (`series` o 1 si es null), con kg y reps; las reps se rellenan con `reps` si es un número; se pueden **añadir y quitar filas**, y al confirmar `wod_exercise.sets` = número de filas;
     - en `metcon` hay un único campo de kg para el ejercicio;
     - en `otro` y `gimnasticos` no hay kg;
   - **Confirmar** guarda los cambios, marca el WOD como confirmado y guarda las series. En `set_log` se guarda cada fila con kg o reps; las filas sin ninguno de los dos no se guardan. El metcon guarda una fila (`set_idx 0`, `reps` null) si tiene kg;
   - **Descartar** borra el WOD, previa confirmación.
7. Un WOD confirmado se ve en solo lectura con dos botones: **Editar**, que lo reabre en la misma revisión; al volver a confirmar se reemplazan sus ejercicios y series. Y **Borrar**, previa confirmación; sale del volumen.
6. Pueden coexistir varios WOD pendientes; se listan por fecha.

### Datos (migración nueva)

- `wod`: `id`, `user_id`, `day date`, `status text check in ('pendiente','confirmado')`, `raw jsonb` (lo que devolvió Claude, ya validado), `created_at`, `confirmed_at`.
- `wod_exercise`: `id`, `wod_id` (on delete cascade), `user_id`, `block_idx int`, `block_type text`, `block_format text`, `ord int`, `name text`, `pattern text`, `groups text[]`, `sets int null`, `reps text null`, `load_text text null`.
- `set_log`: `id`, `user_id`, `day date`, `source text check in ('wod','fuerza')`, `wod_exercise_id uuid null` (on delete cascade), `exercise text`, `set_idx int`, `kg numeric(5,1) null`, `reps int null`, `created_at`. La entrega 2 añadirá aquí las series de la sesión del jueves.
- RLS dueño en las tres tablas (patrón existente). `ingest-wod` escribe con la service role, con `OWNER_USER_ID` como dueño.
- Confirmar (o reconfirmar tras Editar) se hace en una única llamada RPC transaccional, `confirm_wod(wod_id, day, exercises jsonb, sets jsonb)`. Comprueba que el WOD es del usuario, reemplaza sus ejercicios y series, y pone `status='confirmado'` y `confirmed_at`. Los `sets` referencian a cada ejercicio por su posición en `exercises`.
- `wod_ingest_log`: `id`, `user_id`, `raw text`, `error text`, `created_at`; RLS lectura del dueño.

Las series efectivas por grupo de detalle (las mismas reglas de abajo, sin agrupar) alimentan el mapa corporal.

### Volumen (dominio puro, `supabase/functions/_shared/domain/volume.ts`)

- Grupos de detalle: cuadriceps, gluteo, isquios, gemelo, pecho, espalda, hombro, biceps, triceps, core.
- Grupos prioritarios mostrados:
  - **Pierna** = cuadriceps + isquios + gemelo (se cuenta una vez por ejercicio aunque toque varios);
  - **Glúteo** = gluteo;
  - **Hombro/brazo** = hombro + biceps + triceps (igual: una vez por ejercicio).
- Series efectivas por ejercicio confirmado:
  - `wod_exercise.sets` (o 1 si es null) × factor del bloque × factor del patrón;
  - factor del bloque: fuerza 1, accesorio 1, metcon 0,5, otro 0, gimnasticos 0;
  - factor del patrón: olímpico 0,5 (reparte entre muchos grupos) y el resto 1;
  - el resultado se suma a cada grupo prioritario que toque el ejercicio.
- Semana de lunes a domingo (como en Semana). El objetivo de 10–20 se pinta como franja.
- **Últimas 48 h**: series efectivas por grupo prioritario en los días hoy y ayer. Es la entrada de la entrega 2.

### Pantalla Entreno (esta entrega)

1. «WOD por revisar», si hay.
2. **Volumen de esta semana**: tres barras horizontales (pierna, glúteo, hombro/brazo) con la franja de 10–20 y el valor numérico. Las reglas de dataviz del proyecto aplican: una sola escala, etiquetas con color de texto y tooltip con el desglose por WOD.
3. **Mapa corporal de la semana**: figura humana de línea, **vista frontal y dorsal** lado a lado (estilo de ilustración anatómica sencilla: contorno negro, músculos delimitados). Cada región se rellena con una rampa secuencial de un solo tono (más oscuro = más series efectivas en la semana); las regiones sin trabajo quedan en blanco. Regiones y grupos:
   - delante: hombro (deltoides anterior), pecho, bíceps, core (abdominales y oblicuos), cuádriceps;
   - detrás: hombro (deltoides posterior), espalda (trapecio, dorsal), tríceps, glúteo, isquios, gemelo.
   Tocar una región muestra el grupo y sus series. Leyenda de la rampa y, debajo, la misma información en tabla (accesible). **La ilustración es propia (SVG dibujado para la app)**; la imagen de referencia que aportó la persona es un vector de banco de imágenes y no se reutiliza.
4. **Últimas 48 h**: los tres grupos con sus series. Sin juicio; la entrega 2 lo usará.
5. Lista de WOD confirmados de la semana (fecha y bloques); al tocar uno se ve en solo lectura.

### Atajo «Hábitos · WOD»

- Sale del generador `tools/build-shortcut.mjs`, que ya incluye `askClaude`, `WOD_PROMPT` y la prueba.
- Acciones: comentario, texto del token (pregunta de importación), extraer texto de la imagen, Preguntar a Claude, POST a `ingest-wod` y notificación.
- Entrada: imágenes, desde la hoja de compartir.
- Se elimina la versión de prueba.

## Lo decidido por la persona

- Vía sin API usando la app de Claude del iPhone, validada con una captura real.
- Apuntar los kg reales.
- Reparto en dos entregas; esta es la primera.

## Llamadas del diseñador (corregibles)

- Reglas de conteo de series (factores de bloque y olímpico) y agrupación de los grupos prioritarios.
- Regla de fecha por defecto.
- kg por serie en fuerza y accesorio, y un único kg en metcon.
- Confirmar sin kg está permitido.
- La revisión del WOD necesita conexión; no hay cola sin conexión en esta entrega.
- Los WOD confirmados se pueden editar y borrar; se pueden añadir y quitar series y ejercicios en la revisión.
- Varias capturas en un mismo envío forman un solo WOD.
- En `set_log` solo entran las filas con kg o reps.

## Lo que queda al constructor

- Estructura de componentes y estilos, siguiendo los existentes (`card`, `t`, `chip`, `btn`).
- Mensajes de error concretos.
- Pruebas: parser de la respuesta (con bloque de código, texto alrededor, JSON roto, campos fuera de lista), fecha por defecto, conteo de volumen, la RPC con pgTAP y la pantalla.

## Requisitos ya fijados para la entrega 2 (sesión de fuerza)

- **Considera los WOD de la semana** antes de proponer la sesión **definitiva**: con los de lunes, martes y miércoles se muestra una propuesta provisional; el jueves por la mañana la persona sube el WOD del jueves y, al confirmarlo, se recalcula y queda la definitiva.
- **Compartir en PDF** (más adelante; la sesión se hace con un compañero): un PDF de aspecto profesional con la sesión, el mapa corporal de los grupos trabajados en la semana y el porqué de cada elección.
- **Solo material de un box de CrossFit**: barra olímpica y discos, rack, mancuernas, kettlebells, barra de dominadas, anillas, cajón, bandas, GHD, remo/bici, balón medicinal y trineo si lo hay.
- **Solo fuerza**: sin metcon ni finisher al final.
- Prioriza pierna, glúteo y hombro/brazo; evita lo cargado fuerte en las 48 h previas; progresión según lo registrado; versión suave tras una jornada larga o sueño < 6 h.
