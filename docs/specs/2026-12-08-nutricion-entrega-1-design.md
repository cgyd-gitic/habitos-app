# Nutrición · entrega 1: menú semanal con batch del domingo — diseño

## Intención y porqué

La app ya planifica la semana, pero no dice **qué comer**. Los avisos de «Batch cooking» del domingo y los de comida en las cirugías existen y van vacíos. El diseño general (§7.7) pide un menú de solo planificación, sin registrar lo que se come. Cada semana se generaría con «Generar semana».

El usuario quiere:
- **Pocas bases que se repiten, con variación por encima.** La misma base cambia de salsa o especias; nada de platos nuevos cada semana.
- **Recetas fáciles que optimicen el tiempo.** Le gusta cocinar, pero necesita aprovechar el tiempo.
- **Verdura siempre congelada,** comprada en bolsa.
- **Que quepa en una nevera combi pequeña** (unos 170 L de nevera y 3 cajones de congelador).
- **Cena fresca y rápida.** El batch es solo para la comida.

## Objetivos

1. **Menú de la semana:** cada día, sus comidas según la estructura de §7.7 y las actividades del día.
2. **Una sola sesión de batch el domingo:** 2 bases con variaciones. Los tuppers de lunes a miércoles van a la nevera y los de jueves y viernes al congelador.
3. **Recetario propio** en el código: bases de batch con variaciones, cenas rápidas y tentempiés. Cada receta lleva ingredientes con cantidades, tiempo «contigo» y tiempo «solo», y pasos para robot, horno o air fryer.
4. **Raciones ajustadas** al objetivo de proteína y a un superávit moderado.
5. **Lista de la compra** agregada de la semana, agrupada por secciones, con casillas.
6. **Avisos:** el de batch del domingo con lo que toca cocinar, y uno nuevo, «Pasa el tupper al frigorífico», la víspera de cada tupper congelado.
7. **Hoy:** tarjeta «Comidas de hoy».
8. **Ajustes:** alimentos excluidos, sin lactosa y frecuencia máxima de pescado.

## No objetivos (entregas futuras)

- La despensa con stock y el historial de consumo (§7.6). La lista de esta entrega no resta lo que ya hay en casa.
- «Comí fuera» y la foto del plato.
- La revisión automática de raciones por evolución del peso (0,25–0,5 %/sem). Necesita 2–3 semanas de báscula.
- Recetas o variaciones generadas por IA (el botón «Otra variación»).
- El reajuste del menú al cambiar la semana a mitad (mini-lista extra de §7.2). Basta con volver a pulsar «Generar semana».
- Registrar lo que se come o contar calorías ingeridas.
- Varias personas (el batch es para el usuario solo).

## Anti-objetivos

- **Que un alimento excluido llegue al menú,** también dentro de salsas, mezclas o latas. La exclusión es una regla de código sobre etiquetas de ingrediente, no una sugerencia.
- **Pescado en el tupper del trabajo,** o más a menudo de lo configurado.
- **Más tuppers en la nevera de los que caben,** o tuppers de más de 3 días.
- **Recetas que pidan lavar o picar verdura fresca.** La verdura entra congelada.
- **Un menú que no se pueda tocar.** Si una base no apetece, se cambia con un toque. Sin esto, la app acaba sin usarse.
- **Números con falsa precisión:** proteína y kcal se muestran redondeadas y como orientación.

## Restricciones

- **Repo público:**
  - ni datos de salud ni restricciones personales del usuario en el código, los tests o este documento;
  - las exclusiones viven en `settings.rules` (base de datos);
  - el código solo conoce etiquetas genéricas de ingrediente (`pescado`, `lactosa`, `atun`, `cerdo`, `frutos_secos`…);
  - los tests usan exclusiones inventadas.
- **Zona horaria:** Europe/Madrid. La semana va de lunes a domingo, como `week_plan`.
- **Estilo:** el de la app (`.card`, `.btn`, `.chip`, hojas `Sheet` de Cuerpo). Las recetas se abren en una hoja.
- **Sin conexión:** el menú de la semana y las recetas se leen sin red, guardados igual que Hoy y Semana. Cambiar una base y marcar la compra requieren conexión.
- **Aparatos:** robot de cocina Cecotec, horno y air fryer pequeña. Los lotes de air fryer deben caber en una cesta de unos 3–4 L.

## Enfoques

**Elegido por el usuario: A. Recetario propio con rotación por reglas.** El catálogo está en el código y el generador es determinista: elige bases, reparte variaciones y escala raciones. Encaja con «misma base, variaciones», garantiza las exclusiones por regla y da cantidades exactas para la compra y la futura despensa. No tiene coste por semana y funciona sin conexión. Contra: la variedad está limitada al catálogo.

**Descartado: B. Menú generado por IA cada semana.** Cada semana sería una sorpresa, justo lo contrario de lo pedido. Una exclusión dependería del modelo, y las cantidades y la compra saldrían menos fiables. Además, cuesta por semana.

**Aplazado: C. Híbrido.** Sería A más un botón «Otra variación» con IA validada contra las exclusiones. Queda para una entrega futura.

## Lo decidido

### Calendario del batch *(llamada del diseñador)*

- El menú de la semana W (lunes a domingo) se cocina el **domingo anterior a W**. La semana se planifica el sábado (§7.1); la compra, el sábado o el domingo por la mañana.
- Al generar W se escriben, si aún están en el futuro:
  - el aviso «Batch cooking» de ese domingo;
  - el aviso «descongelar» del domingo por la noche, si el lunes llevara tupper congelado.
- Estos avisos quedan fuera de la ventana normal de W (`deleteWindow`). Por eso, antes de insertarlos se borran los pendientes de tipo `batch` y `descongelar` desde el domingo anterior a W a las 00:00.
- Se quita el aviso «batch» fijo que hoy pone `planDay` el domingo final de cada semana. Ahora lo crea el menú de la semana siguiente.
- Si se genera después de las 10:00 del domingo, o ya en la semana, el menú se genera igual y el aviso de batch no se crea porque ya pasó. El menú no cambia: el usuario se adapta.

### Organización de la semana (decisión con el usuario)

- **Comida (lunes a viernes no libres):** tupper de batch.
  - Se cocina el domingo.
  - Lunes, martes y miércoles: nevera.
  - Jueves y viernes: congelador, solo con recetas marcadas `congelable`.
  - Capacidad por defecto: **4 tuppers en nevera** y **6 en congelador**, ajustables en Ajustes.
- **Cena:** fresca y rápida, de **20 min contigo como máximo**. Huevos, salteado de verdura congelada con una proteína rápida, o pescado en papillote o air fryer cuando toque.
- **Media mañana, merienda y pre-entreno:** tentempiés sin cocinar.
- **Batido post-entreno** (proteína + avena): si ese día hay CrossFit o CF equipo antes de las 09:00, hay pre-entreno ligero y batido después. Si no, no hay pre-entreno y el batido es el desayuno.
- **Sábado, domingo, festivo y vacaciones:** la comida también es fresca y rápida, de 30 min como máximo.
- **Cirugía:**
  - el día 1 y los de seguimiento, la comida **y la cena** son tuppers de batch;
  - el día 1 lleva además **3 snacks de guardia** sin cocinar y que no necesitan nevera;
  - los tuppers extra salen de la misma sesión del domingo y van al congelador, como los de jueves y viernes.
- **Congreso:** sin tupper; la comida es «fuera».

### Recetario (`supabase/functions/_shared/domain/recipes.ts`)

Es un catálogo TypeScript, como `strengthCatalog.ts`. Tiene:
- **ingredientes:** id, nombre, sección de compra, unidad (`g` o `ud`), kcal y proteína por 100 g o por unidad, etiquetas (`pescado`, `lactosa`, `atun`, `planta`…) y si es congelado;
- **recetas:** id, nombre, tipo (`base` | `cena` | `comida_finde` | `snack` | `batido` | `pre`), raciones base, ingredientes con cantidad por ración, `minContigo`, `minSolo`, aparato principal, pasos cortos (5–8 líneas), `congelable`, `olorBajo` (para el pescado) y `apto_tupper`.

Las **bases** llevan 2–4 **variaciones**: salsa o especiado que se añade al repartir en tuppers, con sus ingredientes extra. Por ejemplo, la base de pollo y arroz tiene curry suave, teriyaki y pimentón con limón.

Tamaño inicial orientativo:
- 12 bases de batch, unas 40 variaciones;
- 15 cenas rápidas, de las que 3 son de pescado de olor bajo;
- 6 comidas de fin de semana;
- 10 tentempiés, de los que 3 sirven de snack de guardia;
- el batido y 3 pre-entrenos.

Reglas que comprueban los tests del catálogo:
- ninguna receta pide verdura fresca para picar (la verdura lleva la etiqueta `congelado`);
- toda base con `congelable: false` declara su motivo;
- ninguna receta con `pescado` es `apto_tupper`;
- todos los ingredientes referenciados existen.

### Generador (`supabase/functions/_shared/domain/menuPlan.ts`)

```ts
planMenu(input: {
  weekStart: string; days: DayInfo[];          // tipo de día, actividades (entreno temprano, cirugía, congreso)
  prefs: DietPrefs;                            // exclusiones, sinLactosa, pescadoCadaSemanas, capacidad nevera/congelador
  targets: { proteinG: number; kcal: number }; // por día
  history: MenuPlan[];                         // menús de las 2 semanas anteriores
  seed: string;                                // weekStart → determinista
}): MenuPlan
```

**Exclusiones.** Se descarta toda receta o variación con un ingrediente cuya etiqueta esté en `prefs.exclusiones`. **Sin lactosa** *(llamada del diseñador)*:
- cada ingrediente con la etiqueta `lactosa` declara en el catálogo `sinLactosaAlt`, la id de su versión sin lactosa;
- con `sinLactosa`, el generador **sustituye** el ingrediente por esa versión, y la compra lista solo la versión sin lactosa;
- si un ingrediente `lactosa` no tiene alternativa, la receta se descarta;
- un test del catálogo exige que todo ingrediente `lactosa` tenga `sinLactosaAlt`.

Las exclusiones del usuario se aplican después de la sustitución.

**Bases.**
- Se eligen **2 bases** para la semana (3 si los tuppers pasan de 7 por cirugía).
- No se repite ninguna base de la semana anterior.
- Si hay tuppers de congelador, al menos una base debe ser `congelable`.
- Las variaciones se reparten para que **no se repita la misma variación en días seguidos**.

**Capacidad.**
- Los tuppers de nevera no pueden superar la capacidad de nevera.
- Ningún tupper de nevera se come más de 3 días después del domingo, así que el jueves y lo posterior van congelados.
- Si los congelados superan la capacidad de congelador, el menú lo avisa («No caben N tuppers en el congelador») en vez de fallar.

**Pescado.**
- **Se incluye cuando toca** (decisión del usuario): si en las `pescadoCadaSemanas` − 1 semanas anteriores no hubo pescado, la semana lleva **exactamente una** cena de pescado, en un día fresco y no de cirugía. Con `pescadoCadaSemanas = 1`, una cada semana.
- Si no toca, ninguna.
- Solo recetas `olorBajo` y nunca en tupper.
- Con `pescadoCadaSemanas = 0`, no hay pescado.

**Variedad intestinal.** Se cuenta el número de plantas distintas de la semana (ingredientes con la etiqueta `planta`). Entre candidatas equivalentes, se prefiere la que suma plantas nuevas. Se muestra como «N plantas distintas esta semana · objetivo 30» (orientativo).

**Raciones.**
- **Un solo objetivo para toda la semana** *(llamada del diseñador)*. Los tuppers se cocinan una vez y se comen en días distintos, así que no se escalan por día. La tarjeta de cada día muestra la estimación de lo planificado, no un objetivo diario distinto.
- **Proteína diaria:** `1,8 g/kg × peso`, redondeado a 5 g. El peso es la media de 7 días de `weightTrend` o, si no hay, el peso de Ajustes.
- **Reparto aproximado:** batido 30 g, comida 40 %, cena 35 % y el resto en tentempiés.
- **Escalado de la ración** de comida y cena: se escala la cantidad del ingrediente proteico principal (marcado `principal: true`) hasta acercarse al objetivo de esa comida, redondeando a 10 g o media unidad. Límites: entre 0,7× y 1,6× de la ración base.
- **Kcal objetivo:** basal × 1,1 + la media de energía activa de Salud de los últimos 14 días (o, si no hay, la estimación por pasos de `dailyEnergy`), **+ 10 %** de superávit. Los hidratos de la comida (arroz, pasta, patata) se escalan dentro de 0,7×–1,5× para acercarse.
- **Sin sexo, altura o edad en Ajustes:** solo se escala por proteína y se muestra «Completa sexo, altura y año de nacimiento para ajustar calorías».

**Salida `MenuPlan`:**
- por día, las comidas (`pre` | `batido` | `media_manana` | `comida` | `merienda` | `cena` | `guardia`), cada una con `recipeId`, `variationId?`, `factor`, `origen` (`nevera` | `congelador` | `fresco` | `sin_cocinar` | `fuera`), proteína y kcal estimadas;
- `batch`: bases, variaciones y número de tuppers de cada una, con orden de pasos en paralelo y tiempo total contigo y solo;
- `compra`: la lista agregada;
- `plantas`: el recuento de plantas distintas;
- `avisos`: lo que no cabe o falta.

### Cambiar una base o una cena

- Un toque en «Cambiar» sobre una base o una cena del menú elige otra candidata válida con las mismas reglas. Para una base, mantiene el número de tuppers y el reparto nevera/congelador.
- Se recalculan la compra y el batch, y se guarda.
- La lógica es la misma función del dominio, ejecutada en el cliente (`swapRecipe(plan, slot, …)`).
- **Entradas en el plan** *(llamada del diseñador)*: `planMenu` guarda dentro de `plan` (`plan.inputs`) las preferencias, los objetivos, las bases de las 2 semanas anteriores y la fecha de la última cena de pescado. Así, `swapRecipe` aplica exactamente las mismas reglas sin consultar la historia ni la salud.
- `plan` lleva `version: 1` para poder migrar el formato.
- **Si ya se marcó compra:** cambiar una base vuelve a calcular la lista. Lo ya marcado se mantiene si el ingrediente sigue en la lista.

### Datos

- **Tabla `meal_plan`:** `(id, user_id, week_start date, plan jsonb, generated_at, unique(user_id, week_start))`, con RLS de dueño, como el resto.
- **Tabla `shopping_check`:** `(user_id, week_start, ingredient_id, checked_at)` para las casillas de la compra. *(Llamada del diseñador: tabla aparte para no reescribir el plan al marcar.)*
- **`settings.rules.diet`:** `{ exclusiones: string[]; sinLactosa: boolean; pescadoCadaSemanas: 0 | 1 | 2 | 3; neveraTuppers: number; congeladorTuppers: number }`, con valores por defecto `[]`, `false`, `2`, `4` y `6`.

### Generar semana

- `generate-week` lee además:
  - los `meal_plan` de las 2 semanas anteriores;
  - la salud de los últimos 14 días (peso y energía activa);
  - el perfil de Ajustes.
- Llama a `planMenu` y hace upsert de `meal_plan`. Si el menú ya existía y tenía cambios manuales, **se rehace**: el botón ya dice «Generar semana», y los cambios a mano se pierden. *(Llamada del diseñador; alternativa: conservar las bases cambiadas.)*
- Las casillas de la compra (`shopping_check`) se **conservan** si el ingrediente sigue en la nueva lista, y se borran las demás. *(Llamada del diseñador.)*
- La respuesta añade `menu: true` y el aviso de la pantalla Semana dice «Avisos y menú listos».

### Avisos

- **«Batch cooking»** (domingo 10:00, ya existe), con texto nuevo:
  - título: «Batch cooking · ~1 h 20 min (40 contigo)»;
  - cuerpo: «Pollo y arroz (3 tuppers) + albóndigas al horno (2 tuppers)»;
  - `data.url` a `#/comida` para que el aviso abra el menú.
- **Tipo nuevo** `'descongelar'`: «Pasa el tupper al frigorífico», con el cuerpo «Mañana comes {receta}. Sácalo del congelador.»
  - Sale **a las 21:00** de la víspera de cada día con un tupper de congelador. Si la víspera es día de cirugía nocturna, se adelanta a la última hora libre según las reglas de `planDay`.
  - Se puede desactivar en Ajustes, como el resto de avisos.
- Los avisos de comida de las cirugías no cambian. Su texto («Algo del tupper o un snack de guardia») ya encaja.

### Pantallas

**Pestaña Comida** (`#/comida`), decisión del usuario: sustituye a «Despensa» en la barra inferior, con el icono de cesta. Reúne el menú, las recetas de la semana con cómo prepararlas, la compra y, en la entrega de Despensa (§7.6), el stock de casa como un segmento más.

Segmentos «Menú · Recetas · Compra» (y «Despensa» cuando llegue esa entrega):

```
Menú                                [Semana 14–20 dic]
┌ Lunes ──────────────────────────────────────────┐
│ Pre    Plátano y tortita de arroz               │
│ Batido Proteína + avena                          │
│ Comida Pollo y arroz · curry suave   ❄︎ nevera   │
│ Cena   Tortilla de espinacas · 15 min  [Cambiar] │
│ ~150 g proteína · ~2.900 kcal                    │
└──────────────────────────────────────────────────┘
22 plantas distintas esta semana · objetivo 30
```

- **Menú:**
  - un bloque por día;
  - la comida muestra su origen (nevera, congelador o fresco);
  - tocar una receta abre su hoja (ingredientes escalados, pasos, tiempos);
  - «Cambiar» aparece en cenas y en las bases (desde Recetas).
- **Recetas:** todo lo que hay que cocinar esta semana y cómo prepararlo.
  - Arriba, **la sesión de batch del domingo**: las bases con sus variaciones, el número de tuppers y «Cambiar»;
  - los pasos de la sesión ordenados en paralelo («Mientras el horno hace las albóndigas, el robot hace el arroz»);
  - a dónde va cada tupper: «L, M, X → nevera · J, V → congelador»;
  - debajo, **las cenas y comidas frescas de la semana**, una por día, con ingredientes escalados, pasos y tiempos desplegables, y «Cambiar».
- **Compra:** la lista agregada por secciones (proteína, hidratos, verdura congelada, fruta, lácteos sin lactosa, despensa), cantidades redondeadas a envases razonables y casillas.
- **Sin menú:** «Aún no hay menú para esta semana. Pulsa Generar semana en Semana.»

**Hoy:**
- tarjeta «Comidas de hoy» con las comidas del día en una línea cada una (nombre y origen), y tocar una abre la receta;
- si hay tupper congelado mañana, una línea: «Esta noche: pasa el tupper de mañana al frigorífico»;
- sin menú, la tarjeta no aparece.

**Ajustes:** sección «Comida»:
- alimentos excluidos: chips de las etiquetas del catálogo;
- «Sin lactosa»;
- «Pescado como mucho cada: 1 / 2 / 3 semanas / nunca»;
- capacidad: «Tuppers en la nevera» y «Tuppers en el congelador».

## Lo que queda al builder

- Las recetas concretas del catálogo y sus valores nutricionales, a partir de tablas estándar (BEDCA o USDA). Pueden ser aproximados.
- El algoritmo exacto de reparto de variaciones y de orden de los pasos del batch, dentro de las reglas de arriba.
- El redondeo de la compra a envases («pechuga 1,2 kg», «2 bolsas de brócoli»).
- Cómo se cachea el menú para leerlo sin conexión, siguiendo el patrón de Hoy y Semana.
- La forma exacta de `DayInfo`, reutilizando `classifyDay` y las actividades que ya calcula `generate-week`.
