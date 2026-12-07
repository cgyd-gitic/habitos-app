# Entreno · entrega 1 — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pasar una captura del WOD a datos revisables en la app (sin API), apuntar kg reales y mostrar el volumen semanal por grupo y un mapa corporal.

**Architecture:** El atajo «Hábitos · WOD» extrae el texto de la captura, lo pasa a la acción «Preguntar a Claude» de la app de Claude del iPhone y envía la respuesta a la función `ingest-wod`. La función la valida (dominio puro compartido) y la guarda como WOD pendiente. La pestaña Entreno carga los WOD, permite revisarlos y confirmarlos (RPC transaccional `confirm_wod`) y calcula el volumen con funciones puras.

**Tech Stack:** React + TS (Vite PWA, vitest + Testing Library), Supabase Postgres (RLS, pgTAP), Edge Functions Deno, zod 4, generador de Atajos `tools/build-shortcut.mjs`.

**Spec:** `docs/specs/2026-12-07-entreno-entrega-1-design.md`

## Global Constraints

- Textos de la interfaz en español. Números con coma decimal (`toLocaleString('es-ES')`).
- Ningún secreto en el repositorio (es público). El atajo pide el token al añadirse (`WFWorkflowImportQuestions`).
- Zona horaria de «hoy»: `Europe/Madrid`. Semana de lunes a domingo.
- Grupos de detalle exactos: `cuadriceps, gluteo, isquios, gemelo, pecho, espalda, hombro, biceps, triceps, core`.
- Tipos de bloque: `fuerza, metcon, gimnasticos, accesorio, otro`. Patrones: `sentadilla, bisagra, empuje, tiron, olimpico, core, cardio, otro`.
- Factores: bloque fuerza 1, accesorio 1, metcon 0,5, otro 0, gimnasticos 0; patrón olímpico 0,5, resto 1.
- Prioritarios: pierna = cuadriceps+isquios+gemelo; gluteo = gluteo; hombro_brazo = hombro+biceps+triceps (una vez por ejercicio). Franja objetivo 10–20.
- TDD en todo el código. Comandos con `export PATH="$HOME/.local/node/bin:$PATH"`. CLI de Supabase: `~/.local/supabase-cli/node_modules/.bin/supabase` (`--remote --yes` para migraciones, `--use-api` para desplegar funciones).
- Commits con autor del repo (ya configurado) y la línea `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Push a `origin main` despliega Pages.
- Reglas de dataviz del proyecto en gráficos y mapa (rampa secuencial de un tono, validada con `scripts/validate_palette.js` del skill dataviz; texto con tintas de texto; tooltip; tabla accesible).

## Review Focus

1. Claude devuelve el JSON envuelto en ```` ```json ```` o con frases antes/después → debe parsear igual.
2. La fecha devuelta está en el futuro o es de hace más de 7 días → se usa la fecha por defecto, no la de Claude.
3. `series` absurdas (`0`, `"5x5"`, `250`) → null si no es número; si es número, entero entre 1 y 30.
4. Todos los ejercicios quedan descartados tras validar → 422, no un WOD vacío.
5. Reconfirmar un WOD tras Editar no duplica ejercicios ni series (el volumen no se infla).

---

### Task 1: Parser de la respuesta de Claude

**Files:**
- Create: `supabase/functions/_shared/domain/wodParse.ts`
- Test: `supabase/functions/_shared/domain/wodParse.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export const BLOCK_TYPES, PATTERNS, GROUPS // as const, valores de Global Constraints
  export type BlockType, Pattern, Group
  export interface WodExercise { name: string; pattern: Pattern; groups: Group[]; sets: number | null; reps: string | null; load: string | null }
  export interface WodBlock { type: BlockType; format: string; exercises: WodExercise[] }
  export interface ParsedWod { date: string | null; blocks: WodBlock[] }
  export function extractJson(text: string): unknown | null
  export function parseWodText(text: string): ParsedWod | null
  ```

- [ ] **Step 1: Tests que fallan**
  - `extractJson('```json\n{"a":1}\n```')` → `{a:1}`; `extractJson('Aquí está: {"a":{"b":2}} ¡suerte!')` → `{a:{b:2}}`; `extractJson('nada')` → `null`; `extractJson('{roto')` → `null`.
  - `parseWodText` con el JSON real de la prueba (bloques warmup `otro`, `fuerza` Power Snatch series 7, metcon) → 6 bloques; Power Snatch `{pattern:'olimpico', sets:7, load:'70%, 75%, 80%, 85%'}`.
  - Normalización: `tipo:'cardio'` → `'otro'`; `patron:'press'` → `'otro'`; `grupos:['gluteo','glúteos','gluteo','trapecio']` → `['gluteo']`; `series:'5'` → 5, `series:0` → null, `series:250` → 30, `series:'5x5'` → null, `series:2.6` → 3; `reps:5` → `'5'`; `carga:''` → null; ejercicio sin `nombre` → descartado; bloque sin ejercicios → descartado.
  - `fecha:'2026-12-08'` se conserva; `fecha:'8/12'` → null.
  - Sin ejercicios válidos en total → `null`.
- [ ] **Step 2:** `npx vitest run supabase/functions/_shared/domain/wodParse.test.ts` → FAIL (módulo no existe).
- [ ] **Step 3: Implementar.** `extractJson`: quitar vallas de código; desde la primera `{`, recorrer contando llaves (ignorando las que están dentro de cadenas) hasta su cierre; `JSON.parse` en try. `parseWodText` con zod 4 laxo (`z.unknown()` por campo) y normalización a mano según los tests.
- [ ] **Step 4:** mismo comando → PASS.
- [ ] **Step 5: Commit** `feat(entreno): parser de la respuesta de Claude para WODs`.

### Task 2: Fecha por defecto del WOD

**Files:**
- Create: `supabase/functions/_shared/domain/wodDate.ts`
- Test: `supabase/functions/_shared/domain/wodDate.test.ts`

**Interfaces:**
- Produces: `export function defaultWodDay(date: string | null, today: string, crossfitDays: string[]): string`

- [ ] **Step 1: Tests que fallan** (hoy = `'2026-12-10'`):
  - `defaultWodDay('2026-12-09', hoy, [])` → `'2026-12-09'`.
  - Futura `'2026-12-11'` o antigua `'2026-12-02'` con `crossfitDays=['2026-12-08','2026-12-09','2026-12-12']` → `'2026-12-09'` (más reciente ≤ hoy).
  - `null` con `crossfitDays=['2026-12-01']` (fuera de 7 días) → `'2026-12-10'`.
  - `null` con `[]` → hoy.
- [ ] **Step 2:** vitest → FAIL.
- [ ] **Step 3:** Ventana válida: `[today−6, today]` (comparación de cadenas ISO).
- [ ] **Step 4:** vitest → PASS.
- [ ] **Step 5: Commit** `feat(entreno): fecha por defecto del WOD`.

### Task 3: Volumen

**Files:**
- Create: `supabase/functions/_shared/domain/volume.ts`
- Test: `supabase/functions/_shared/domain/volume.test.ts`

**Interfaces:**
- Consumes: `BlockType, Pattern, Group, GROUPS` de Task 1.
- Produces:
  ```ts
  export interface VolumeExercise { day: string; blockType: BlockType; pattern: Pattern; groups: Group[]; sets: number | null }
  export type Priority = 'pierna' | 'gluteo' | 'hombro_brazo'
  export const PRIORITY_GROUPS: Record<Priority, Group[]>
  export const TARGET = { min: 10, max: 20 }
  export function effectiveSets(e: VolumeExercise): number
  export function byDetail(ex: VolumeExercise[]): Record<Group, number>   // todas las claves, 0 por defecto
  export function byPriority(ex: VolumeExercise[]): Record<Priority, number>
  export function between(ex: VolumeExercise[], from: string, to: string): VolumeExercise[]
  ```

- [ ] **Step 1: Tests que fallan** con este conjunto:
  - A: fuerza, sentadilla, `[cuadriceps,gluteo]`, sets 5.
  - B: fuerza, olimpico, `[gluteo,isquios,espalda,hombro,cuadriceps]`, sets 7.
  - C: metcon, sentadilla, `[cuadriceps,gluteo,hombro]`, sets 4.
  - D: otro, bisagra, `[isquios]`, sets 3.
  - E: accesorio, empuje, `[triceps]`, sets null.
  - Resultados esperados:
    - `effectiveSets`: A 5, B 3,5, C 2, D 0, E 1.
    - `byPriority`: `{pierna: 10.5, gluteo: 10.5, hombro_brazo: 6.5}`. B y C cuentan una sola vez en pierna y en hombro_brazo.
    - `byDetail`: `cuadriceps 10.5, gluteo 10.5, isquios 3.5, espalda 3.5, hombro 5.5, triceps 1, pecho 0`.
    - `between` filtra por `day` incluido en los dos extremos.
- [ ] **Step 2:** vitest → FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4:** vitest → PASS.
- [ ] **Step 5: Commit** `feat(entreno): cálculo de series efectivas por grupo`.

### Task 4: Tablas y RPC `confirm_wod`

**Files:**
- Create: `supabase/migrations/20261212000000_wod.sql`
- Test: `supabase/tests/wod.test.sql`

**Interfaces:**
- Produces:
  - Tablas `wod`, `wod_exercise`, `set_log` y `wod_ingest_log`, tal como las describe la spec. Llevan las columnas `user_id default auth.uid()`, RLS de dueño (`using/with check user_id = auth.uid()`), `check` de los valores de las listas (`block_type`, `pattern`, `status`, `source`) e índices `(user_id, day)`. En `wod_ingest_log` el usuario solo puede leer.
  - `confirm_wod(p_wod uuid, p_day date, p_exercises jsonb, p_sets jsonb) returns void`, con `security invoker`.
    - `p_exercises`: `[{block_idx, block_type, block_format, ord, name, pattern, groups:[], sets, reps, load_text}]`.
    - `p_sets`: `[{ex, set_idx, kg, reps}]`, donde `ex` es el índice (empezando en 0) del ejercicio dentro de `p_exercises`.
    - Si el WOD no es visible (RLS), lanza `raise exception 'wod no encontrado'`.
    - Borra los `wod_exercise` del WOD (con `set_log` en cascada).
    - Inserta los ejercicios en orden, guardando sus ids en un array.
    - Inserta en `set_log` las filas con `kg` o `reps` no nulos, con `day=p_day`, `source='wod'` y `exercise` igual al nombre del ejercicio.
    - Actualiza el WOD con `day=p_day, status='confirmado', confirmed_at=now()`.
  - Permisos: `revoke` a `public` y `anon`, y `grant execute` a `authenticated`, como en `save_week`. Los grants de las tablas los cubren los privilegios por defecto (`20261209000000_grants.sql`).

- [ ] **Step 1: Test pgTAP que falla**, con el mismo patrón que `save_week.test.sql`: `begin`, crear usuario, rol authenticated, `plan(6)`.
  - Insertar un WOD pendiente con 1 ejercicio.
  - Llamar a `confirm_wod` con 2 ejercicios y 3 filas, una de ellas sin kg ni reps.
  - Comprobar:
    - `status='confirmado'`;
    - 2 filas en `wod_exercise`;
    - 2 filas en `set_log`;
    - tras una segunda llamada con 1 ejercicio y 1 fila, 1 y 1 (no duplica);
    - `throws_ok` con un uuid inexistente;
    - otro usuario no ve el WOD (`is(count, 0)`).
- [ ] **Step 2:** `supabase db query --remote --yes -f supabase/tests/wod.test.sql` → falla, porque la función no existe.
- [ ] **Step 3:** Escribir la migración y aplicarla con `supabase db push --remote --yes`. Esperado: «Applying migration 20261212000000_wod.sql».
- [ ] **Step 4:** Repetir el Step 2 → `ok 1..6`, sin `not ok`. El test termina en `rollback`: no deja datos.
- [ ] **Step 5: Commit** `feat(entreno): tablas de WOD y confirm_wod`.

### Task 5: Función `ingest-wod`

**Files:**
- Create: `supabase/functions/ingest-wod/index.ts`
- Modify: `supabase/config.toml` (añadir `[functions.ingest-wod]` con `import_map = "./functions/deno.json"` y `verify_jwt = false`)

**Interfaces:**
- Consumes: `parseWodText` (Task 1), `defaultWodDay` (Task 2), `safeEqual` de `domain/health.ts`, `admin` y `json` de `_shared/admin.ts`.
- Produces: `POST /functions/v1/ingest-wod`.
  - Cabecera: `Authorization: Bearer <HEALTH_INGEST_TOKEN>`.
  - Cuerpo: texto plano (la respuesta de Claude).
  - Respuestas:
    - 200 `{ mensaje: 'WOD recibido: N ejercicios. Revísalo en Entreno.', id, day }`;
    - 401 si el token no coincide;
    - 422 `{ error: 'No se pudo leer el WOD. Vuelve a intentarlo.' }`.

- [ ] **Step 1:** Toda la lógica vive en las Tasks 1 y 2, que ya están probadas. Este es el adaptador de E/S, el mismo patrón que `ingest-health`.
  - Calcula `today` en Madrid.
  - Calcula `crossfitDays` de los últimos 7 días:
    - días con `kind in ('crossfit','cf_equipo')` en `activity` (planes guardados);
    - y, para los días de esa ventana que no tengan plan, el día de la semana correspondiente de `week_template`.
  - Inserta `wod` (`user_id: OWNER_USER_ID`, `status: 'pendiente'`, `raw: parsed`) y sus `wod_exercise`, con `block_idx`/`ord` en el orden recibido.
  - Si `parseWodText` devuelve null: inserta en `wod_ingest_log` el `raw` (máx. 200 000 caracteres) y el error, y responde 422.
  - En los dos casos, borra los registros de log con más de 7 días.
- [ ] **Step 2:** Desplegar: `supabase functions deploy ingest-wod --use-api --yes` → «Deployed Functions».
- [ ] **Step 3: Prueba de humo.** `curl -s -o /dev/null -w "%{http_code}" -X POST https://sntoklxdqqltmvnyjucs.supabase.co/functions/v1/ingest-wod -d 'x'` → `401`.
- [ ] **Step 4: Commit** `feat(entreno): función ingest-wod`.

### Task 6: Repositorio de Entreno

**Files:**
- Create: `src/data/entrenoRepo.ts`
- Test: `src/data/entrenoRepo.test.ts`

**Interfaces:**
- Consumes: `DbPort` (`src/data/db.ts`), `VolumeExercise` (Task 3).
- Produces:
  ```ts
  export interface WodExerciseRow { id: string; blockIdx: number; blockType: BlockType; blockFormat: string; ord: number; name: string; pattern: Pattern; groups: Group[]; sets: number | null; reps: string | null; load: string | null }
  export interface SetRow { exerciseId: string; setIdx: number; kg: number | null; reps: number | null }
  export interface WodView { id: string; day: string; status: 'pendiente' | 'confirmado'; exercises: WodExerciseRow[]; sets: SetRow[] }
  export interface EntrenoData { today: string; weekStart: string; pending: WodView[]; confirmed: WodView[] }
  export interface ConfirmInput { wodId: string; day: string; exercises: Omit<WodExerciseRow, 'id'>[]; sets: { ex: number; setIdx: number; kg: number | null; reps: number | null }[] }
  export async function loadEntreno(today: string, db?: DbPort): Promise<EntrenoData>
  export async function confirmWod(input: ConfirmInput, db?: DbPort): Promise<void>
  export async function deleteWod(id: string, db?: DbPort): Promise<void>
  export function toVolume(wods: WodView[]): VolumeExercise[]
  ```

- [ ] **Step 1: Tests que fallan**, con un `DbPort` falso en memoria (como en `weekRepo.test.ts`):
  - `loadEntreno('2026-12-10')`:
    - `weekStart='2026-12-07'`;
    - `pending` contiene todos los pendientes, ordenados por día;
    - `confirmed` contiene los confirmados con `day` entre `2026-12-06` (ayer del lunes, para las 48 h) y `2026-12-13`;
    - los ejercicios van ordenados por `blockIdx`, `ord`.
  - `confirmWod` llama a `rpc('confirm_wod', { p_wod, p_day, p_exercises, p_sets })` con claves snake_case (`block_idx`, `load_text`, `set_idx`).
  - `deleteWod` llama a `remove('wod', { id })`.
  - `toVolume` traduce cada ejercicio a `{ day del WOD, blockType, pattern, groups, sets }`.
- [ ] **Step 2:** vitest → FAIL.
- [ ] **Step 3: Implementar.** El lunes es el de la semana ISO. `select('wod')`, luego `select('wod_exercise', { in: { wod_id } })` y `select('set_log', { in: { wod_exercise_id } })`.
- [ ] **Step 4:** vitest → PASS.
- [ ] **Step 5: Commit** `feat(entreno): repositorio de WODs`.

### Task 7: Mapa corporal

**Files:**
- Create: `src/entreno/BodyMap.tsx`, `src/entreno/bodyShapes.ts` (rutas SVG de las dos vistas), `src/entreno/entreno.css`
- Test: `src/entreno/BodyMap.test.tsx`

**Interfaces:**
- Consumes: `Group`, `GROUPS` (Task 1).
- Produces:
  - `export function BodyMap({ detail }: { detail: Record<Group, number> })`.
  - `export function level(sets: number): 0|1|2|3|4|5`: 0 si es 0; 1 si es menor que 3; 2 si es menor que 6; 3 si es menor que 10; 4 si es menor que 15; 5 en el resto.
  - `bodyShapes.ts` exporta `FRONT` y `BACK`: `{ outline: string; regions: { group: Group; d: string }[] }`, con el SVG dibujado para la app.
    - Delante: hombro, pecho, bíceps, core y cuádriceps.
    - Detrás: hombro, espalda, tríceps, glúteo, isquios y gemelo.
    - Cada región tiene un par izquierda/derecha cuando corresponde.

- [ ] **Step 1: Tests que fallan.**
  - `level` en los límites: 0→0, 0,5→1, 3→2, 6→3, 10→4, 15→5.
  - Con `detail.gluteo = 10.5`, las regiones `[data-group="gluteo"]` tienen `data-level="4"` y `aria-label="Glúteo: 10,5 series"`. Las de `pecho` (0) tienen `data-level="0"`.
  - Al hacer clic en una región se muestra el estado «Glúteo · 10,5 series».
  - Hay una tabla con una fila por grupo de detalle.
- [ ] **Step 2:** vitest → FAIL.
- [ ] **Step 3: Implementar.**
  - Dos SVG lado a lado («Delante» / «Detrás»), con contorno `var(--ink)` y trazo de 1,5.
  - Relleno por nivel con una rampa de 5 pasos de un solo tono (familia del acento `#0f766e`), con el nivel 0 en blanco.
  - Antes de fijar la rampa, validarla: `node <dataviz>/scripts/validate_palette.js "<5 hex>" --mode light`. Esperado: sin FAIL.
  - Leyenda «Menos → Más series» y tabla debajo.
- [ ] **Step 4:** vitest → PASS. Renderizar en el navegador integrado (modo demostración) y mirar las dos vistas, con captura.
- [ ] **Step 5: Commit** `feat(entreno): mapa corporal de la semana`.

### Task 8: Revisión del WOD

**Files:**
- Create: `src/entreno/WodReview.tsx`
- Test: `src/entreno/WodReview.test.tsx`

**Interfaces:**
- Consumes: `WodView`, `ConfirmInput` (Task 6), `GROUPS`, `PATTERNS` (Task 1).
- Produces: `export function WodReview({ wod, onConfirm, onDiscard, onCancel }: { wod: WodView; onConfirm(i: ConfirmInput): Promise<void>; onDiscard(): Promise<void>; onCancel(): void })`.

- [ ] **Step 1: Tests que fallan** (WOD con un bloque `fuerza` Back Squat, sets 3, reps `'5'`, y un bloque `metcon` Wall Ball):
  - Se ven 3 filas de serie con las reps rellenadas en 5. «Añadir serie» deja 4 y «Quitar serie» vuelve a 3.
  - Escribir kg 80 en la serie 1 y confirmar → `onConfirm` recibe:
    - `exercises[0].sets = 3`;
    - `sets` con `{ex:0,setIdx:0,kg:80,reps:5}`, más las filas sin kg con `reps:5`;
    - para el metcon, una fila `{ex:1,setIdx:0,kg:9,reps:null}` si se escribió 9.
  - Quitar el chip «Glúteo» del Back Squat lo saca de `groups`. «Añadir grupo» ofrece la lista de grupos que faltan.
  - Cambiar la fecha → `ConfirmInput.day` lleva la nueva fecha.
  - «Quitar ejercicio» lo excluye. «Añadir ejercicio» en un bloque añade uno con nombre, patrón (`otro`) y grupos vacíos.
  - «Descartar» pide confirmar (`window.confirm`) y llama a `onDiscard`.
- [ ] **Step 2:** vitest → FAIL.
- [ ] **Step 3: Implementar.** El estado local se inicializa desde `wod`. En los bloques `otro` y `gimnasticos` no hay campos de kg. Los campos numéricos usan `inputMode="decimal"` y aceptan coma.
- [ ] **Step 4:** vitest → PASS.
- [ ] **Step 5: Commit** `feat(entreno): revisión y confirmación del WOD`.

### Task 9: Pantalla Entreno y conexión

**Files:**
- Create: `src/entreno/EntrenoScreen.tsx`, `src/entreno/VolumeBars.tsx`
- Modify:
  - `src/app/App.tsx`: `Screens.entreno`, el caso `'entreno'`.
  - `src/main.tsx`: pasar `entreno` en vivo y en demostración.
  - `src/data/liveDeps.ts`: `entreno: EntrenoDeps`.
  - `src/demo/demoDeps.ts`: un WOD pendiente y dos confirmados de ejemplo.
- Test: `src/entreno/EntrenoScreen.test.tsx`

**Interfaces:**
- Consumes: Tasks 3, 6, 7 y 8.
- Produces: `export interface EntrenoDeps { load(today: string): Promise<EntrenoData>; confirm(i: ConfirmInput): Promise<void>; remove(id: string): Promise<void> }` y `export function EntrenoScreen({ deps, today }: { deps: EntrenoDeps; today?: string })`.

- [ ] **Step 1: Tests que fallan.**
  - Con un pendiente se ve «WOD por revisar · mar 8 dic». Al tocarlo se abre `WodReview`; al confirmar se llama a `deps.confirm` y se recarga.
  - Las barras muestran «Pierna 10,5», «Glúteo 10,5» y «Hombro/brazo 6,5», con el conjunto de la Task 3 metido en WODs confirmados de esta semana. La franja tiene `aria-label="objetivo 10–20"`.
  - «Últimas 48 h» suma solo hoy y ayer.
  - En un WOD confirmado, «Editar» abre la revisión y «Borrar» pide confirmación y llama a `deps.remove`.
  - Sin datos se ve «Comparte la captura del WOD con el atajo «Hábitos · WOD»».
- [ ] **Step 2:** vitest → FAIL.
- [ ] **Step 3: Implementar.** Barras horizontales de 0 a 25 con la franja 10–20 en gris claro y la barra en el acento, con valor y tooltip del desglose por día. Después, la conexión en App, main, liveDeps y demo.
- [ ] **Step 4:** `npx vitest run` (toda la suite) → todo PASS. `npx tsc -b` sin errores. `npm run build` → «files generated».
- [ ] **Step 5: Commit** `feat(entreno): pantalla Entreno con volumen, mapa corporal y WODs`.

### Task 10: Atajo «Hábitos · WOD» y documentación

**Files:**
- Modify: `tools/build-shortcut.mjs` (sustituir `wodTest` por `wodShortcut`)
- Create: `docs/atajo-wod.md`
- Modify: `README.md` (paso de instalación del atajo de WOD)

**Interfaces:**
- Consumes: `askClaude`, `WOD_PROMPT`, `tokens`, `out` y `action` del generador. Endpoint de la Task 5.
- Produces: `atajos/Hábitos · WOD.shortcut` (firmado, sin token dentro).

- [ ] **Step 1: Generador.** Las acciones, en orden:
  1. comentario;
  2. texto del token (`WFWorkflowImportQuestions` con `ActionIndex: 1`, «Pega tu token de Hábitos»);
  3. `repeat.each` sobre `ExtensionInput` → `extracttextfromimage` del «Repeat Item» → fin de repetición;
  4. `askClaude(tokens([WOD_PROMPT, out(fin, 'Repeat Results')]))`;
  5. `downloadurl` POST a `…/ingest-wod` con el cuerpo «File» igual a la salida de Claude y las cabeceras `Authorization: Bearer <token>` y `Content-Type: text/plain; charset=utf-8`;
  6. `notification` con la respuesta.
  
  Entrada `['WFImageContentItem']` y `WFWorkflowTypes: ['ActionExtension']`.
- [ ] **Step 2:** `node tools/build-shortcut.mjs sntoklxdqqltmvnyjucs atajos`, después `plutil -lint` (OK), `plutil -convert binary1 -o atajos/x.unsigned.shortcut …`, `shortcuts sign --mode anyone` y comprobar que empieza por `AEA1`. Comprobar con `unsign.sh` que contiene `ClaudeAppIntentsExtension` e `ingest-wod`.
- [ ] **Step 3: Documentación.** `docs/atajo-wod.md` explica cómo instalarlo (AirDrop, pegar el token, Hoja de compartir), cómo usarlo, los errores y cuándo subirlo: lunes, martes y miércoles tras el entreno, y el jueves por la mañana. README: paso nuevo.
- [ ] **Step 4: Prueba real** (la persona): compartir una captura → la notificación dice «WOD recibido…» → aparece en Entreno. Comprobar en la base de datos `select count(*) from wod where status='pendiente'`.
- [ ] **Step 5: Commit** `feat(entreno): atajo «Hábitos · WOD» y guía`. Push a `main` y comprobar que el despliegue termina en `success`.
