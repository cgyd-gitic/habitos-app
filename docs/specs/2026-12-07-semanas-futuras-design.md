# Semanas futuras: días especiales por adelantado — diseño

## Por qué

Hay vacaciones, festivos, congresos y cirugías que se saben con semanas de antelación. Hoy la pantalla Semana solo enseña una semana (la actual, o la siguiente en fin de semana), así que no hay dónde apuntarlos. Los avisos se siguen generando solo el sábado, para la semana siguiente.

## Objetivos

- Moverse entre semanas en la pantalla Semana, desde la actual hasta 52 semanas vista.
- En las semanas lejanas, apuntar solo **días especiales**: festivo, vacaciones, cirugía y congreso, y guardarlos sin generar avisos.
- El sábado, la semana siguiente se monta con la **plantilla de ese momento** más los días especiales ya guardados; se ajusta y se genera como ahora.

## No objetivos

- Planificar actividades (entrenos, trabajo, clases) ni «tiempo para ti» en semanas lejanas.
- Ver o editar semanas pasadas.
- Cambiar cuándo o cómo se generan los avisos.

## Anti-objetivos

- Que guardar unas vacaciones congele la semana con la plantilla vieja (por eso se eligió la opción A).
- Que una semana con solo días especiales se lea como «semana vacía» en Hoy, Entreno, el repaso, la generación de avisos o el WOD.

## Enfoques

- **A (elegido por el usuario):** en las semanas lejanas solo se guardan los días especiales; las actividades salen siempre de la plantilla actual hasta que la semana se genera.
- **B (descartado):** guardar la semana entera por adelantado; los cambios posteriores de plantilla no le llegarían.

Cómo se guarda A (decisión técnica):

- **Elegido:** la marca `specials_only` en `week_plan`. Las cirugías y congresos ya se guardan como actividades ligadas a la semana en la que empiezan.
- **Descartado:** una tabla aparte para bloques futuros. Duplicaría la lógica de bloques que ya leen todas las pantallas.

## Qué se decidió

**Qué semanas se pueden generar**
- **Semana generable:** cualquier semana con `weekStart ≤ defaultWeekStart(hoy)`. Es decir, la actual siempre, y la siguiente solo en sábado o domingo.
- **Semana lejana:** cualquier otra.

**Pantalla Semana**
- Flechas ‹ › junto a «Planifica …». ‹ desactivada en la semana actual; › desactivada a 52 semanas.
- **Semana generable:** igual que hoy (bandeja completa, repaso, patrones, «Generar semana →»).
- **Semana lejana:**
  - las actividades de la plantilla se ven atenuadas y no se pueden tocar;
  - la bandeja solo ofrece Festivo, Vacaciones, Cirugía y Congreso;
  - no hay «tiempo para ti», repaso ni patrones;
  - el botón es «Guardar días especiales». Al terminar: «Días especiales guardados».
- **Cambios sin guardar:** si cambias de semana con cambios pendientes, se pide confirmación («Tienes cambios sin guardar en esta semana. ¿Salir sin guardar?»).

**Datos**
- `week_plan.specials_only boolean not null default false`.
- Nueva RPC `save_special_days(p_week_start, p_blocks, p_contexts)`, en una transacción:
  - crea el `week_plan` con `specials_only = true` si no existe; si existe, no toca su marca;
  - reemplaza solo sus cirugías y congresos;
  - reemplaza los `day_context` de esa semana.
- `save_week` pone `specials_only = false`. Generar convierte la semana en normal.

**Lectores**
- Un plan `specials_only` se trata como «sin plan guardado» para las actividades.
- En el cliente, `loadWeek` devuelve `plan: null` y `specialsOnly: true`. Hoy, Entreno, el repaso y la Semana usan la plantilla sin más cambios.
- En `generate-week`, `ownFor` devuelve `null` para un plan `specials_only`.
- En `ingest-wod`, se ignoran los planes `specials_only` al buscar el último CrossFit.

**Despliegue:** la migración la aplico yo con permiso. Las funciones `generate-week` e `ingest-wod` las despliega el usuario.

## Qué queda al constructor

- El estilo exacto de las flechas y del atenuado.
- Mostrar el rango de la semana en las flechas o no.
- Los textos de accesibilidad.
