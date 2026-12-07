# Semanas futuras — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Moverse entre semanas en la pantalla Semana y guardar días especiales en semanas lejanas sin congelar su plantilla.

**Architecture:** Una marca `week_plan.specials_only` y una RPC `save_special_days`. Todos los lectores tratan un plan `specials_only` como «sin actividades guardadas», con un único helper de dominio. La pantalla Semana gana navegación y un modo «semana lejana».

**Tech Stack:** React + TS (Vite, vitest + Testing Library), Supabase Postgres (plpgsql, pgTAP), Edge Functions Deno.

**Spec:** `docs/specs/2026-12-07-semanas-futuras-design.md`

## Global Constraints

- **Rangos de semanas:**
  - Semana generable ⇔ `weekStart ≤ defaultWeekStart(hoy)`.
  - Navegación desde el lunes de la semana actual hasta +52 semanas.
- **Bandeja en semana lejana:** Festivo, Vacaciones, Cirugía, Congreso.
- **Textos exactos:**
  - «Guardar días especiales»
  - «Días especiales guardados»
  - «Tienes cambios sin guardar en esta semana. ¿Salir sin guardar?»
- **Repo público:** sin datos personales ni secretos.
- **Comandos:**
  - entorno: `export PATH="$HOME/.local/node/bin:$PATH"`;
  - tests: `npx vitest run <ruta>`;
  - suite completa: `npx vitest run`;
  - además `npm run lint` y `npm run build`.

## Review Focus

1. **Semana generada que se vuelve lejana:** una semana ya generada (`specials_only = false`) en la que luego se guardan días especiales debe conservar sus actividades. La RPC no toca la marca si el plan existe (lo cubre el test pgTAP de la Task 1).
2. **Bloque desde una semana anterior:** una cirugía que empieza en una semana anterior y se ve en una lejana no debe guardarse como propia de esa semana. Se usa `ownBlocksOf` (test de la Task 3).
3. **Semana pasada sin generar:** una semana con solo días especiales que llega sin generarse debe verse en Hoy y Entreno con la plantilla (test de `loadWeek` en la Task 2).
4. **WOD en semana de solo días especiales:** `ingest-wod` no debe tomarla por «semana sin CrossFit». Es un filtro en la consulta Deno, sin test automático: revisar a mano.
5. **Cambio de semana:** al pasar de una semana con cambios sin guardar, la pantalla pide confirmación. Si se cancela, sigue en la misma semana (test de la Task 3).

---

### Task 1: Base de datos — marca y RPC

**Files:**
- Create: `supabase/migrations/20261214000000_semanas_futuras.sql`
- Create: `supabase/tests/semanas_futuras.test.sql`

**Interfaces:**
- Produces:
  - `week_plan.specials_only boolean not null default false`;
  - `public.save_special_days(p_week_start date, p_blocks jsonb, p_contexts jsonb) returns public.week_plan`, con `p_blocks` en el mismo formato de fila que `p_activities` de `save_week`;
  - `save_week` recreada idéntica salvo que el upsert pone `specials_only = false`.

- [ ] **Step 1:** Escribir el test pgTAP con el estilo de `save_week.test.sql`. Comprueba:
  - un plan nuevo queda con `specials_only = true`;
  - guarda los bloques y el festivo;
  - un segundo guardado reemplaza bloques y contextos;
  - los kinds que no son `cirugia` o `congreso` se rechazan (`throws_ok`);
  - sobre una semana guardada antes con `save_week`, conserva sus actividades no bloque y su marca `false`;
  - `save_week` sobre un plan `specials_only` lo pone a `false`.
- [ ] **Step 2:** Escribir la migración. `save_special_days` es security invoker; se revoca a `public`/`anon` y se concede a `authenticated`. Hace:
  - `insert … (week_start, version, specials_only) values (p_week_start, 1, true) on conflict (user_id, week_start) do update set version = version + 1`;
  - `delete from activity where week_plan_id = v.id and kind in ('cirugia','congreso')`;
  - inserta `p_blocks`;
  - reemplaza los `day_context` de la semana.
- [ ] **Step 3:** Con OK del usuario, `db push --remote --yes`. Ejecutar el test con `db query --remote --yes -f` (tabla temporal + `string_agg`). Expected: todas las comprobaciones `ok`.
- [ ] **Step 4:** Commit `feat(semana): marca specials_only y RPC save_special_days`.

### Task 2: Lectores — helper de dominio, repo y funciones

**Files:**
- Modify: `supabase/functions/_shared/domain/week.ts` (+ `week.test.ts`)
- Modify: `src/data/weekRepo.ts` (+ `weekRepo.test.ts`)
- Modify: `src/demo/demoDeps.ts`
- Modify: `src/data/liveDeps.ts`
- Modify: `supabase/functions/generate-week/index.ts`
- Modify: `supabase/functions/ingest-wod/index.ts`

**Interfaces:**
- Produces:
  - **Helper de dominio:** `savedActs<T>(plan: { specials_only?: boolean | null } | null | undefined, acts: T[]): T[] | null`. Devuelve `null` si no hay plan o es `specials_only`.
  - **Tipos:** `WeekPlanRow` gana `specials_only?: boolean`; `LoadedWeek` gana `specialsOnly: boolean`.
  - **`loadWeek`:** devuelve `plan: null` y `activities: []` cuando el plan es `specials_only`. Los bloques y contextos llegan igual.
  - **`saveSpecialDays(weekStart: string, blocks: Activity[], contexts: Record<string, ContextKind>, db?): Promise<WeekPlanRow>`:** llama a la RPC con las filas de `toRow` y los contextos de esa semana.
  - **`SemanaDeps`:** gana `saveSpecialDays(weekStart, blocks, contexts): Promise<WeekPlanRow>`, conectado en `liveDeps`. En `demoDeps`, la semana se guarda marcada y `loadWeek` la trata igual.

- [ ] **Step 1:** Tests que deben fallar:
  - `week.test.ts`: `savedActs` devuelve `null` con plan `specials_only`, `null` sin plan, y las actividades con plan normal.
  - `weekRepo.test.ts`, «loadWeek trata un plan specials_only como sin plan, pero conserva bloques y contextos»: la semilla tiene un plan `specials_only: true` con una cirugía y un festivo; espera `plan === null`, `specialsOnly === true`, una cirugía en `blocks` y el festivo en `contexts`.
  - `weekRepo.test.ts`, «saveSpecialDays llama a save_special_days con bloques y contextos de la semana»: un contexto fuera de la semana se descarta.
- [ ] **Step 2:** Ejecutar `npx vitest run supabase/functions/_shared/domain/week.test.ts src/data/weekRepo.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implementar:
  - `savedActs`, `loadWeek`, `saveSpecialDays`, los deps y la demo;
  - `generate-week`: `ownFor` usa `savedActs(plan, …)`;
  - `ingest-wod`: añadir `.eq('specials_only', false)` a la consulta de `week_plan`.
- [ ] **Step 4:** Ejecutar los tests de Step 2 y `npx vitest run`. Expected: PASS.
- [ ] **Step 5:** Commit `feat(semana): un plan de solo días especiales usa la plantilla al leerse`.

### Task 3: Pantalla Semana — navegación y modo lejano

**Files:**
- Modify: `src/semana/SemanaScreen.tsx`, `src/semana/Tray.tsx`, `src/semana/DayRow.tsx`, `src/semana/semana.css`
- Test: `src/semana/SemanaScreen.test.tsx`

**Interfaces:**
- Consumes: `SemanaDeps.saveSpecialDays`, `LoadedWeek.specialsOnly` (Task 2), `ownBlocksOf`.
- Produces:
  - `SemanaScreen` acepta `today?: string` (por defecto la fecha de Madrid);
  - `weekStart` pasa a ser el valor inicial de un estado interno;
  - `Tray` acepta `only?: TrayItem['kind'][]`;
  - `DayRow` acepta `readOnly?: boolean`: atenúa las actividades (clase `muted`) y no abre su ficha.

- [ ] **Step 1:** Tests que deben fallar, con `today="2026-12-09"` (miércoles) y la semana inicial `2026-12-07`:
  - «la flecha › lleva a la semana siguiente, que es lejana en miércoles»: aparece «Guardar días especiales» y no «Generar semana →». La bandeja muestra solo Festivo, Vacaciones, Cirugía y Congreso. Las actividades de la plantilla no abren ficha.
  - «‹ está desactivada en la semana actual».
  - «en sábado la semana siguiente es generable» (`today="2026-12-12"`, `weekStart="2026-12-14"`): muestra «Generar semana →».
  - «guardar días especiales llama a saveSpecialDays solo con bloques propios y contextos»: pone Vacaciones el martes de la semana lejana. Espera `saveSpecialDays('2026-12-14', [], { '2026-12-15': 'vacaciones' })`, que `saveWeek` y `generateWeek` no se llamen, y el texto «Días especiales guardados».
  - «cambiar de semana con cambios sin guardar pide confirmación; cancelar se queda»: con `vi.spyOn(window, 'confirm').mockReturnValue(false)`, se llama con el texto exacto y el rango sigue igual.
  - «una semana lejana con cirugía de la semana anterior no la guarda como propia».
- [ ] **Step 2:** Ejecutar `npx vitest run src/semana/SemanaScreen.test.tsx`. Expected: FAIL en los nuevos y PASS en los existentes.
- [ ] **Step 3:** Implementar:
  - **Estado de semana:** `weekStart` como estado; `generable = weekStart <= defaultWeekStart(parseISO(today))`.
  - **Flechas:** botones ‹ › con `aria-label` «Semana anterior» y «Semana siguiente», junto al eyebrow.
  - **Cambios sin guardar:** flag `dirty`, que se activa con cualquier `set*` de edición y se limpia al cargar o guardar.
  - **Semana lejana:**
    - las actividades de la plantilla salen de `buildWeek`;
    - el repaso, los patrones y «tiempo para ti» se ocultan, y `loadReview` y `loadPatterns` solo se piden si es generable;
    - el botón llama a `saveSpecialDays(weekStart, ownBlocksOf(blocks, weekStart), contexts)`.
- [ ] **Step 4:** Ejecutar `npx vitest run`, `npm run lint` y `npm run build`. Expected: todo en verde.
- [ ] **Step 5:** Revisar en el navegador con la demo, a 375 px de ancho: navegar, colocar vacaciones en la semana lejana y guardar.
- [ ] **Step 6:** Commit `feat(semana): navegar entre semanas y guardar días especiales en semanas lejanas`. Actualizar el README (sección Semana) en el mismo commit.

### Cierre

- Revisión final de la rama completa.
- Con OK del usuario: fusionar en `main` y hacer push.
- El usuario despliega `generate-week` e `ingest-wod`.
