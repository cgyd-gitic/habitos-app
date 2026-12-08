# Nutrición · entrega 1 — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Menú semanal con una sesión de batch el domingo, recetario propio, cambio de recetas, lista de la compra, avisos de batch y «descongelar», pestaña Comida y tarjeta en Hoy.

**Architecture:**
- **Dominio puro** en `supabase/functions/_shared/domain/`:
  - `recipes.ts`: el catálogo;
  - `menuPlan.ts`: `planMenu`, `swapRecipe`, la compra y el batch;
  - los avisos, en `notifications.ts` / `planWeek.ts`.
- **Base de datos:** las tablas `meal_plan` y `shopping_check`.
- **`generate-week`:** genera y guarda el menú.
- **App:** un repositorio `src/data/comidaRepo.ts`, la pantalla `src/comida/` y una tarjeta en Hoy.

**Tech Stack:** React + TS (Vite, vitest + Testing Library, fake-indexeddb), Supabase Postgres (pgTAP), Deno edge functions, idb-keyval.

**Spec:** `docs/specs/2026-12-08-nutricion-entrega-1-design.md`

## Global Constraints

- **Repo público:**
  - ninguna restricción ni dato personal del usuario en el código, los tests o los comentarios;
  - las exclusiones solo existen en `settings.rules.diet`;
  - los tests usan exclusiones inventadas (p. ej. `cerdo`, `frutos_secos`) además de las etiquetas genéricas.
- **Días:** Europe/Madrid, `yyyy-MM-dd`. La semana empieza en lunes (`weekStart`).
- **Organización de la semana:**
  - capacidad por defecto `neveraTuppers: 4`, `congeladorTuppers: 6`;
  - tuppers de nevera de lunes a miércoles; de jueves en adelante, congelador y solo con recetas `congelable`;
  - cena de ≤ 20 min contigo; comida de fin de semana, festivo o vacaciones de ≤ 30 min.
- **Pescado:**
  - `pescadoCadaSemanas ∈ {0,1,2,3}`, por defecto 2;
  - **exactamente una** cena de pescado cuando toca, en un día fresco y no de cirugía;
  - solo recetas `olorBajo`, nunca `apto_tupper`.
- **Raciones:**
  - proteína: `1,8 g/kg`, redondeada a 5 g; batido 30 g; comida 40 %; cena 35 %;
  - escalado del ingrediente `principal` entre 0,7× y 1,6×, redondeado a 10 g o media unidad;
  - hidratos entre 0,7× y 1,5×;
  - kcal: `basal × 1,1 + media de energía activa de 14 días`, más un 10 %.
- **Batido y pre-entreno:** con `crossfit` o `cf_equipo` no opcional antes de las 09:00, hay `pre` y `batido`; si no, solo `batido` como desayuno.
- **Cirugía:** comida y cena de tupper de congelador; el día 1, además 3 `guardia`. En congreso, la comida es `fuera`.
- **Avisos:**
  - **Batch:** domingo anterior a W a las 10:00. Título `Batch cooking · ~{total} ({contigo} contigo)`; cuerpo con las bases y sus tuppers; `data.url` = `#/comida`.
  - **Descongelar:** `'descongelar'` a las 21:00 de la víspera de cada tupper de congelador. Título «Pasa el tupper al frigorífico»; cuerpo «Mañana comes {receta}. Sácalo del congelador.»; etiqueta en Ajustes «Pasar tupper al frigorífico».
- **Copys fijos:**
  - «Aún no hay menú para esta semana. Pulsa Generar semana en Semana.»
  - «N plantas distintas esta semana · objetivo 30»
  - «No caben N tuppers en el congelador»
  - «Esta noche: pasa el tupper de mañana al frigorífico»
  - «Completa sexo, altura y año de nacimiento para ajustar calorías»
  - Semana: «Semana lista · N avisos y menú»
- **Comandos:**
  - entorno: `export PATH="$HOME/.local/node/bin:$PATH"`;
  - `npx vitest run <ruta>`, `npx tsc -b`, `npm run lint` y `npm run build`;
  - pgTAP con `$SCRATCH/pgtap.sh` (en una transacción con rollback contra remoto, como en Cuerpo).

## Review Focus

1. **Exclusión dentro de una variación o salsa:** una etiqueta excluida en un ingrediente de la variación (no de la base) debe descartar esa variación (test en la Task 3).
2. **Semana con cirugía larga:** más tuppers que la capacidad de congelador debe dar el aviso y no lanzar error, y nunca poner tuppers de nevera más allá del miércoles (Task 3).
3. **Semana sin ningún día de trabajo** (vacaciones, todo festivo): menú sin batch y sin aviso de batch (Tasks 3 y 5).
4. **Generar después de las 10:00 del domingo:** no crea aviso de batch en el pasado; el «descongelar» de esa noche sí, si aún no ha pasado (Task 5).
5. **Regenerar con la compra marcada:** las casillas de ingredientes que siguen en la lista se mantienen y las demás se borran (Task 6).

---

### Task 1: Base de datos — `meal_plan` y `shopping_check`

**Files:**
- Create `supabase/migrations/20261216000000_nutricion.sql`
- Create `supabase/tests/nutricion.test.sql`

**Interfaces:**
- Produces:
  - `public.meal_plan (id uuid pk default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade, week_start date not null, plan jsonb not null, generated_at timestamptz not null default now(), unique(user_id, week_start))`;
  - `public.shopping_check (user_id uuid not null default auth.uid() references auth.users on delete cascade, week_start date not null, ingredient_id text not null, checked_at timestamptz not null default now(), primary key(user_id, week_start, ingredient_id))`;
  - ambas con RLS `owner_all` y los grants de `body_measure`.

- [ ] **Step 1:** Test pgTAP con el estilo de `cuerpo.test.sql`. Comprueba:
  - inserta un `meal_plan`;
  - un segundo plan de la misma semana falla con `23505`;
  - un upsert del mismo `week_start` reemplaza `plan`;
  - otro usuario no ve las filas (RLS) de ninguna de las dos tablas;
  - un `shopping_check` duplicado falla con `23505`.
- [ ] **Step 2:** RED con `pgtap.sh` sin la migración. Expected: error porque la tabla no existe.
- [ ] **Step 3:** Escribir la migración.
- [ ] **Step 4:** GREEN: migración + test en una transacción con rollback. Expected: todo `ok`. El `db push` real, al cerrar y con el OK del usuario.
- [ ] **Step 5:** Commit `feat(nutricion): tablas meal_plan y shopping_check`.

### Task 2: Dominio — recetario

**Files:**
- Create `supabase/functions/_shared/domain/recipes.ts`
- Create `supabase/functions/_shared/domain/recipes.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type Section = 'proteina' | 'hidratos' | 'verdura_congelada' | 'fruta' | 'lacteos' | 'despensa';
  export type Tag = 'pescado' | 'lactosa' | 'atun' | 'cerdo' | 'frutos_secos' | 'huevo' | 'gluten' | 'legumbre' | 'fermentado' | 'planta';
  export interface Ingredient { id: string; nombre: string; section: Section; unit: 'g' | 'ud'; kcal: number; proteinG: number; /* por 100 g o por ud */ tags: Tag[]; congelado?: boolean; sinLactosaAlt?: string; envase?: { size: number; label: string } }
  export interface RecipeItem { ingredientId: string; qty: number; principal?: true; hidrato?: true }
  export type RecipeKind = 'base' | 'cena' | 'comida_finde' | 'snack' | 'batido' | 'pre';
  export interface Variation { id: string; nombre: string; extra: RecipeItem[]; paso: string }
  export interface Recipe { id: string; nombre: string; kind: RecipeKind; items: RecipeItem[]; /* por ración */ minContigo: number; minSolo: number; aparato: 'robot' | 'horno' | 'air_fryer' | 'sarten' | 'ninguno'; pasos: string[]; congelable: boolean; noCongelableMotivo?: string; olorBajo?: boolean; aptoTupper: boolean; guardia?: boolean; variations?: Variation[] }
  export const INGREDIENTS: Ingredient[]; export const RECIPES: Recipe[];
  export const ingredientById: (id: string) => Ingredient | undefined;
  export const DIET_TAGS: { tag: Tag; label: string }[]; // los chips de Ajustes: todas las Tag menos 'planta'
  ```
- **Contenido:** el tamaño orientativo del spec, con valores de BEDCA o USDA aproximados. Recetas fáciles, con verdura congelada y aparatos del spec.

- [ ] **Step 1:** Tests del catálogo que deben fallar:
  - ingredientes y recetas con id único;
  - todo `ingredientId` existe;
  - toda verdura (`section === 'verdura_congelada'`) tiene `congelado: true`, y ninguna receta usa verdura de otra sección salvo fruta;
  - toda receta con un ingrediente `pescado` tiene `aptoTupper: false` y `kind === 'cena'`;
  - las cenas con pescado son `olorBajo: true` y hay al menos 3;
  - `base` con `congelable: false` tiene `noCongelableMotivo`;
  - toda `base` tiene 2–4 variaciones y `aptoTupper: true`; ≥ 12 bases, ≥ 15 cenas, ≥ 6 `comida_finde`, ≥ 10 `snack` (≥ 3 con `guardia: true`), 1 `batido` y ≥ 3 `pre`;
  - cena con `minContigo ≤ 20`; `comida_finde` con `≤ 30`;
  - todo ingrediente `lactosa` tiene `sinLactosaAlt`, que apunta a un ingrediente sin `lactosa`;
  - toda receta `base` y `cena` tiene exactamente un item `principal`;
  - ≥ 30 ingredientes con la etiqueta `planta`;
  - pasos: entre 3 y 8 por receta.
- [ ] **Step 2:** `npx vitest run supabase/functions/_shared/domain/recipes.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Escribir el catálogo.
- [ ] **Step 4:** Mismo comando. Expected: PASS.
- [ ] **Step 5:** Commit `feat(nutricion): recetario con bases, variaciones, cenas y tentempiés`.

### Task 3: Dominio — `planMenu`

**Files:**
- Create `supabase/functions/_shared/domain/menuPlan.ts`
- Create `supabase/functions/_shared/domain/menuPlan.test.ts`

**Interfaces:**
- Consumes: Task 2.
- Produces:
  ```ts
  export type DayKind = 'trabajo' | 'libre' | 'cirugia_d1' | 'cirugia_seguimiento' | 'congreso';
  export interface DayInfo { day: string; kind: DayKind; earlyBox: boolean }
  export interface DietPrefs { exclusiones: Tag[]; sinLactosa: boolean; pescadoCadaSemanas: 0 | 1 | 2 | 3; neveraTuppers: number; congeladorTuppers: number }
  export const DEFAULT_DIET: DietPrefs; // [], false, 2, 4, 6
  export type Slot = 'pre' | 'batido' | 'media_manana' | 'comida' | 'merienda' | 'cena' | 'guardia';
  export type Origen = 'nevera' | 'congelador' | 'fresco' | 'sin_cocinar' | 'fuera';
  export interface Meal { slot: Slot; recipeId?: string; variationId?: string; factor: number; hidratoFactor?: number; origen: Origen; proteinG: number; kcal: number }
  export interface MenuDay { day: string; meals: Meal[] }
  export interface BatchItem { recipeId: string; variationId: string; tuppers: number; days: string[] }
  export interface ShoppingItem { ingredientId: string; nombre: string; section: Section; qty: number; unit: 'g' | 'ud'; label: string }
  export interface MenuInputs { prefs: DietPrefs; targets: { proteinG: number; kcal: number | null }; prevBases: string[]; lastFishWeek: string | null }
  export interface MenuPlan { version: 1; weekStart: string; inputs: MenuInputs; days: MenuDay[]; batch: { items: BatchItem[]; pasos: string[]; minContigo: number; minSolo: number; destino: string }; compra: ShoppingItem[]; plantas: number; avisos: string[] }
  export function planMenu(i: { weekStart: string; days: DayInfo[]; prefs: DietPrefs; targets: { proteinG: number; kcal: number | null }; history: MenuPlan[]; seed: string }): MenuPlan;
  export function allowedRecipes(prefs: DietPrefs): Recipe[]; // exclusiones tras la sustitución sin lactosa; variaciones filtradas
  export function proteinTarget(weightKg: number): number;   // 1,8 g/kg, redondeado a 5
  export function kcalTarget(bmr: number | null, activeAvg: number | null): number | null; // (bmr*1,1 + activo)*1,1, redondeado a 50
  export function buildShopping(days: MenuDay[], prefs: DietPrefs): ShoppingItem[];
  export function countPlants(days: MenuDay[], prefs: DietPrefs): number;
  ```
- **Generador determinista:** un PRNG con semilla (p. ej. mulberry32 sobre un hash de `seed`). Misma entrada, misma salida.
- **`batch.destino`:** por ejemplo «L, M, X → nevera · J, V → congelador».
- **`batch.pasos`:** una regla simple. Primero lo de horno (más `minSolo`), luego robot y por último el reparto en tuppers con las variaciones.

- [ ] **Step 1:** Tests que deben fallar, con una semana inventada (L–V trabajo con `earlyBox` L, M, J; S–D libres):
  - **Determinismo:** misma semilla → mismo plan; otra semilla → bases distintas en al menos un caso de 10.
  - **Comidas:** lunes con `earlyBox` tiene `pre` y `batido`; martes sin él no tiene `pre`. Todos los días tienen `media_manana`, `comida`, `merienda` y `cena`.
  - **Origen:** comida L/M/X `nevera`, J/V `congelador` con receta `congelable`, S/D `fresco`. Ningún día `nevera` > miércoles.
  - **Bases:** 2 bases y ninguna está en `history[0]`. No se repite la misma variación en días seguidos.
  - **Tuppers:** con más de 7 tuppers (cirugía), 3 bases.
  - **Exclusiones:**
    - `exclusiones: ['cerdo']` → ningún ingrediente de comida, variación ni compra lleva `cerdo`;
    - con una variación que lleva `frutos_secos` y `exclusiones: ['frutos_secos']`, esa variación no aparece aunque la base sí.
  - **Sin lactosa:** `sinLactosa: true` → la compra no tiene ingredientes `lactosa` y sí sus `sinLactosaAlt`.
  - **Pescado:**
    - `pescadoCadaSemanas: 2` y sin pescado en `history` → exactamente una cena de pescado;
    - con pescado en `history[0]` → ninguna;
    - con `0` → ninguna;
    - nunca en `comida` ni en un día de cirugía.
  - **Cirugía:**
    - martes `cirugia_d1` y miércoles `cirugia_seguimiento` → comida y cena `congelador` en ambos, y 3 `guardia` el martes;
    - congreso el jueves → comida `fuera`.
  - **Capacidad:** con `congeladorTuppers: 2` y cirugía, `avisos` contiene «No caben N tuppers en el congelador» con el N correcto, y no lanza error.
  - **Sin días de trabajo:** semana de vacaciones → `batch.items` vacío y sin tuppers.
  - **Raciones:** `proteinTarget(80)` → 145; factor de comida en [0,7, 1,6]; `kcalTarget(null, 500)` → `null`; con `kcal: null` no hay `hidratoFactor` ≠ 1.
  - **Plantas:** `countPlants` cuenta ingredientes `planta` distintos (con un caso inventado de 3).
  - **Compra:** suma cantidades del mismo ingrediente entre días; `label` redondeado a envase si existe (p. ej. «2 bolsas»).
- [ ] **Step 2:** `npx vitest run supabase/functions/_shared/domain/menuPlan.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Mismo comando. Expected: PASS.
- [ ] **Step 5:** Commit `feat(nutricion): generador del menú semanal con batch, raciones y compra`.

### Task 4: Dominio — `swapRecipe`

**Files:** Modify `menuPlan.ts` y `menuPlan.test.ts`.

**Interfaces:**
- Produces: `swapRecipe(plan: MenuPlan, target: { kind: 'base'; recipeId: string } | { kind: 'cena'; day: string }, seed: string): MenuPlan`.
  - Usa solo `plan.inputs`, sin historia externa.
  - **Base:** otra base válida que no esté ya en la semana ni en `inputs.prevBases`, con `congelable` si sustituye tuppers de congelador. Mantiene días y tuppers. Recalcula variaciones, compra, batch y plantas.
  - **Cena:** otra cena válida que no esté ya en la semana. Si la cena era de pescado, la nueva también lo es; si no, la nueva no lo es.
  - Sin candidatas, devuelve el plan igual.

- [ ] **Step 1:** Tests que deben fallar:
  - cambiar una base da otra id, los mismos días y tuppers, y una compra que ya no contiene los ingredientes exclusivos de la base vieja;
  - cambiar la cena de pescado mantiene pescado; cambiar otra cena no añade pescado;
  - respeta `inputs.prefs.exclusiones`;
  - sin candidatas (catálogo filtrado por exclusiones que dejan una sola) → el plan igual.
- [ ] **Step 2:** Ejecutar. Expected: FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Ejecutar. Expected: PASS.
- [ ] **Step 5:** Commit `feat(nutricion): cambiar una base o una cena`.

### Task 5: Avisos, `generate-week` y Ajustes

**Files:**
- Modify `supabase/functions/_shared/domain/notifications.ts` (+ test)
- Modify `planWeek.ts` (+ test)
- Modify `supabase/functions/generate-week/index.ts`
- Modify `src/ajustes/AjustesScreen.tsx` (+ test)
- Modify `src/demo/demoDeps.ts`
- Modify `src/sw.ts` (abrir `data.url` al tocar el aviso, si no lo hace ya)

**Interfaces:**
- Consumes: Task 3 (`planMenu`, `DayInfo`, `DietPrefs`, `proteinTarget`, `kcalTarget`, `MenuPlan`).
- Produces:
  - `NotifKind` gana `'descongelar'`; se quita el `push('batch', …)` fijo del domingo en `planDay`;
  - `menuNotifications(plan: MenuPlan, recipesName: (id: string) => string): PlannedNotification[]` en `planWeek.ts`:
    - el `batch` del domingo anterior a `plan.weekStart` a las 10:00, solo si hay `batch.items`;
    - un `descongelar` a las 21:00 de la víspera de cada día con una comida `congelador`, con el nombre de esa receta;
  - `dayInfos(days: string[], acts: Activity[], contexts): DayInfo[]` en `menuPlan.ts` o `planWeek.ts`, reutilizando `classifyDay`. `earlyBox` = `crossfit`/`cf_equipo` no opcional con `start < '09:00'`;
  - **`generate-week`:**
    - lee los `meal_plan` de las 2 semanas anteriores, `health_daily` de 14 días (`weight_kg`, `active_kcal`, `steps`) y el perfil;
    - llama a `planMenu` con `seed = weekStart` y hace upsert de `meal_plan`;
    - borra los `shopping_check` cuyo `ingredient_id` ya no está en `plan.compra`;
    - borra los `batch`/`descongelar` pendientes desde el domingo anterior a las 00:00 hasta el fin de la ventana;
    - inserta los `menuNotifications` futuros, filtrando los `disabled`;
    - responde `{ count, menu: true }`;
  - **Ajustes** (`Settings.rules.diet?: Partial<DietPrefs>`), tarjeta «Comida»:
    - chips de `DIET_TAGS` (alimentos excluidos);
    - interruptor «Sin lactosa»;
    - selector «Pescado como mucho cada» (1 semana / 2 semanas / 3 semanas / Nunca);
    - números «Tuppers en la nevera» (1–10) y «Tuppers en el congelador» (0–15);
  - `NOTIF_LABELS` gana `{ kind: 'descongelar', label: 'Pasar tupper al frigorífico' }`.

- [ ] **Step 1:** Tests que deben fallar:
  - `planDay` de un domingo ya no pone `batch`;
  - `menuNotifications` con un plan de la semana `2026-12-14`:
    - un `batch` el `2026-12-13` 10:00 (UTC de Madrid) con título `Batch cooking · ~…` y `data.url === '#/comida'`;
    - un `descongelar` el `2026-12-16` 21:00 por la comida del jueves, con el cuerpo exacto;
    - sin `batch.items`, ningún `batch`;
  - `dayInfos`: CrossFit 07:00 → `earlyBox`; Fuerza 19:00 → no;
  - **Ajustes:**
    - marcar el chip de una etiqueta guarda `rules.diet.exclusiones`;
    - «Pescado como mucho cada» → «Nunca» guarda `pescadoCadaSemanas: 0`;
    - aparece el interruptor «Pasar tupper al frigorífico».
- [ ] **Step 2:** Ejecutar los tests tocados. Expected: FAIL.
- [ ] **Step 3:** Implementar. En `generate-week`, la kcal usa `bmrKcal` con edad = año actual − `birth_year`; `activeAvg` = media de `active_kcal > 0` de 14 días, o, si no hay, la estimación por pasos de `dailyEnergy`. El peso, de `weightTrend` o de `fallback_weight_kg`.
- [ ] **Step 4:** Tests + `npx tsc -b`. Expected: PASS y sin errores. Revisar a mano que `generate-week` importa solo de `_shared` (Deno).
- [ ] **Step 5:** Commit `feat(nutricion): menú en Generar semana, avisos de batch y descongelar, preferencias en Ajustes`.

### Task 6: Datos — `comidaRepo`

**Files:**
- Create `src/data/comidaRepo.ts` (+ test)
- Modify `src/data/liveDeps.ts`, `src/demo/demoDeps.ts`, `src/data/weekRepo.ts` (tipo `{ count; menu? }`)

**Interfaces:**
- Consumes: Tasks 1, 3 y 4.
- Produces:
  - `interface ComidaData { weekStart: string; plan: MenuPlan | null; checked: string[] }`;
  - `loadComida(weekStart: string, db?: DbPort): Promise<ComidaData>`. Lee `meal_plan` y `shopping_check`; si va bien, guarda en idb-keyval `comida:<weekStart>`; si falla, devuelve la caché o relanza el error si no hay;
  - `savePlan(weekStart: string, plan: MenuPlan, db?): Promise<string[]>`. Upsert `meal_plan` (`onConflict 'user_id,week_start'`), borra los checks que ya no están en `plan.compra` y devuelve los checks que quedan;
  - `toggleCheck(weekStart: string, ingredientId: string, on: boolean, db?): Promise<void>`;
  - `ComidaDeps = { load(ws): Promise<ComidaData>; savePlan(ws, plan): Promise<string[]>; toggleCheck(ws, id, on): Promise<void> }`, en `liveDeps` (`comida`) y en `demoDeps`. La demo genera en memoria con `planMenu` y una semana inventada.

- [ ] **Step 1:** Tests que deben fallar (DbPort falso, fake-indexeddb):
  - `loadComida` sin fila → `plan: null`;
  - con fila y checks → los devuelve;
  - si el DbPort falla después de una carga buena → devuelve la caché;
  - si falla sin caché → relanza;
  - `savePlan` conserva un check cuyo ingrediente sigue y borra otro que ya no está;
  - `toggleCheck(false)` borra la fila.
- [ ] **Step 2:** Ejecutar. Expected: FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Ejecutar. Expected: PASS.
- [ ] **Step 5:** Commit `feat(nutricion): repositorio del menú con caché sin conexión`.

### Task 7: Pestaña Comida

**Files:**
- Create in `src/comida/`: `ComidaScreen.tsx` (+ test), `MenuView.tsx`, `RecipesView.tsx`, `ShoppingView.tsx`, `RecipeSheet.tsx`, `comida.css`
- Modify `src/app/TabBar.tsx` (`'despensa'` → `'comida'`, etiqueta «Comida», icono `ShoppingBasket`), `src/app/App.tsx` (`Screens.comida`, `case 'comida'`; `#/despensa` redirige a `#/comida`), `src/app/App.test.tsx`, `src/main.tsx`
- Modify `README.md` (sección «Comida»)

**Interfaces:**
- Consumes: Tasks 2, 3, 4 y 6. `Sheet` de `src/cuerpo/Sheet.tsx`.
- Produces: `ComidaScreen({ deps, today? })`.

- [ ] **Step 1:** Tests que deben fallar (Testing Library, plan generado con `planMenu` y una semana inventada):
  - **Sin plan:** «Aún no hay menú para esta semana. Pulsa Generar semana en Semana.»
  - **Segmentos:** «Menú · Recetas · Compra»; Menú por defecto.
  - **Menú:**
    - un bloque por día con la comida y su origen («nevera» o «congelador»);
    - «N plantas distintas esta semana · objetivo 30»;
    - por día, «~N g proteína · ~N kcal» (sin kcal si `inputs.targets.kcal` es `null`, con «Completa sexo, altura y año de nacimiento para ajustar calorías» una vez arriba);
    - tocar una receta abre la hoja con sus ingredientes escalados y pasos.
  - **Cambiar cena:** tocar «Cambiar» en una cena llama a `savePlan` con otra cena ese día. Un fallo muestra «No se guardó: …» y deja el plan anterior.
  - **Recetas:**
    - muestra las bases con sus tuppers, `batch.destino` y los pasos;
    - «Cambiar» en una base llama a `savePlan`;
    - debajo, las cenas y las comidas frescas.
  - **Compra:** agrupada por secciones; marcar una casilla llama a `toggleCheck(ws, id, true)`.
  - **Avisos del plan:** si `plan.avisos` no está vacío, se muestran arriba.
  - **TabBar:** muestra «Comida» y no «Despensa».
- [ ] **Step 2:** `npx vitest run src/comida src/app`. Expected: FAIL.
- [ ] **Step 3:** Implementar con `.card`, `.btn`, `.chip`, `Sheet`. La semana mostrada es la de hoy (`weekStartOf(today)`), con flechas a la siguiente y a la anterior.
- [ ] **Step 4:** Ejecutar. Expected: PASS.
- [ ] **Step 5:** Commit `feat(nutricion): pestaña Comida con menú, recetas y compra`.

### Task 8: Hoy y Semana

**Files:**
- Modify `src/data/hoyRepo.ts` (`HoyRaw.menu?: MenuPlan | null`; lo lee `loadHoyRaw`)
- Modify `src/hoy/HoyScreen.tsx` (+ test) y `src/hoy/HoyContainer.tsx`
- Modify `src/semana/SemanaScreen.tsx` (+ test)

**Interfaces:**
- Consumes: Task 3 (`MenuPlan`), Task 7 (`RecipeSheet`).
- Produces:
  - `HoyData.meals?: { slot: Slot; nombre: string; origen: Origen; recipeId?: string; variationId?: string; factor: number }[] | null`;
  - `HoyData.thawTonight?: boolean`: mañana hay comida `congelador`. Si mañana es de la semana siguiente, se mira `menu` de esa semana; si no está cargado, `false`.

- [ ] **Step 1:** Tests que deben fallar:
  - **Hoy:**
    - con menú, la tarjeta «Comidas de hoy» lista las comidas con su origen y tocar una abre la receta;
    - sin menú, no hay tarjeta;
    - con `thawTonight`, aparece «Esta noche: pasa el tupper de mañana al frigorífico».
  - **Semana:** al generar con `{ count: 12, menu: true }`, el estado dice «Semana lista · 12 avisos y menú»; con `{ count: 12 }`, el texto actual.
- [ ] **Step 2:** Ejecutar. Expected: FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `npx vitest run`, `npx tsc -b`, `npm run lint` (sin errores nuevos) y `npm run build`. Expected: en verde.
- [ ] **Step 5:** Revisar en el navegador con la demo, a 375 px:
  - las pestañas Comida (Menú, Recetas, Compra);
  - cambiar una cena y una base;
  - marcar la compra;
  - la tarjeta de Hoy.
- [ ] **Step 6:** Commit `feat(nutricion): comidas de hoy y estado del menú en Semana`.

### Cierre

1. Revisión final de la rama completa.
2. Con OK del usuario: `db push`, fusionar en `main` y hacer push.
3. El usuario despliega `generate-week` y pulsa «Generar semana».
4. Al usuario: configurar en Ajustes → Comida sus exclusiones y «Sin lactosa».
