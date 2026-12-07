# Cuerpo · entrega 1: peso, medidas y fotos — diseño

## Intención y porqué

La pestaña **Cuerpo** solo dice «Próximamente». El objetivo de la app incluye ganar músculo, y el diseño general (§7.5) pide ver la evolución del cuerpo con calma. Hay que hacerlo con tendencias y no con el número del día, con medidas con cinta cada pocas semanas y con fotos comparables. Esta entrega hace todo eso salvo el maniquí 3D, que irá en una entrega aparte. Las medidas guardadas aquí serán su entrada.

## Objetivos

1. **Peso:** tendencia con media móvil de 7 días en los últimos 90 días, más la grasa como dato orientativo.
2. **Medidas con cinta:**
   - 8 zonas, con una guía de cómo medir cada una;
   - historial y cambio frente a la medición anterior;
   - aviso si un valor parece un error de medida.
3. **Fotos de progreso:**
   - frontal, lateral y espalda;
   - guardadas **solo en el iPhone** (decisión del usuario);
   - comparación de dos fechas lado a lado.
4. **Aviso «Medidas y fotos»:** cada 2, 3 o 4 semanas (por defecto 3), ajustable y desactivable en Ajustes.

## No objetivos

- El maniquí 3D (entrega 2 de Cuerpo).
- Subir fotos a un servidor, sincronizarlas entre dispositivos o hacer copia de seguridad.
- Editar o borrar medidas pasadas desde la app. Se corrige guardando de nuevo el mismo día, que reemplaza.
- Registrar el peso a mano (llega de Salud).
- Objetivos de peso, juicios o recomendaciones de dieta (eso es Nutrición).

## Anti-objetivos

- **Fotos fuera del iPhone:** que salgan del móvil, ni siquiera a la base de datos o los logs.
- **Gráfica vacía sin explicación:** si no llega el peso, la tarjeta lo dice y señala qué revisar.
- **Número diario como protagonista:** el peso del día no aparece en grande; lo que se destaca es la media.
- **Guardar a ciegas un error de medida:** un valor sospechoso se confirma antes de guardarse.

## Restricciones

- **Repo público:** ninguna foto, medida ni peso real en el código, los tests o los documentos. Los datos de prueba son inventados.
- **Una sola zona horaria:** días en Europe/Madrid, como el resto de la app.
- **Estilo:** el visual de la app (tarjetas, `.card`, `.btn`, `.chip`). Gráficas con `LineChart` de `src/hoy/charts.tsx`, que ya da tooltip y tabla accesible.
- **PWA en iOS:**
  - la cámara se abre con `<input type="file" accept="image/*" capture="environment">`;
  - el almacenamiento es IndexedDB (`idb-keyval`, ya en el proyecto);
  - iOS puede borrar el almacenamiento de una PWA si no se usa en semanas. Se pide `navigator.storage.persist()` y se avisa de que las fotos viven solo en el iPhone.

## Enfoques

**Fotos.** Elegido por el usuario: **solo en el iPhone** (IndexedDB), por privacidad y sencillez; se pierden si se borra la app. Descartado: un bucket privado de Supabase Storage. Sobrevive a cambiar de móvil, pero las fotos estarían en un servidor.

**Medidas.** Elegido: una tabla `body_measure` con una columna por zona. Las zonas son fijas (8, del diseño general), así que las columnas dan validación y lectura simples. Descartado: filas zona/valor (EAV), más flexible pero sin necesidad.

**Aviso.** Elegido: calcularlo en `planWeek` / `planDay` como el resto de avisos, con la última fecha de medida y el intervalo de `settings.rules`. Descartado: un cron aparte, que duplicaría la lógica de horarios y silencios.

## Lo decidido

### Pantalla Cuerpo (`#/cuerpo`)

Tres tarjetas, en este orden.

**1. Peso**
- **Cabecera:** `avgKg` de `weightTrend(días, hoy)` (`@domain/weightTrend.ts`, el mismo que usa Hoy, para que las dos pantallas den el mismo número), con una decimal y coma (`78,4 kg`). Al lado, el cambio frente a la media móvil de hace 28 días (definida abajo): «▲ 0,6 kg en 4 semanas», o «sin cambio» si `|Δ| < 0,1`. Si la media de hace 28 días es `null`, no se muestra cambio. *(Llamada del diseñador.)*
- **Gráfica:** `LineChart` con la media de 7 días de los últimos 90 días (un punto por día, `null` si ese día no hay media). Los pesos diarios no se dibujan en esta entrega; el `LineChart` actual no admite dos series y la media es lo que importa. *(Llamada del diseñador: se descartan los puntos diarios tenues del boceto.)*
- **Grasa:** «Grasa 18 % · orientativo», media de 7 días de `fat_pct`. Si no hay, la línea no aparece.
- **Media móvil de un día D** (para la gráfica y la referencia de hace 28 días):
  - promedio de los `weight_kg > 0` entre D−6 y D;
  - exige al menos **3** días con dato en esa ventana, y si no, es `null`.
- **Estado sin datos:** si `weightTrend` devuelve `null`, se considera que no hay dato de hoy.
- **Sin datos de peso en los últimos 90 días:** la tarjeta dice «Aún no llega tu peso desde Salud.», con dos comprobaciones:
  - que la báscula escribe el peso en Salud;
  - que el atajo «Hábitos · Salud» incluye las variables `peso` y `grasa` (enlace a la sección del atajo en `docs/atajo-salud.md`; en la app, el texto de los pasos).

**2. Medidas**
- **Cabecera:** «Medidas · hace N días» o «Medidas · aún sin medir».
- **Lista:** la última medición, zona por zona. Cada valor en cm con una decimal y, si hay una medición anterior, el cambio («▼ 1,0»). Zonas sin valor: «—».
- **Botón** «Nuevas medidas», que abre una hoja con:
  - **Fecha:** hoy por defecto, editable, nunca futura.
  - **Brazo:** el modo, contraído o relajado. La primera vez se elige y queda guardado en `settings.rules.armMode`; después se muestra como texto fijo («Brazo (contraído)»), cambiable desde Ajustes.
  - **Las 8 zonas:** campos numéricos `inputMode="decimal"` que admiten coma. Todos opcionales, pero al menos uno es obligatorio para guardar. Cada zona con su guía de una línea:

| Zona | Columna | Guía |
|---|---|---|
| Cuello | `neck_cm` | Por debajo de la nuez, cinta horizontal. |
| Hombros | `shoulders_cm` | Contorno por la parte más ancha de los hombros, brazos relajados. |
| Pecho | `chest_cm` | A la altura de los pezones, tras soltar el aire. |
| Brazo | `arm_cm` | Punto más ancho del bíceps; siempre el mismo brazo y el mismo modo. |
| Cintura | `waist_cm` | A la altura del ombligo, sin meter tripa ni apretar. |
| Cadera | `hip_cm` | Por la parte más saliente del glúteo, pies juntos. |
| Muslo | `thigh_cm` | Punto medio entre ingle y rodilla, pierna relajada. |
| Gemelo | `calf_cm` | Punto más ancho, de pie con el peso repartido. |

- **Rangos válidos (cm):**
  - cuello 25–60, hombros 80–160, pecho 60–160, brazo 18–60;
  - cintura 50–160, cadera 60–170, muslo 30–90, gemelo 20–60.
  - Fuera de rango: error en el campo y no se guarda.
- **Valor anterior de una zona:** su último valor no nulo en un día **anterior** a la fecha que se guarda. Se usa para el cambio («▼ 1,0») y para el aviso. Para el brazo, solo cuenta si el `arm_mode` coincide; si no, no se muestra cambio ni se avisa. *(Llamada del diseñador.)*
- **Aviso de posible error:** si un valor difiere más de un **8 %** del valor anterior de la misma zona, aparece «¿Seguro? Cintura pasa de 84,0 a 92,0 cm.» con «Revisar» y «Guardar igualmente». Se avisa en vez de deformar, como pide §7.5.
- **Editar el mismo día:** al elegir una fecha que ya tiene medición, el formulario se rellena con sus valores. **Guardar** hace un upsert por (usuario, día) y **reemplaza la fila entera**: una zona vaciada queda nula, porque el formulario mostraba lo que había. *(Llamada del diseñador.)*
- **Sin conexión:** guardar medidas requiere conexión, como la revisión del WOD; sin red se muestra el error y no se pierde lo escrito. No pasa por la cola sin conexión.

**3. Fotos (solo en este iPhone)**
- **Cabecera:** «Fotos · 3 nov», o «Fotos · aún no hay».
- **Botón** «Nuevas fotos», que abre una hoja con:
  - tres huecos (Frontal, Lateral, Espalda), cada uno con su botón «Hacer foto» que abre la cámara, y miniatura al hacerla;
  - un consejo: «Misma luz, mismo sitio y misma ropa.»;
  - «Guardar», activo con al menos una foto.
- **Una sesión** de fotos = fecha (hoy) + hasta 3 fotos. Si ya hay sesión hoy, se reemplazan solo las vistas nuevas.
- **Antes de guardar:** se reduce cada foto a un lado mayor de **1600 px**, JPEG calidad 0,85, con `canvas`. Así no se llena el almacenamiento.
- **Botón** «Comparar», visible con ≥ 2 sesiones:
  - dos selectores de fecha (por defecto, la más antigua y la más reciente);
  - pestañas Frontal / Lateral / Espalda;
  - las dos fotos lado a lado con su fecha debajo; una vista sin foto en una fecha muestra «Sin foto».
- **Borrar** una sesión de fotos desde la comparación: «Borrar fotos del 3 nov», con confirmación («Se borrarán del iPhone y no se pueden recuperar.»).
- **Pie fijo** de la tarjeta: «Las fotos se guardan solo en este iPhone. Si borras la app, se pierden.»
- **Almacenamiento:**
  - un store propio de `idb-keyval`, `createStore('habitos-fotos', 'fotos')`;
  - una clave por sesión, `foto:<yyyy-MM-dd>`, con valor `{ day, front?: Blob, side?: Blob, back?: Blob }`;
  - la lista de sesiones se obtiene con `keys()`.
- **Al abrir la pestaña** se llama a `navigator.storage.persist?.()` una vez.

### Aviso «Medidas y fotos»

- **Tipo nuevo:** `NotifKind` `'medidas'`, con etiqueta en Ajustes «Medidas y fotos». Se desactiva con el interruptor de siempre.
- **Intervalo:** `settings.rules.measureEveryWeeks ∈ {2, 3, 4}`, por defecto 3, con un selector en Ajustes junto a los avisos.
- **Regla:**
  - el aviso sale el **sábado a las 09:00** de una semana generada si `ultimaMedida` es nula o `sábado − ultimaMedida ≥ intervalo × 7 días`;
  - `ultimaMedida` es el día más reciente de `body_measure`;
  - las fotos no cuentan, porque viven en el iPhone y el servidor no las ve.
  - Texto: «Medidas y fotos» / «Toca medir con la cinta y hacer las fotos de progreso.»
  - Respeta las reglas generales de `planDay`: cirugía, tiempo para ti y horario despierto.
- **Datos:** `generate-week` lee el último `body_measure.day` y `settings.rules.measureEveryWeeks` y los pasa a `planWeek`.
- **Aviso caducado:** al guardar una medición, un trigger de base de datos borra los avisos `medidas` pendientes (`status = 'pending'`) de ese usuario. Así, si mides el jueves, el sábado no te lo vuelve a pedir. Solo se generan como mucho dos semanas por adelantado (la actual y la siguiente), así que como mucho hay un aviso pendiente. *(Llamada del diseñador.)*

### Datos

```sql
create table public.body_measure (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  day date not null,
  neck_cm numeric(4,1), shoulders_cm numeric(4,1), chest_cm numeric(4,1), arm_cm numeric(4,1),
  waist_cm numeric(4,1), hip_cm numeric(4,1), thigh_cm numeric(4,1), calf_cm numeric(4,1),
  arm_mode text check (arm_mode in ('contraido','relajado')),
  created_at timestamptz not null default now(),
  unique (user_id, day),
  check (num_nonnulls(neck_cm, shoulders_cm, chest_cm, arm_cm, waist_cm, hip_cm, thigh_cm, calf_cm) >= 1)
);
-- RLS owner_all como el resto; checks de rango por columna con exactamente los rangos de arriba
-- (la base de datos los hace cumplir; cambiarlos requiere una migración).
-- Trigger after insert or update: delete from scheduled_notification where user_id = new.user_id and kind = 'medidas' and status = 'pending'.
```

- **El peso** sale de `health_daily` (`weight_kg`, `fat_pct`); no hay datos nuevos de peso.
- **Settings:** `rules.armMode` y `rules.measureEveryWeeks`, en el jsonb que ya existe; no hace falta migración.

### Migración

`supabase/migrations/20261215000000_cuerpo.sql`, la siguiente de la serie.

### Modo demostración

La demo enseña:
- 90 días de peso inventado con una subida suave;
- dos mediciones inventadas, que se guardan en memoria (como el resto de la demo);
- las fotos que se hagan en el navegador, que viven en el IndexedDB del navegador.

## Lo que queda al constructor

- La maquetación exacta de las tarjetas y de la hoja de comparación.
- Los iconos.
- Los textos de accesibilidad.
- Cómo se ven las miniaturas.
- La organización interna de archivos dentro de `src/cuerpo/`.
