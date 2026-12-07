# Cuerpo · entrega 1 — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** La pestaña Cuerpo con la tendencia de peso, las medidas con cinta, las fotos guardadas solo en el iPhone y el aviso «Medidas y fotos».

**Architecture:**
- **Dominio puro** en `supabase/functions/_shared/domain/`: `bodyTrend.ts` y `bodyMeasure.ts`, y el aviso en `notifications.ts` / `planWeek.ts`.
- **Base de datos:** una tabla `body_measure` con RLS y un trigger que borra los avisos caducados.
- **Datos en la app:** un repositorio `src/data/cuerpoRepo.ts` y un almacén de fotos en IndexedDB (`src/cuerpo/photoStore.ts`).
- **Pantalla:** `src/cuerpo/`.

**Tech Stack:** React + TS (Vite, vitest + Testing Library, fake-indexeddb), Supabase Postgres (pgTAP), Deno edge functions, idb-keyval.

**Spec:** `docs/specs/2026-12-08-cuerpo-entrega-1-design.md`

## Global Constraints

- **Repo público:** ningún dato real; los datos de prueba son inventados.
- **Días:** en Europe/Madrid, formato `yyyy-MM-dd`.
- **Números:** una decimal con coma (`78,4 kg`, `84,0`); las entradas admiten coma.
- **Rangos (cm):**
  - cuello 25–60, hombros 80–160, pecho 60–160, brazo 18–60;
  - cintura 50–160, cadera 60–170, muslo 30–90, gemelo 20–60.
- **Aviso de posible error:** a partir del 8 %. Media móvil: ventana de 7 días con ≥ 3 pesajes. Gráfica: 90 días. Cambio: frente a hace 28 días.
- **Fotos:**
  - store `createStore('habitos-fotos', 'fotos')`, clave `foto:<day>`;
  - lado mayor 1600 px, JPEG 0,85.
- **Aviso «Medidas y fotos»:**
  - `kind` `'medidas'`, sábado 09:00;
  - título «Medidas y fotos», texto «Toca medir con la cinta y hacer las fotos de progreso.»;
  - etiqueta en Ajustes «Medidas y fotos»;
  - intervalo `rules.measureEveryWeeks ∈ {2,3,4}`, por defecto 3.
- **Comandos:**
  - entorno: `export PATH="$HOME/.local/node/bin:$PATH"`;
  - `npx vitest run <ruta>`, `npx tsc -b`, `npm run lint` y `npm run build`.

## Review Focus

1. **Medidas parciales:** una medición con solo algunas zonas. El cambio y el aviso de una zona comparan con su último valor no nulo de un día anterior, no con la fila previa (tests de `previousValues` en la Task 2).
2. **Brazo en otro modo:** un brazo medido en un modo distinto no muestra cambio ni avisa (test en la Task 2).
3. **Peso con huecos:** semanas con menos de 3 pesajes cortan la línea en vez de inventar valores. Sin media de hace 28 días, no se muestra cambio (Task 2).
4. **Foto en una sesión de hoy existente:** solo reemplaza las vistas nuevas (test de `saveSession` en la Task 4).
5. **Aviso caducado:** tras guardar una medida no queda ningún aviso `medidas` pendiente (pgTAP en la Task 1).

---

### Task 1: Base de datos — `body_measure`

**Files:** Create `supabase/migrations/20261215000000_cuerpo.sql`, `supabase/tests/cuerpo.test.sql`.

**Interfaces:**
- Produces: la tabla `public.body_measure`, tal como está en el spec, con:
  - checks de rango por columna;
  - RLS `owner_all` (`using/with check (user_id = auth.uid())`);
  - un trigger `after insert or update` que borra los `scheduled_notification` con `kind = 'medidas'` y `status = 'pending'` del `new.user_id`;
  - la función del trigger `security invoker`.
- `scheduled_notification.kind`: si tiene un check de valores, se amplía para incluir `'medidas'`. Comprobarlo en `20261207000000_fase1.sql`.

- [ ] **Step 1:** Test pgTAP con el estilo de `semanas_futuras.test.sql`. Comprueba:
  - inserta una medición con solo la cintura;
  - rechaza una fila sin ninguna zona;
  - rechaza una cintura de 45 cm (`23514`);
  - unique (user, day): un upsert del mismo día reemplaza;
  - otro usuario no ve la fila (RLS);
  - al insertar se borra un aviso `medidas` pendiente y se conserva uno `agua` pendiente.
- [ ] **Step 2:** RED: ejecutar el test contra producción en una transacción con rollback (`pgtap.sh` sin migración). Expected: error porque la tabla no existe.
- [ ] **Step 3:** Escribir la migración.
- [ ] **Step 4:** GREEN: migración + test juntos en una transacción con rollback. Expected: todo `ok`. El `db push` real se hace al cerrar, con el OK del usuario.
- [ ] **Step 5:** Commit `feat(cuerpo): tabla body_measure con rangos, RLS y aviso caducado`.

### Task 2: Dominio — tendencia de peso y medidas

**Files:**
- Create `supabase/functions/_shared/domain/bodyTrend.ts` (+ `.test.ts`)
- Create `supabase/functions/_shared/domain/bodyMeasure.ts` (+ `.test.ts`)

**Interfaces:**
- Produces (`bodyTrend.ts`):
  - `rollingAvg(days: { day: string; value?: number | null }[], day: string): number | null`. Media de los valores > 0 en [day−6, day]; `null` con menos de 3. Redondeada a 0,1.
  - `weightCard(days: { day: string; weight_kg?: number | null; fat_pct?: number | null }[], today: string): WeightCardData | null`, con `WeightCardData = { avgKg: number; deltaKg: number | null; fatPct: number | null; series: { label: string; value: number | null }[] }`:
    - `avgKg` sale de `weightTrend(days, today)`; si `weightTrend` devuelve `null`, la función devuelve `null`;
    - `deltaKg = avgKg − rollingAvg(peso, today−28)` (redondeado a 0,1), o `null` si esa media no existe;
    - `fatPct = rollingAvg(grasa, today)`;
    - `series`: 90 puntos de today−89 a today, con `label` igual al día y `value` igual a `rollingAvg` del peso.
- Produces (`bodyMeasure.ts`):
  - `type ZoneKey = 'neck'|'shoulders'|'chest'|'arm'|'waist'|'hip'|'thigh'|'calf'`;
  - `ZONES: { key: ZoneKey; col: \`${ZoneKey}_cm\`; label: string; guide: string; min: number; max: number }[]`, en el orden del spec y con los textos de guía literales del spec;
  - `type ArmMode = 'contraido' | 'relajado'`;
  - `interface Measurement { day: string; arm_mode?: ArmMode | null } & Partial<Record<\`${ZoneKey}_cm\`, number | null>>`;
  - `parseCm(text: string): number | null | 'invalid'`. `''` → `null`; acepta coma; redondea a 0,1; no numérico → `'invalid'`;
  - `outOfRange(key: ZoneKey, v: number): boolean`;
  - `previousValues(history: Measurement[], beforeDay: string, armMode: ArmMode | null): Partial<Record<ZoneKey, number>>`. Último valor no nulo por zona con `day < beforeDay`; el brazo solo cuenta si `arm_mode === armMode`;
  - `suspicious(values: Partial<Record<ZoneKey, number>>, prev: Partial<Record<ZoneKey, number>>): { key: ZoneKey; from: number; to: number }[]`. Las zonas con `|to − from| / from > 0,08`.

- [ ] **Step 1:** Tests que deben fallar, con datos inventados:
  - `rollingAvg` con 2 pesajes → `null`; con 3 → la media;
  - `weightCard` sin pesos → `null`;
  - `weightCard`: `avgKg` igual al de `weightTrend`; `deltaKg` `null` sin datos de hace 28 días; `deltaKg` 0,6 con una subida inventada; `series.length === 90` con `null` en los huecos;
  - `parseCm('84,26')` → 84.3; `parseCm('')` → `null`; `parseCm('abc')` → `'invalid'`;
  - `outOfRange('waist', 45)` → true;
  - `previousValues`: zona vacía en la última fila → toma la anterior; excluye el mismo día; brazo con otro modo → no aparece;
  - `suspicious`: 84 → 92 marca la cintura; 84 → 86 no.
- [ ] **Step 2:** `npx vitest run supabase/functions/_shared/domain/bodyTrend.test.ts supabase/functions/_shared/domain/bodyMeasure.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Mismo comando. Expected: PASS.
- [ ] **Step 5:** Commit `feat(cuerpo): tendencia de peso y reglas de medidas`.

### Task 3: Aviso «Medidas y fotos» y Ajustes

**Files:**
- Modify `supabase/functions/_shared/domain/notifications.ts` (+ test)
- Modify `supabase/functions/_shared/domain/planWeek.ts` (+ test)
- Modify `supabase/functions/generate-week/index.ts`
- Modify `src/ajustes/AjustesScreen.tsx` (+ test)
- Modify `src/demo/demoDeps.ts`

**Interfaces:**
- Produces:
  - `NotifKind` gana `'medidas'`;
  - `PlanExtras` gana `measureDue?: boolean`; `planDay` hace `push('medidas', '09:00', …)` si `measureDue`;
  - `WeekInputs` gana `lastMeasureDay?: string | null` y `measureEveryWeeks?: number`;
  - `measureDueOn(day: string, lastMeasureDay: string | null | undefined, everyWeeks = 3): boolean`, exportada desde `planWeek.ts`. Es `true` si el día es sábado (`weekdayOf === 6`) y no hay medida o han pasado `≥ everyWeeks × 7` días;
  - `Settings.rules` en Ajustes gana `measureEveryWeeks?: 2|3|4` y `armMode?: ArmMode`.

- [ ] **Step 1:** Tests que deben fallar:
  - `measureDueOn('2026-12-12', null)` → true;
  - `measureDueOn('2026-12-12', '2026-11-21')` → true (21 días);
  - `measureDueOn('2026-12-12', '2026-11-28')` → false;
  - `measureDueOn('2026-12-11', null)` → false (viernes);
  - `measureDueOn('2026-12-12', '2026-11-28', 2)` → true;
  - `planWeek` con `lastMeasureDay: null` pone un `medidas` a las 09:00 del sábado con el título y el texto exactos;
  - `planDay` con `disabled: ['medidas']` no lo pone;
  - **Ajustes:** aparece el interruptor «Medidas y fotos»; el selector «Medidas cada» con opciones 2, 3 y 4 semanas (valor 3 por defecto) guarda `rules.measureEveryWeeks`; el selector «Brazo» (Contraído / Relajado) guarda `rules.armMode`.
- [ ] **Step 2:** Ejecutar los tests tocados. Expected: FAIL.
- [ ] **Step 3:** Implementar:
  - en `generate-week`, leer `body_measure` (`select day … order day desc limit 1`) y `rules.measureEveryWeeks`, y pasarlos a `planWeek`;
  - en Ajustes, poner los dos selectores dentro de la tarjeta Avisos, bajo los interruptores.
- [ ] **Step 4:** Ejecutar los tests y `npx tsc -b`. Expected: PASS y sin errores.
- [ ] **Step 5:** Commit `feat(cuerpo): aviso «Medidas y fotos» con intervalo en Ajustes`.

### Task 4: Datos — repositorio y almacén de fotos

**Files:**
- Create `src/data/cuerpoRepo.ts` (+ test)
- Create `src/cuerpo/photoStore.ts` (+ test con fake-indexeddb, ya configurado como en `offlineQueue.test.ts`)

**Interfaces:**
- Produces:
  - `interface CuerpoData { health: { day: string; weight_kg?: number | null; fat_pct?: number | null }[]; measures: Measurement[]; armMode: ArmMode | null }`;
  - `loadCuerpo(today: string, db?: DbPort): Promise<CuerpoData>`. Lee `health_daily` desde today−120, todo `body_measure` ordenado por día y `settings.rules.armMode`;
  - `saveMeasure(m: Measurement, db?: DbPort): Promise<void>`. Hace upsert con `onConflict` `'user_id,day'` y la **fila completa**: las 8 columnas, con `null` en las vacías;
  - `saveArmMode(mode: ArmMode, db?: DbPort): Promise<void>`. Lee settings y hace upsert de `rules` fusionado;
  - `type View = 'front' | 'side' | 'back'`; `interface PhotoSession { day: string; front?: Blob; side?: Blob; back?: Blob }`;
  - `listSessions(): Promise<PhotoSession[]>`, ordenadas por día ascendente;
  - `saveSession(day: string, views: Partial<Record<View, Blob>>): Promise<void>`, que fusiona con la sesión existente de ese día;
  - `deleteSession(day: string): Promise<void>`;
  - `resizeImage(file: Blob, max = 1600, quality = 0.85): Promise<Blob>`, con canvas. No se prueba en jsdom, porque jsdom no tiene canvas real; se revisa en el navegador;
  - `requestPersist(): Promise<void>`, que llama a `navigator.storage?.persist?.()` sin fallar.
- `CuerpoDeps` (para la pantalla): `{ load(today): Promise<CuerpoData>; saveMeasure(m): Promise<void>; saveArmMode(mode): Promise<void> }`, conectado en `liveDeps` y en `demoDeps` (en memoria, con 90 días de peso inventado y dos mediciones inventadas).

- [ ] **Step 1:** Tests que deben fallar:
  - `saveMeasure` manda las 8 columnas con `null` en las vacías y `onConflict` `'user_id,day'`;
  - `loadCuerpo` devuelve el `armMode` de settings y las medidas ordenadas;
  - `saveSession` dos veces el mismo día (primero `front`, luego `side`) deja las dos vistas;
  - `deleteSession` la quita;
  - `listSessions` viene ordenada.
- [ ] **Step 2:** Ejecutar. Expected: FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Ejecutar. Expected: PASS.
- [ ] **Step 5:** Commit `feat(cuerpo): repositorio de medidas y fotos en el iPhone`.

### Task 5: Pantalla Cuerpo

**Files:**
- Create in `src/cuerpo/`: `CuerpoScreen.tsx` (+ test), `WeightCard.tsx`, `MeasuresCard.tsx`, `MeasureSheet.tsx`, `PhotosCard.tsx`, `PhotoSheet.tsx`, `CompareSheet.tsx`, `cuerpo.css`
- Modify `src/app/App.tsx` (`Screens.cuerpo`), `src/main.tsx`
- Modify `README.md` (sección de Cuerpo) y `docs/atajo-salud.md` si hace falta un recordatorio del peso.

**Interfaces:**
- Consumes: Tasks 2 y 4.
- Produces: `CuerpoScreen({ deps, photos?, today? })`, con `photos` como el almacén de la Task 4 (inyectable en tests).

- [ ] **Step 1:** Tests que deben fallar (Testing Library, con deps falsos):
  - **Peso:**
    - con datos, muestra «78,4 kg» y «▲ 0,6 kg en 4 semanas»;
    - sin pesos, muestra «Aún no llega tu peso desde Salud.» y no hay gráfica;
    - con grasa, muestra «Grasa 18,0 % · orientativo» (formato de una decimal).
  - **Medidas:**
    - sin medidas, «Medidas · aún sin medir»;
    - con medidas, «Cintura 84,0» y «▼ 1,0».
  - **Hoja de medidas:**
    - sin `armMode`, pide elegir Contraído o Relajado;
    - con cintura 45, error de rango y `saveMeasure` no se llama;
    - con cintura 92 frente a 84, muestra «¿Seguro? Cintura pasa de 84,0 a 92,0 cm.»; «Guardar igualmente» guarda;
    - una fecha ya medida rellena el formulario;
    - un fallo de `saveMeasure` muestra el error y conserva lo escrito.
  - **Fotos:**
    - con 0 sesiones, «Fotos · aún no hay» y sin «Comparar»;
    - con 2 sesiones, aparece «Comparar» con dos fechas y «Sin foto» en una vista vacía;
    - borrar pide confirmación con el texto exacto «Se borrarán del iPhone y no se pueden recuperar.»;
    - el pie «Las fotos se guardan solo en este iPhone. Si borras la app, se pierden.» siempre está.
- [ ] **Step 2:** `npx vitest run src/cuerpo`. Expected: FAIL.
- [ ] **Step 3:** Implementar con las clases existentes (`.card`, `.btn`, `.chip`, hojas como `DetailSheet`) y `LineChart` para la serie. Conectar `#/cuerpo` en App y en main (live y demo).
- [ ] **Step 4:** `npx vitest run`, `npx tsc -b`, `npm run lint` (sin errores nuevos) y `npm run build`. Expected: en verde.
- [ ] **Step 5:** Revisar en el navegador con la demo, a 375 px:
  - las tres tarjetas;
  - guardar medidas;
  - hacer fotos con un archivo, comparar y borrar.
- [ ] **Step 6:** Commit `feat(cuerpo): pantalla con peso, medidas y fotos`.

### Cierre

1. Revisión final de la rama completa.
2. Con OK del usuario: `db push`, fusionar en `main` y hacer push.
3. El usuario despliega `generate-week`.
