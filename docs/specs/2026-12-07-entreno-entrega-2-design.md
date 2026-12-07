# Entreno · entrega 2: sesión de fuerza semanal

**Estado:** borrador, pendiente de aprobación. Revisado por un constructor; sus dudas están resueltas en el texto y marcadas como *decisión del diseñador*.

## Intención

La persona hace CrossFit casi a diario y quiere **ganar masa muscular**. Sus grupos prioritarios son **pierna, glúteo y hombro/brazo**. Una vez por semana tiene **una hora de fuerza a las 19:00**, aparte de la clase del box de la mañana. Hoy no tiene a nadie que decida qué hacer en esa hora a partir de lo que ya hizo en la semana.

La entrega 1 ya guarda los WOD confirmados, los kg por serie y el volumen semanal por grupo. Esta entrega usa esos datos para **proponer la sesión de fuerza**, explicar el porqué de cada ejercicio, apuntar lo que se hace y **subir los pesos** con el tiempo.

## Objetivos

- Proponer la sesión de fuerza de la semana con **reglas propias en la app**, sin coste y al instante.
- Mostrarla **provisional** con los WOD de lunes a miércoles. Queda **definitiva** al confirmar el WOD del día de la sesión.
- Priorizar el grupo prioritario más retrasado frente al objetivo de 10–20 series semanales.
- Evitar lo cargado fuerte en las 48 h previas.
- Dar una **versión suave** tras dormir menos de 6 h o una jornada larga.
- Apuntar kg y repeticiones por serie durante la sesión, con **temporizador de descanso**.
- **Progresión de cargas** según lo registrado.
- Cada ejercicio lleva **una frase con el porqué**, pensada para el futuro PDF.

## No objetivos

- El **PDF para compartir** con el compañero. Va en una entrega posterior, pero esta deja guardados los motivos que necesitará.
- Generar la sesión con Claude o con la API.
- Estimar 1RM o usar porcentajes. Tampoco se toman como referencia los kg de los WOD.
- Más de una sesión de fuerza por semana.
- Avisos o notificaciones de la sesión.

## Anti-objetivos

- Que la sesión **cambie a mitad de hacerla**. Al empezarla se congela.
- Que dure más de una hora.
- Que meta metcon, finisher o material que no hay en un box.
- Decisiones sin explicar. Si la app no puede justificar un ejercicio con una regla, no lo propone.
- Perder lo apuntado si se cierra la app a mitad de sesión.

## Restricciones

- Mismo stack: Supabase (Postgres + RLS), React PWA, TDD y repositorio público.
- La lógica va en un módulo puro y probado en `supabase/functions/_shared/domain/` (alias `@domain`), como `volume.ts`.
- **Material de box:** barra olímpica y discos, rack, mancuernas, kettlebells, barra de dominadas, anillas, cajón, bandas, GHD, remo o bici, balón medicinal y trineo. No se cuenta con banco.
- La persona no tiene lesiones ni movimientos que evitar.

## Enfoques considerados

1. **Reglas en la app, calculadas al abrir Entreno, y la sesión se guarda al empezarla (elegido).** El confirmar el WOD del jueves la actualiza sola, es fácil de probar y el PDF podrá reutilizar el módulo.
2. Reglas en el servidor al confirmar cada WOD, con la sesión siempre guardada. Requiere otra función y recalcular cuando cambian el sueño o la semana. No aporta nada que haga falta.
3. Claude revisa la sesión de las reglas. Se descarta para mantenerla gratis y sin depender de nada.

La persona eligió primero **reglas en la app** frente a Claude por el atajo o por la API, y después el enfoque 1.

## Diseño

### Día de la sesión

1. El día con una actividad `fuerza` en la semana planificada (`week_plan` + `activity`).
2. Si no hay plan, el día de la plantilla (`week_template`) que tenga `fuerza`.
3. Si no hay ninguno, el **jueves**.

Si hay más de un día con `fuerza`, se toma el primero que sea hoy o posterior. Si todos han pasado, el último.

### Provisional o definitiva

- **Definitiva** si existe un WOD confirmado con fecha del día de la sesión. También lo es si ese día no tiene `crossfit` ni `cf_equipo` planificado y ya es ese día.
- Si no, **provisional**.
- La tarjeta lo dice con una etiqueta. En la provisional añade: «Se recalcula al confirmar el WOD del jueves».

### Entradas del cálculo

- **Volumen de la semana** (lunes a domingo de la semana de la sesión). Se calcula con `toVolume` y `byDetail`/`byPriority` de la entrega 1 sobre los WOD confirmados, **más** las sesiones de fuerza hechas esa semana, con factor de bloque 1.
- **Últimas 48 h:** el día anterior y el mismo día de la sesión, para incluir el WOD de la mañana.
- **Historial de fuerza:** series registradas con `source = 'fuerza'` de las últimas 12 semanas.
- **Sueño:** `health_daily.sleep_min` del día de la sesión, la noche anterior. Si no hay dato, no aplica.
- **Jornada larga** el día de la sesión: una actividad `cirugia` o `congreso`, o `trabajo` que termina después de las 18:30. Si el `trabajo` no tiene `end_time`, se usa `settings.work_end`. *(Decisión del diseñador.)*
- **Ejercicio principal de la última sesión hecha**, para variar.

### Catálogo

Unos 30 ejercicios en código (`strengthCatalog.ts`). Cada uno tiene:

- `id`, `nombre`, `slots` en los que puede ir, `grupos`, `patron`, `material`;
- `axial`: si carga la columna (sentadillas y pesos muertos);
- `carga`: barra (+2,5 kg), mancuerna (+2,5 kg por mano), kettlebell (+4 kg) o peso corporal (progresa en repeticiones, lastre opcional).

Ejemplos por hueco:

| Hueco | Ejercicios |
|---|---|
| Principal pierna | back squat, front squat, box squat, sentadilla búlgara con barra |
| Principal glúteo | hip thrust con barra, peso muerto rumano, peso muerto convencional, peso muerto sumo |
| Hombro | press estricto, press con mancuernas de pie, Z-press con kettlebells, elevaciones laterales |
| Bíceps | curl con barra, curl con mancuernas, curl martillo, dominadas supinas |
| Tríceps | fondos en anillas, extensión por encima con mancuerna, extensión con banda, flexiones diamante |
| Unilateral / aislamiento | sentadilla búlgara con mancuernas, zancadas, step-up al cajón, peso muerto a una pierna, hip extension en GHD, puente de glúteo a una pierna, empuje de trineo, gemelo de pie con mancuerna |

El catálogo exacto queda al constructor, con estos mínimos: al menos 3 opciones por hueco, y al menos 2 no axiales en los dos huecos principales.

### Estructura de la sesión (60 min)

| # | Hueco | Series × reps | Descanso |
|---|---|---|---|
| 0 | Calentamiento: movilidad y series de aproximación del primer ejercicio | unos 8 min | — |
| 1 | Principal del grupo más retrasado (pierna o glúteo) | 4 × 6–8 | 150 s |
| 2 | Segundo principal (el otro de pierna y glúteo) | 3 × 8–12 | 120 s |
| 3 | Hombro | 3 × 8–12 | 90 s |
| 4 | Brazos: bíceps + tríceps en superserie | 3 × 10–15 | 60 s tras el par |
| 5 | Unilateral o aislamiento del grupo de pierna o glúteo con menos series | 3 × 10–15 | 75 s |

### Reglas, en orden

1. **Grupo más retrasado.** Se comparan las series semanales de pierna y de glúteo. El menor va al hueco 1. Si empatan, el que no fue principal en la última sesión.
2. **Ajuste de series.** Se mide con el volumen de la semana **antes** de la sesión. *(Decisión del diseñador.)*
   - +1 serie a **un solo** ejercicio: el principal del grupo prioritario más lejos por debajo de 10. Es el hueco 1 o 2 para pierna o glúteo, y el hueco 3 para hombro/brazo. Máximo 5.
   - −1 serie si un grupo ya pasa de 20, solo en su ejercicio accesorio: el hueco 5 para pierna o glúteo, y el hueco 4 para hombro/brazo. Mínimo 2. Los principales no se recortan.
3. **48 h.** Un patrón está «cargado fuerte» si en las últimas 48 h suma 3 o más series efectivas de `sentadilla` o `bisagra` en bloques `fuerza`. En ese caso:
   - los huecos 1, 2 y 5 eligen ejercicios **no axiales** (hip thrust, búlgara, step-up, GHD…);
   - si el hombro tuvo 3 o más series efectivas en 48 h, el hueco 3 usa elevaciones laterales.
4. **Variedad.** El hueco 1 no repite el ejercicio principal de la última sesión hecha si hay otra opción válida.
5. **Versión suave** (sueño < 6 h o jornada larga): −1 serie a cada ejercicio, con mínimo 2, y **no se suben pesos** esa sesión. Se indica en la cabecera con el motivo.
6. **Tiempo.** Se estima la duración: calentamiento + Σ series × (40 s de trabajo + descanso). Si supera 60 min, se quitan series del hueco 5, después del 4, con mínimo 2.

### Progresión (doble progresión)

Se usa la última vez que se hizo ese ejercicio en una sesión de fuerza. El **peso de referencia** es el más repetido entre sus series; si empatan, el mayor. Solo cuentan las series hechas con ese peso. *(Decisión del diseñador.)*

- **Todas las series** en el máximo del rango con el mismo peso → peso + escalón. Ejemplo: 4 × 8 con 80 kg → 82,5 kg.
- **Más de la mitad** de las series por debajo del mínimo del rango → peso − escalón.
- En otro caso, mismo peso; el objetivo es sumar repeticiones.
- **Sin historial:** sin peso sugerido. Muestra «Elige un peso que te deje 2 repeticiones en reserva».
- **Peso corporal:** se sugieren repeticiones. Si se completó el máximo en todas las series, se propone añadir lastre.

### Por qué de cada ejercicio

Cada ejercicio lleva una frase generada por las reglas que lo eligieron. Ejemplos:

- «Glúteo lleva 6 series esta semana (objetivo 10–20): va como principal.»
- «Ayer hubo sentadilla pesada en el WOD: hip thrust para no cargar la espalda.»
- «Subes a 82,5 kg: completaste 4 × 8 con 80 kg el jueves pasado.»

La cabecera resume el estado: semana, 48 h y, si aplica, «Versión suave: dormiste 5 h 40».

### Pantalla

En **Entreno**, primera tarjeta: **«Sesión de fuerza · jue 10 dic»** con la etiqueta **Provisional**, **Definitiva** o **Hecha**. Contiene:

- el resumen de la cabecera y la duración estimada;
- el calentamiento;
- los ejercicios con series × reps, peso sugerido, descanso y su porqué;
- el botón **«Empezar sesión»**.

**Empezar sesión:**

- Se guarda una **foto fija** de la sesión. Su día es el de hoy.
- Si hoy no es el día de la sesión, o la sesión es aún provisional, primero se **recalcula para hoy**: 48 h, sueño y jornada de hoy. Lo que se congela es esa versión. *(Decisión del diseñador.)*
- La tarjeta de la semana muestra la sesión guardada de esa semana, sea cual sea su día. Solo hay una por semana: si ya hay una hecha, no se puede empezar otra.
- Cada serie tiene kg, prerrellenado con el sugerido, y reps, con el objetivo como pista. Un botón ✓ la marca como hecha y arranca el **temporizador de descanso**, que vibra al acabar si el móvil lo permite.
- **«Cambiar»** en un ejercicio rota a la siguiente opción válida de su hueco, por si el material está ocupado. El porqué indica que fue un cambio manual. La foto se actualiza con el ejercicio nuevo, y el que se guarda al terminar es el que se hizo.
- El progreso se guarda en el dispositivo a cada cambio. Cerrar y reabrir la app vuelve a la sesión en curso.
- **«Terminar sesión»** guarda de una vez las series marcadas. Las no marcadas no se guardan.
- **«Descartar sesión»** pide confirmación y borra la foto.

**Después:** la tarjeta queda como **Hecha** con el resumen de lo hecho. Sus series cuentan en las barras semanales y en el mapa corporal.

- **«Editar»** reabre el registro con las series guardadas. Al terminar, las reemplaza. Es como editar un WOD confirmado. *(Decisión del diseñador.)*

Fuera de la semana de la sesión no hay nada especial: cada semana se calcula de nuevo.

### Datos

- Tabla nueva `strength_session`:
  - `id`, `user_id`, `day date`, `status` (`en_curso` o `hecha`);
  - `plan jsonb`: la foto con ejercicios, huecos, series objetivo, rangos, pesos sugeridos y motivos;
  - `started_at`, `finished_at`;
  - `unique (user_id, day)`; RLS de dueño, como el resto.
- `set_log`:
  - se añade `strength_session_id uuid null references strength_session on delete cascade`;
  - las series de fuerza usan `source = 'fuerza'`, con `exercise` = el `id` del catálogo, y `set_idx`, `kg` y `reps`.
- RPC `finish_strength_session(p_session uuid, p_plan jsonb, p_sets jsonb)`, en una transacción y con `security invoker`. Guarda el `plan` final, con los cambios manuales. Borra las series previas de esa sesión, inserta las nuevas y marca `hecha` con `finished_at`. Sirve también para reguardar al editar.
- El volumen de una sesión hecha se calcula desde su `plan` (grupos y patrón de cada ejercicio) y el número de series registradas por ejercicio.

### Errores

- Fallo al guardar al terminar: la sesión sigue en el dispositivo, con el mensaje «No se pudo guardar. Vuelve a intentarlo.» y el botón otra vez.
- Sin ningún WOD en la semana: se calcula igual, con volumen 0, y la cabecera lo dice.

## Lo que queda al constructor

- El catálogo exacto, dentro de los mínimos de arriba, y la redacción de los motivos.
- La estructura de componentes y los estilos, siguiendo los existentes (`card`, `t`, `btn`, `wr-*`).
- Cómo se ve el temporizador.
- Pruebas:
  - cada regla en el módulo puro: día de la sesión, provisional o definitiva, grupo retrasado, 48 h, variedad, versión suave, tiempo y progresión;
  - la RPC con pgTAP;
  - la pantalla: provisional, empezar, marcar serie, cambiar, terminar y reanudar.
