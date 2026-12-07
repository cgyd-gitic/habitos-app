# Entreno · entrega 2 — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Proponer, registrar y hacer progresar una sesión de fuerza semanal de 60 min calculada con reglas propias a partir del volumen de los WOD.

**Architecture:** Tres módulos puros en `@domain`:
- el catálogo;
- la progresión;
- el planificador: día, estado, jornada larga, reglas, cambio de ejercicio y volumen de una sesión.

La pestaña Entreno carga, junto con los WOD, la semana planificada, el sueño, `work_end` y las sesiones de fuerza de 12 semanas. Calcula la sesión al vuelo y la congela en `strength_session` al empezar. El registro en curso vive en `localStorage` hasta que la RPC `finish_strength_session` lo guarda en una sola transacción.

**Tech Stack:** React + TS (Vite PWA, vitest + Testing Library), Supabase Postgres (RLS, pgTAP), date-fns.

**Spec:** `docs/specs/2026-12-07-entreno-entrega-2-design.md`

## Global Constraints

- **Formato:**
  - textos en español;
  - números con coma decimal (`toLocaleString('es-ES')`);
  - los campos de kg aceptan coma (`inputMode="decimal"`).
- Zona horaria de «hoy»: `Europe/Madrid`. La semana va de lunes a domingo (`weekStartOf`, `shiftDay` y `weekdayOf` de `@domain/week.ts`).
- **Volumen:** objetivo 10–20 series. Se calcula con `effectiveSets`, `byPriority`, `byDetail` y `between` de `@domain/volume.ts`, sin cambiarlos. Las sesiones de fuerza cuentan como bloque `fuerza` (factor 1).
- **Estructura** (hueco, series × reps, descanso):

  | Hueco | Series × reps | Descanso |
  |---|---|---|
  | Calentamiento | — | 8 min |
  | 1 | 4 × 6–8 | 150 s |
  | 2 | 3 × 8–12 | 120 s |
  | 3 | 3 × 8–12 | 90 s |
  | 4 bíceps | 3 × 10–15 | 0 s |
  | 4 tríceps | 3 × 10–15 | 60 s |
  | 5 | 3 × 10–15 | 75 s |

  El 0 s del bíceps refleja la superserie.
- **Límites de series:** máximo 5 y mínimo 2 por ejercicio. La duración máxima es de 60 min, estimada como 8 min + Σ series × (40 s + descanso).
- **Escalones de carga:**
  - barra +2,5 kg;
  - mancuerna +2,5 kg;
  - kettlebell +4 kg;
  - peso corporal sin kg.
- **Umbrales:**
  - sueño suave por debajo de 360 min;
  - jornada larga con `cirugia`, `congreso` o `trabajo` que acaba después de las 18:30, con `end` ausente → `settings.work_end` (por defecto `18:00`);
  - 48 h cargadas: 3 o más series efectivas.
- **Textos fijos:**
  - «Sesión de fuerza · {fmtDay}»;
  - etiquetas «Provisional», «Definitiva», «En curso» y «Hecha»;
  - «Se recalcula al confirmar el WOD del {día de la semana}»;
  - «Empezar sesión», «Cambiar», «Terminar sesión», «Descartar sesión», «Editar»;
  - «Elige un peso que te deje 2 repeticiones en reserva»;
  - «No se pudo guardar. Vuelve a intentarlo.»
- Sin banco en el catálogo. Sin metcon ni finisher. Sin llamadas a Claude ni a la API.
- **Comandos y commits:**
  - TDD en todo;
  - comandos con `export PATH="$HOME/.local/node/bin:$PATH"`;
  - CLI de Supabase en `~/.local/supabase-cli/node_modules/.bin/supabase`;
  - commits con `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`;
  - **no** se hace push a `main` sin el OK explícito de la persona.

## Review Focus

1. **Guardar falla al terminar** (sin red): el borrador sigue, aparece «No se pudo guardar. Vuelve a intentarlo.» y «Terminar sesión» vuelve a estar activo → Task 8.
2. **«82,5» en kg** se guarda como 82.5, no como NaN ni 82 → Task 7.
3. **Historial de un ejercicio con barra sin ningún kg** (solo reps): no hay peso sugerido, sale la pista de las 2 RIR y nunca «NaN kg» → Task 2.
4. **Pierna y glúteo por encima de 20, versión suave y recorte por tiempo a la vez:** ningún ejercicio baja de 2 series → Task 4.
5. **Borrador de otra sesión en `localStorage`** (por ejemplo, una descartada): se ignora y se borra, no se mezcla con la sesión actual → Task 6. Además, la sesión hecha la semana pasada no marca esta semana como «Hecha» → Task 6.

---

### Task 1: Catálogo de ejercicios

**Files:**
- Create: `supabase/functions/_shared/domain/strengthCatalog.ts`
- Test: `supabase/functions/_shared/domain/strengthCatalog.test.ts`

**Interfaces:**
- Consumes: `Group` y `Pattern` de `@domain/wodParse.ts`.
- Produces:
  ```ts
  export type Slot = 'principal_pierna' | 'principal_gluteo' | 'hombro' | 'biceps' | 'triceps' | 'acc_pierna' | 'acc_gluteo';
  export type Carga = 'barra' | 'mancuerna' | 'kettlebell' | 'corporal';
  export interface CatalogExercise { id: string; nombre: string; slots: Slot[]; grupos: Group[]; patron: Pattern; material: string; axial: boolean; carga: Carga }
  export const CATALOG: CatalogExercise[];
  export const STEP_KG: Record<Carga, number>; // barra 2.5, mancuerna 2.5, kettlebell 4, corporal 0
  export const LATERAL_ID = 'elevaciones_laterales';
  export function byId(id: string): CatalogExercise | undefined;
  export function optionsFor(slot: Slot, nonAxial: boolean): CatalogExercise[]; // en orden del catálogo
  ```

- [ ] **Step 1: Tests que fallan**
  - Cada `Slot` tiene ≥ 3 opciones. `principal_pierna` y `principal_gluteo` tienen ≥ 2 con `axial: false`. `acc_pierna` y `acc_gluteo` tienen ≥ 2 no axiales.
  - Los `id` son únicos. Cada `grupos` y `patron` está dentro de `GROUPS` y `PATTERNS`.
  - Ningún `id` ni `nombre` contiene «banco» o «bench».
  - `byId(LATERAL_ID)` existe, con `slots` que incluyen `hombro`.
  - `optionsFor('principal_pierna', true).every(e => !e.axial)`.
- [ ] **Step 2:** `npx vitest run supabase/functions/_shared/domain/strengthCatalog.test.ts` → FAIL (no existe el módulo).
- [ ] **Step 3: Implementar.** Unos 30 ejercicios. Parte de la tabla «Catálogo» del spec y respeta la lista de material de box. `back_squat`, `front_squat`, los pesos muertos y `box_squat` son `axial: true`. Hip thrust, búlgaras, step-up, GHD y trineo son `axial: false`.
- [ ] **Step 4:** vitest → PASS.
- [ ] **Step 5: Commit** `feat(fuerza): catálogo de ejercicios de box`.

### Task 2: Progresión de cargas

**Files:**
- Create: `supabase/functions/_shared/domain/strengthProgress.ts`
- Test: `supabase/functions/_shared/domain/strengthProgress.test.ts`

**Interfaces:**
- Consumes: `CatalogExercise` y `STEP_KG` (Task 1).
- Produces:
  ```ts
  export interface LoggedSet { exercise: string; setIdx: number; kg: number | null; reps: number | null }
  export interface PastSession { day: string; sets: LoggedSet[] } // más reciente primero
  export interface LoadSuggestion { kg: number | null; lastre: boolean; motivo: string }
  export function suggestLoad(ex: CatalogExercise, reps: [number, number], history: PastSession[], noSubir: boolean): LoadSuggestion;
  ```
  Se usa la sesión más reciente de `history` que tenga series de `ex.id`.

- [ ] **Step 1: Tests que fallan** (barra, rango `[6, 8]` salvo que se diga otro):
  - 4 series de 80 kg × 8, el jueves `2026-12-03` → `kg: 82.5`, y `motivo` contiene «82,5 kg» y «4 × 8 con 80 kg».
  - Las mismas con `noSubir: true` → `kg: 80`.
  - 80×8, 80×7, 80×8, 80×8 → 80 kg (mismo peso).
  - 80×5, 80×5, 80×6, 80×8 → 77.5 kg (más de la mitad por debajo de 6).
  - Peso de referencia: 80, 80, 85, 85 → 85. 80, 80, 80, 85 → 80. Solo cuentan las series con ese peso.
  - Kettlebell 24×15 ×3 en `[10, 15]` → 28.
  - **Sin historial** → `{ kg: null, lastre: false, motivo: 'Elige un peso que te deje 2 repeticiones en reserva' }`.
  - **Historial con todos los kg en null en barra** → igual que sin historial (Review Focus 3).
  - **Peso corporal**:
    - 3×15 en `[10, 15]` → `kg: null` y `lastre: true`, con un `motivo` que menciona lastre;
    - 3×12 → `lastre: false`, con un `motivo` que pide sumar repeticiones.
  - La sesión más reciente manda: con dos sesiones, se usa la primera del array.
- [ ] **Step 2:** vitest → FAIL.
- [ ] **Step 3:** Implementar `suggestLoad`. El escalón a la baja no deja el peso por debajo de 0.
- [ ] **Step 4:** vitest → PASS.
- [ ] **Step 5: Commit** `feat(fuerza): doble progresión de cargas`.

### Task 3: Día, estado, jornada larga y volumen de una sesión

**Files:**
- Create: `supabase/functions/_shared/domain/strengthPlan.ts` (primera parte)
- Test: `supabase/functions/_shared/domain/strengthPlan.test.ts`

**Interfaces:**
- Consumes:
  - `Activity` de `@domain/activities.ts`;
  - `VolumeExercise` de `@domain/volume.ts`;
  - `LoggedSet` (Task 2);
  - `Slot` (Task 1).
- Produces:
  ```ts
  export interface PlannedExercise {
    hueco: 1 | 2 | 3 | 4 | 5; slot: Slot; id: string; nombre: string; grupos: Group[]; patron: Pattern;
    series: number; reps: [number, number]; descanso: number; kg: number | null; lastre: boolean;
    opciones: string[]; motivos: string[]; manual: boolean;
  }
  export interface SessionPlan { day: string; suave: string | null; cabecera: string[]; calentamiento: string; minutos: number; ejercicios: PlannedExercise[] }
  export type SessionStatus = 'provisional' | 'definitiva';
  export function sessionDay(today: string, weekActs: Activity[]): string;
  export function sessionStatus(day: string, today: string, weekActs: Activity[], confirmedWodDays: string[]): SessionStatus;
  export function longDayReason(day: string, acts: Activity[], workEnd: string): string | null; // 'cirugía' | 'congreso' | 'trabajo hasta las 19:30' | null
  export function sessionToVolume(day: string, plan: SessionPlan, sets: LoggedSet[]): VolumeExercise[];
  ```
  `weekActs` es el resultado de `weekActs()` de `src/data/hoyRepo.ts`, que ya sigue el plan o, si no lo hay, la plantilla. Por eso «plan, si no plantilla» llega resuelto aquí.

- [ ] **Step 1: Tests que fallan** (semana del lunes `2026-12-07`):
  - `sessionDay`:
    - una `fuerza` el jueves → `'2026-12-10'`;
    - sin `fuerza` → el jueves `'2026-12-10'`;
    - `fuerza` el martes y el viernes con hoy miércoles → `'2026-12-11'`;
    - hoy sábado → `'2026-12-11'` (el último).
  - `sessionStatus` para el jueves:
    - hoy martes sin WOD el jueves → `'provisional'`;
    - con un WOD confirmado `'2026-12-10'` → `'definitiva'`;
    - hoy jueves sin `crossfit` ni `cf_equipo` ese día → `'definitiva'`;
    - hoy jueves con `crossfit` y sin WOD → `'provisional'`.
  - `longDayReason`:
    - `cirugia` → `'cirugía'`;
    - `trabajo` con `end: '18:30'` → `null`;
    - `end: '19:30'` → `'trabajo hasta las 19:30'`;
    - `trabajo` sin `end` y `workEnd: '19:00'` → `'trabajo hasta las 19:00'`;
    - el mismo con `workEnd: '18:00'` → `null`.
  - `sessionToVolume`: un plan con hip thrust (`grupos ['gluteo']`, `patron 'bisagra'`) y 3 series registradas de `hip_thrust` → `[{ day, blockType: 'fuerza', pattern: 'bisagra', groups: ['gluteo'], sets: 3 }]`. Un ejercicio sin series registradas no aparece.
- [ ] **Step 2:** vitest → FAIL.
- [ ] **Step 3:** Implementar las cuatro funciones.
- [ ] **Step 4:** vitest → PASS.
- [ ] **Step 5: Commit** `feat(fuerza): día, estado y jornada larga de la sesión`.

### Task 4: Reglas de la sesión y «Cambiar»

**Files:**
- Modify: `supabase/functions/_shared/domain/strengthPlan.ts`
- Test: `supabase/functions/_shared/domain/strengthPlan.test.ts`

**Interfaces:**
- Consumes:
  - Tasks 1 a 3;
  - `byPriority`, `effectiveSets` y `TARGET` de `@domain/volume.ts`.
- Produces:
  ```ts
  export interface PastStrength extends PastSession { plan: SessionPlan } // hechas, más reciente primero
  export interface StrengthInputs { day: string; weekVolume: VolumeExercise[]; last48: VolumeExercise[]; history: PastStrength[]; sleepMin: number | null; longDay: string | null }
  export function buildSession(i: StrengthInputs): SessionPlan;
  export function estimateMinutes(ex: PlannedExercise[]): number; // redondeo hacia arriba
  export function swapExercise(plan: SessionPlan, index: number, history: PastStrength[]): SessionPlan;
  ```
- **Orden de cálculo:**
  1. reglas 1, 3 y 4 para elegir ejercicios y `opciones`;
  2. series base;
  3. regla 2 (±1);
  4. regla 5 (suave);
  5. regla 6 (tiempo);
  6. `suggestLoad` con `noSubir = suave !== null`.

  Hueco 5: `acc_pierna` o `acc_gluteo`, el del grupo con menos series. El −1 del hueco 5 solo se aplica si **ese** grupo pasa de 20 *(lectura del spec: «su ejercicio accesorio»)*. El −1 de hombro/brazo se aplica a los dos ejercicios del hueco 4.

- [ ] **Step 1: Tests que fallan.** Usa un helper `vol(prio, n)` que cree `VolumeExercise` de bloque fuerza con ese grupo.
  - **Regla 1:**
    - con glúteo 6 y pierna 12, el hueco 1 es `principal_gluteo` y el hueco 2 es `principal_pierna`;
    - con un empate 8–8 y la última sesión con el hueco 1 en `principal_gluteo`, el hueco 1 es `principal_pierna`.
  - **Motivo:** con glúteo 6, el hueco 1 lleva el motivo «Glúteo lleva 6 series esta semana (objetivo 10–20): va como principal.».
  - **Regla 2:**
    - con hombro/brazo 2, pierna 9 y glúteo 12, el hueco 3 tiene 4 series y el resto queda en base (un solo +1);
    - con glúteo 22 y pierna 25, el hueco 5 tiene 2 series y los huecos 1 y 2 no se recortan;
    - con hombro/brazo 22, los dos del hueco 4 tienen 2.
  - **Regla 3:**
    - con `last48` de 3 series de sentadilla en `fuerza`, los huecos 1, 2 y 5 tienen `axial: false` en el catálogo y uno de sus motivos menciona la espalda;
    - con 2,5 series en `metcon` (efectivas 1,25), no se aplica;
    - con 3 series de hombro en 48 h, el hueco 3 es `LATERAL_ID`.
  - **Regla 4:** si la última sesión tuvo `back_squat` en el hueco 1 y el hueco 1 vuelve a ser pierna, este no es `back_squat`.
  - **Regla 5:**
    - con `sleepMin` 340: `suave` es «dormiste 5 h 40», `cabecera[0]` contiene «Versión suave», cada ejercicio queda con base −1 (mínimo 2) y no se suben pesos aunque el historial lo justifique;
    - con `longDay` «cirugía»: `suave` es «cirugía»;
    - con `sleepMin` null: no hay versión suave.
  - **Regla 6 y mínimos (Review Focus 4):** con hombro/brazo 0 (+1 en el hueco 3), pierna 25, glúteo 25 y suave, todas las series ≥ 2 y `minutos ≤ 60`. Un caso artificial por encima de 60 min recorta primero el hueco 5 y después el 4.
  - **Duración:** `estimateMinutes` de la estructura base = 48 (8 + 2395 s ⇒ 40 min redondeados hacia arriba).
  - **Sin WOD:** con `weekVolume` vacío, `cabecera` incluye «Sin WOD esta semana: volumen 0.».
  - **`swapExercise`:**
    - pasa al siguiente id de `opciones`, de forma cíclica;
    - deja `manual: true` y un motivo que empieza por «Cambio manual»;
    - recalcula `kg` con `suggestLoad`;
    - no toca los demás ejercicios ni `day`.
- [ ] **Step 2:** vitest → FAIL.
- [ ] **Step 3:** Implementar. Cada regla que decide algo añade su frase a `motivos`, y la cabecera resume la semana y las 48 h. Un ejercicio sin motivo es un fallo del test de «cada ejercicio tiene ≥ 1 motivo».
- [ ] **Step 4:** vitest → PASS, y la suite de dominio entera en verde.
- [ ] **Step 5: Commit** `feat(fuerza): reglas de la sesión semanal y cambio de ejercicio`.

### Task 5: Tabla `strength_session` y RPC `finish_strength_session`

**Files:**
- Create: `supabase/migrations/20261213000000_fuerza.sql`
- Test: `supabase/tests/fuerza.test.sql`

**Interfaces:**
- Produces:
  - **Tabla `strength_session`:**
    - `id uuid pk default gen_random_uuid()`;
    - `user_id uuid not null default auth.uid() references auth.users on delete cascade`;
    - `day date not null`;
    - `status text not null default 'en_curso' check (status in ('en_curso','hecha'))`;
    - `plan jsonb not null`;
    - `started_at timestamptz not null default now()`, `finished_at timestamptz`;
    - `unique (user_id, day)`;
    - RLS con la política `owner_all`, como `wod`.
  - **`set_log`:** `add column strength_session_id uuid references public.strength_session on delete cascade`, más un índice.
  - **RPC:** `finish_strength_session(p_session uuid, p_plan jsonb, p_sets jsonb) returns void`, con `security invoker` y `search_path = public`.
    - `p_sets`: `[{exercise, set_idx, kg, reps}]`.
    - Si la sesión no existe: `raise exception 'sesión no encontrada'`.
    - Borra las series de la sesión e inserta `(day de la sesión, 'fuerza', exercise, set_idx, kg, reps, strength_session_id)`.
    - Actualiza `plan`, pone `status='hecha'` y `finished_at=now()`.
    - Permisos como `confirm_wod`: `revoke` a `public` y `anon`, `grant` a `authenticated`.

- [ ] **Step 1: Test pgTAP que falla**, con el patrón de `wod.test.sql`: `begin`, usuarios a y b, rol authenticated y `plan(7)`.
  1. Insertar la sesión `'2026-12-10'` con `plan '{}'` y llamar a la RPC con 3 series → `status 'hecha'`, `finished_at` no nulo y `plan` actualizado.
  2. 3 filas en `set_log` con `source 'fuerza'` y `day '2026-12-10'`.
  3. Repetir con 2 series → 2 filas (no duplica).
  4. `throws_ok` con un uuid inexistente → `'sesión no encontrada'`.
  5. Insertar una segunda sesión el mismo día → `throws_ok` con código `23505`.
  6. Borrar la sesión → 0 filas en `set_log` (cascade).
  7. El usuario b ve 0 sesiones.
- [ ] **Step 2:** `supabase db query --remote --yes -f supabase/tests/fuerza.test.sql` → falla (la tabla no existe).
- [ ] **Step 3:** Escribir la migración. Aplicarla con `supabase db push --remote --yes` **solo tras el OK de la persona**: cambia la base de producción. Esperado: «Applying migration 20261213000000_fuerza.sql».
- [ ] **Step 4:** Repetir el Step 2 → `ok 1..7`, sin `not ok`, y termina en `rollback`.
- [ ] **Step 5: Commit** `feat(fuerza): tabla de sesiones y finish_strength_session`.

### Task 6: Repositorio y borrador local

**Files:**
- Modify: `src/data/entrenoRepo.ts`, `src/data/entrenoRepo.test.ts`
- Create: `src/entreno/strengthDraft.ts`, `src/entreno/strengthDraft.test.ts`, `src/entreno/strengthInputs.ts`, `src/entreno/strengthInputs.test.ts`

**Interfaces:**
- Consumes:
  - `loadWeek` y `loadTemplate` de `weekRepo`;
  - `weekActs` de `hoyRepo`;
  - Tasks 2 a 4.
- Produces:
  ```ts
  // entrenoRepo.ts
  export interface StrengthSessionView { id: string; day: string; status: 'en_curso' | 'hecha'; plan: SessionPlan; sets: LoggedSet[] }
  export interface EntrenoData { /* lo de antes */ strength: StrengthSessionView[]; acts: Activity[]; sleepByDay: Record<string, number>; workEnd: string }
  export async function startStrength(day: string, plan: SessionPlan, db?: DbPort): Promise<string>; // upsert strength_session y devuelve id
  export async function finishStrength(id: string, plan: SessionPlan, sets: LoggedSet[], db?: DbPort): Promise<void>; // rpc
  export async function discardStrength(id: string, db?: DbPort): Promise<void>; // remove
  // strengthDraft.ts (clave localStorage 'habitos.fuerza.borrador')
  export interface DraftSet extends LoggedSet { done: boolean }
  export interface StrengthDraft { sessionId: string; plan: SessionPlan; sets: DraftSet[] }
  export function saveDraft(d: StrengthDraft): void;
  export function loadDraft(sessionId: string): StrengthDraft | null; // id distinto → null y borra
  export function clearDraft(): void;
  // strengthInputs.ts
  export function weekStrength(data: EntrenoData): StrengthSessionView | null; // la de la semana de data.today, si existe
  export function strengthInputs(day: string, data: EntrenoData): StrengthInputs;
  export function weekVolumeWithStrength(data: EntrenoData): VolumeExercise[]; // toVolume(confirmados) + sessionToVolume(hechas)
  ```

- [ ] **Step 1: Tests que fallan.**
  - **`loadEntreno('2026-12-10')`** con el `fakeDb` existente, ampliado:
    - lee `strength_session` con `gte day '2026-09-17'` (84 días);
    - lee `set_log` con `in strength_session_id`;
    - lee `health_daily` desde el lunes menos 1;
    - lee `settings`;
    - devuelve `strength` ordenadas de la más reciente a la más antigua, con sus `sets`;
    - `sleepByDay['2026-12-10']` toma el `sleep_min` de esa fila;
    - `workEnd` viene de `settings.work_end`, recortado a `HH:mm`, o `'18:00'` si no hay;
    - `acts` incluye una `fuerza` de la plantilla del jueves cuando no hay plan.
  - **Llamadas a la base de datos:**
    - `startStrength` → `upsert('strength_session', { day, plan, status: 'en_curso' }, 'user_id,day')` y devuelve el id;
    - `finishStrength` → `rpc('finish_strength_session', { p_session, p_plan, p_sets: [{ exercise, set_idx, kg, reps }] })`;
    - `discardStrength` → `remove('strength_session', { id })`.
  - **Borrador:** `saveDraft` y luego `loadDraft` con el mismo id lo devuelve. Con otro id → `null` y el borrador queda borrado (Review Focus 5).
  - **`weekStrength`:** una sesión hecha `'2026-12-03'` (semana pasada) → `null` (Review Focus 5).
  - **`weekVolumeWithStrength`:** suma la sesión hecha `'2026-12-08'` a los WOD.
  - **`strengthInputs('2026-12-10', data)`:**
    - `last48` solo con días `'2026-12-09'` y `'2026-12-10'`;
    - `history` solo con sesiones `hecha`;
    - `sleepMin` del día;
    - `longDay` según `longDayReason`.
- [ ] **Step 2:** vitest → FAIL.
- [ ] **Step 3:** Implementar. Conviene que `upsert` de `DbPort` siga como está: ya admite `onConflict`.
- [ ] **Step 4:** vitest → PASS, también los tests anteriores de `entrenoRepo`.
- [ ] **Step 5: Commit** `feat(fuerza): datos de la sesión y borrador en el dispositivo`.

### Task 7: Tarjeta, registro y temporizador

**Files:**
- Create:
  - `src/entreno/StrengthCard.tsx`
  - `src/entreno/StrengthLog.tsx`
  - `src/entreno/RestTimer.tsx`
  - `src/entreno/StrengthCard.test.tsx`
  - `src/entreno/StrengthLog.test.tsx`
- Modify: `src/entreno/entreno.css` (clases `fz-*`)

**Interfaces:**
- Consumes: `SessionPlan` y `swapExercise` (Task 4), `StrengthDraft` y `DraftSet` (Task 6).
- Produces:
  ```ts
  export function StrengthCard(p: { plan: SessionPlan; status: 'provisional' | 'definitiva' | 'en_curso' | 'hecha'; done?: LoggedSet[]; onStart?(): void; onResume?(): void; onEdit?(): void }): JSX.Element;
  export function StrengthLog(p: { draft: StrengthDraft; history: PastStrength[]; onChange(d: StrengthDraft): void; onFinish(d: StrengthDraft): Promise<void>; onDiscard(): Promise<void> }): JSX.Element;
  export function RestTimer(p: { seconds: number; onDone(): void }): JSX.Element; // cuenta atrás m:ss; al llegar a 0 llama navigator.vibrate?.(300) y onDone
  ```

- [ ] **Step 1: Tests que fallan.**
  - **`StrengthCard`**, con un plan de 6 ejercicios del jueves `2026-12-10`:
    - en `provisional` se ve el título «Sesión de fuerza · jue 10 dic», la etiqueta «Provisional» y «Se recalcula al confirmar el WOD del jueves»;
    - cada ejercicio muestra «4 × 6–8», «82,5 kg» o la pista de las 2 RIR, «150 s» y sus motivos;
    - se ve la duración «48 min»;
    - «Empezar sesión» llama a `onStart`;
    - en `hecha` no hay «Empezar sesión», sí «Editar», y se ve el resumen de series hechas.
  - **`StrengthLog`:**
    - hay una fila por serie con kg prerrellenado al sugerido;
    - escribir «82,5» y marcar ✓ → `onChange` recibe esa serie con `kg: 82.5` y `done: true` (Review Focus 2), y aparece el temporizador «2:30»;
    - con `vi.useFakeTimers` y 150 s avanzados, el temporizador desaparece y se llamó a `navigator.vibrate`;
    - «Cambiar» en el hueco 1 → `onChange` con el ejercicio siguiente de `opciones` y las series de ese hueco reiniciadas a sus kg nuevos;
    - «Terminar sesión» → `onFinish` con el borrador;
    - «Descartar sesión» pide `window.confirm` y llama a `onDiscard` solo si se acepta.
- [ ] **Step 2:** vitest → FAIL.
- [ ] **Step 3: Implementar.** Sigue el estilo de `WodReview`: `card`, `t`, `btn`, `wr-row` y campos `inputMode="decimal"` que convierten la coma en punto. El hueco 4 se muestra agrupado como «Superserie». El temporizador es una barra fija abajo con la cuenta atrás y un «Saltar».
- [ ] **Step 4:** vitest → PASS.
- [ ] **Step 5: Commit** `feat(fuerza): tarjeta de la sesión, registro por serie y descanso`.

### Task 8: Pantalla Entreno y conexión

**Files:**
- Modify:
  - `src/entreno/EntrenoScreen.tsx`
  - `src/entreno/EntrenoScreen.test.tsx`
  - `src/data/liveDeps.ts`
  - `src/demo/demoDeps.ts`

**Interfaces:**
- Consumes: Tasks 3, 4, 6 y 7.
- Produces: `EntrenoDeps` ampliado con `startStrength(day, plan): Promise<string>`, `finishStrength(id, plan, sets): Promise<void>` y `discardStrength(id): Promise<void>`.

- **Flujo:**
  - La tarjeta de fuerza va antes de los pendientes. Las barras, las 48 h y el mapa usan `weekVolumeWithStrength`.
  - **Sin sesión de la semana:** se calcula `buildSession(strengthInputs(sessionDay, data))` y el estado sale de `sessionStatus`.
  - **«Empezar sesión»:**
    1. siempre `buildSession(strengthInputs(today, data))`;
    2. después `startStrength(today, plan)`;
    3. `saveDraft` y abrir `StrengthLog`.

    *Regla del constructor:* calcular siempre para hoy equivale a «recalcular si no es el día o es provisional», porque el día definitivo da el mismo resultado.
  - **Sesión `en_curso`:** `loadDraft(id)` o, si no hay, un borrador nuevo desde su `plan`. «Reanudar» abre `StrengthLog`.
  - **«Terminar»:**
    - si va bien: `finishStrength` con las series `done`, `clearDraft()` y recargar;
    - si falla: se queda en `StrengthLog` con «No se pudo guardar. Vuelve a intentarlo.».
  - **«Descartar sesión»:** tras confirmar, `discardStrength(id)`, `clearDraft()` y recargar; la tarjeta vuelve a la propuesta.
  - **«Editar»:** borrador desde el `plan` y los `sets` guardados, todos con `done: true`.
  - Con una sesión `hecha` esta semana no se ofrece «Empezar sesión» (una por semana).

- [ ] **Step 1: Tests que fallan** (deps falsos, `today = '2026-12-08'`, `localStorage` limpio en `beforeEach`):
  - Sin sesión → «Sesión de fuerza · jue 10 dic» y «Provisional».
  - **Empezar:**
    - «Empezar sesión» → `startStrength` con `'2026-12-08'` y se ve «Terminar sesión»;
    - marcar una serie y desmontar, luego volver a montar con `load` que devuelve la sesión `en_curso` → la serie sigue marcada (reanudar).
  - **Terminar:**
    - «Terminar sesión» → `finishStrength` con solo las series marcadas, y la tarjeta vuelve con «Hecha»;
    - con `finishStrength` rechazando → «No se pudo guardar. Vuelve a intentarlo.», el borrador sigue en `localStorage` y el botón está activo (Review Focus 1).
  - «Descartar sesión» aceptado → `discardStrength` y `localStorage` sin borrador.
  - Una sesión hecha esta semana con 3 series de hip thrust → la barra «Glúteo» suma 3 y no aparece «Empezar sesión».
  - Los tests anteriores de la pantalla siguen en verde.
- [ ] **Step 2:** vitest → FAIL.
- [ ] **Step 3: Implementar.**
  - **Conexión:**
    - `liveDeps.entreno` con las tres funciones de la Task 6;
    - `demoDeps` con sesiones en memoria y `acts` vacíos (cae al jueves);
    - `sleepByDay` vacío y `workEnd '18:00'` en el modo demostración.
- [ ] **Step 4: Verificación completa.**
  - `npx vitest run` → todo PASS.
  - `npx tsc -b` → sin errores.
  - `npm run build` → «files generated».
  - Prueba en el navegador integrado en modo demostración (`habitos-demo`, puerto 5174): empezar, marcar dos series, ver el temporizador, cambiar un ejercicio, recargar la página (sigue en curso) y terminar. Revisar en la captura que no haya solapes a 375 px.
- [ ] **Step 5: Commit** `feat(fuerza): sesión de fuerza en la pantalla Entreno`.
