# Hábitos

App personal (PWA) para organizar la semana, entrenos, salud y «estar presente». Funciona en el iPhone desde la pantalla de inicio, con avisos push y datos de Apple Salud.

- **Web:** React + Vite, publicada en GitHub Pages.
- **Datos:** Supabase (Postgres con RLS, login por enlace mágico, Edge Functions y pg_cron).
- Sin Supabase configurado la app arranca en **modo demostración** (datos en memoria).

## Desarrollo

```bash
npm install
npm run dev        # http://localhost:5173
npx vitest run     # tests
npm run build
```

Copia `.env.example` a `.env.local` y rellena los tres valores públicos. **Nunca** pongas la service role key ni claves privadas en el repositorio ni en `.env.local`.

## Puesta en marcha (una vez)

### 1. Supabase

1. Crea un proyecto (región EU West). En **Database → Extensions** activa `pg_cron` y `pg_net`. En **Auth → Providers** deja activado Email.
2. Enlaza y sube el esquema:
   ```bash
   npx supabase login
   npx supabase link --project-ref <PROJECT_REF>
   npx supabase db push
   ```
3. Comprueba la seguridad: activa la extensión `pgtap` (Database → Extensions) y pega `supabase/tests/rls.test.sql`, `claim_due.test.sql` y `save_week.test.sql` en el SQL Editor; todas las líneas deben salir `ok`.
4. Genera las claves VAPID (avisos push):
   ```bash
   npx web-push generate-vapid-keys
   ```
5. Guarda los secretos de las funciones (los valores largos, invéntalos con `openssl rand -hex 32`):
   ```bash
   npx supabase secrets set \
     VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... VAPID_SUBJECT=mailto:tu-correo \
     HEALTH_INGEST_TOKEN=... CRON_SECRET=... SNOOZE_SECRET=... \
     OWNER_USER_ID=<tu id de usuario, en Auth → Users tras el primer login>
   ```
6. Despliega las funciones:
   ```bash
   npx supabase functions deploy ingest-health generate-week push-dispatch snooze --use-api
   ```
   (Cada función usa `supabase/functions/deno.json` como mapa de importaciones, configurado en `supabase/config.toml`.)
7. Programa el envío de avisos: abre `supabase/cron.sql`, sustituye `<PROJECT_REF>` y `<CRON_SECRET>` y ejecútalo en el SQL Editor.

### 2. GitHub Pages

1. En el repositorio: **Settings → Secrets and variables → Actions**, crea `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` y `VITE_VAPID_PUBLIC_KEY`.
2. **Settings → Pages → Source: GitHub Actions.**
3. Cada `push` a `main` ejecuta los tests y publica en `https://<usuario>.github.io/habitos/`.
4. En Supabase → **Auth → URL Configuration** pon esa URL como *Site URL* y como *Redirect URL*.
5. Acceso: la primera vez entra en el ordenador con **Enviarme un enlace** y pon una contraseña en **Ajustes → Contraseña**. En el iPhone la app instalada no comparte sesión con Safari, así que allí se entra con email y contraseña. (Supabase solo deja añadir el código de 6 dígitos al correo si configuras tu propio SMTP.)
6. Cuando ya hayas entrado, en **Auth → Sign In / Providers** desactiva *Allow new users to sign up*: así nadie más puede crearse cuenta.

### 3. iPhone

1. Abre la URL en Safari, **Compartir → Añadir a pantalla de inicio**, y abre la app desde el icono.
2. Entra con tu **email y contraseña** (la que pusiste en Ajustes desde el ordenador).
3. Completa el primer uso (perfil, semana tipo, avisos, Salud) y permite las notificaciones.
4. Si algún día dejan de llegar avisos, abre la app: vuelve a registrar el dispositivo sola.
5. Crea el Atajo de Salud siguiendo [docs/atajo-salud.md](docs/atajo-salud.md) con tu `HEALTH_INGEST_TOKEN`; ejecútalo y comprueba que Hoy muestra el sueño.
6. Añade el Atajo **«Hábitos · WOD»** siguiendo [docs/atajo-wod.md](docs/atajo-wod.md), con el mismo token. Compartir una captura del WOD lo deja por revisar en **Entreno**.
7. (Opcional) Activa «Pregunta a Claude» siguiendo [docs/claude.md](docs/claude.md): guarda tu `ANTHROPIC_API_KEY` como secreto de Supabase.
8. El sábado, en **Semana**, coloca las actividades y pulsa **Generar semana →**.

## Uso semanal

- **Sábado:** planificar la semana (aviso a las 09:30). Cirugías, congresos y festivos se arrastran al día; ⓘ abre los detalles.
- **Con antelación:** con ‹ › en **Semana** vas a semanas futuras (hasta un año) y apuntas vacaciones, festivos, cirugías y congresos con **Guardar días especiales**. El resto de esa semana sale de tu plantilla del momento; entre semana, la siguiente solo admite días especiales y pasa a poder generarse el sábado.
- **Domingo:** batch cooking (aviso a las 10:00).
- **Días de CrossFit o CF equipo:** aviso a las 09:15 para subir el WOD de esa mañana con el atajo «Hábitos · WOD».
- **WOD:** comparte la captura con «Hábitos · WOD» (lunes, martes y miércoles tras entrenar; jueves por la mañana) y confírmalo en **Entreno**.
- En cirugía solo hay avisos de agua y comida, silenciosos. Para silenciarlos 4 h usa el botón **Silenciar 4 h** de Hoy (en iPhone los avisos no muestran botones).
- «Tiempo para ti» está protegido: ningún otro aviso 30 min antes o después.
- **Bebidas:** «+250 ml» apunta agua; «Otra bebida» apunta café, batido, té… con cantidades aproximadas. Todo lo que no lleva alcohol cuenta para el agua; la cafeína se suma (máx. 400 mg/día).
- **Suplementos:** en Ajustes, con sugerencias con evidencia (cada una con «Ver evidencia», el estudio o la guía por DOI); aviso a la hora de cada momento.
- **Fuerza en un congreso:** si la sesión cae en un congreso, solo lleva ejercicios para su equipamiento: con gimnasio de hotel o mancuernas, mancuernas o sin material; sin nada, peso corporal (silla, cama, mesa). «Cambiar» propone solo opciones de ese material.
- **Cambios a mitad de semana:** si la semana ya ha empezado y vuelves a pulsar **Generar semana**, el menú no se rehace: se quedan los días pasados, los tuppers cocinados y los días que no cambian; solo cambian los días que pasan a «fuera» o que ahora necesitan comida (con receta fresca). En Compra aparece **Compra extra** con solo lo que falta desde hoy.
- **Semana sin generar:** aviso el sábado 20:00 y el domingo 12:00 y 20:00 (y el lunes 08:00 si sigue sin generar).
- Los cambios en Ajustes vuelven a programar los avisos de la semana al momento.

## Cuerpo

- **Peso:** media de 7 días con el cambio en 4 semanas y la grasa (orientativa). Llega desde Salud con el atajo «Hábitos · Salud»; si no aparece, comprueba que la báscula escribe en Salud y que el atajo incluye peso y grasa.
- **Medidas:** cada 3 semanas (2–4, en Ajustes) el sábado a las 09:00 sale el aviso «Medidas y fotos»; se quita solo al apuntar medidas. Cada zona explica cómo medir; un salto de más del 8 % pide confirmación. El brazo se mide siempre igual (contraído o relajado, en Ajustes).
- **Maniquí 3D:** se calcula en el iPhone con tu sexo y altura (Ajustes) y tus medidas: cada perímetro del modelo queda a ±1 cm de lo medido con cinta. Si una zona no llega sin deformar el cuerpo, avisa para que repases la medida. **Comparar** superpone una fecha anterior, translúcida, y lista los cambios por zona. Sin medidas, sale de tu altura y peso. Se descarga (~1,7 MB) la primera vez que abres Cuerpo.
- **Fotos:** frontal, lateral y espalda. Se guardan **solo en este iPhone** (nunca se suben); si borras la app, se pierden. **Comparar** pone dos fechas lado a lado.

## Comida

Generar semana también prepara el menú: tuppers del domingo para las comidas entre semana (los de lunes a miércoles van a la nevera y los de jueves y viernes al congelador), cenas frescas y rápidas, y snacks. Las recetas salen de un recetario integrado que rota con reglas, sin IA.

- **Menú**: cada día con sus comidas, de dónde sale cada una (nevera, congelador, fresco o fuera) y la proteína aproximada. Toca una receta para ver ingredientes y pasos.
- **Recetas**: el batch del domingo con sus pasos en orden y las cenas de la semana. «Cambiar» propone otra base u otra cena.
- **Compra**: la lista por secciones, con las cantidades en envases. Marca lo que ya has cogido.

**Calorías.** El objetivo diario es tu basal + un 10 % de digestión + tu energía activa media de los últimos 14 días en Salud (la pulsera; sin ella, una estimación por pasos), y encima un 10 % para ganar. El basal sale de la masa magra (Katch-McArdle) cuando la báscula ha escrito al menos 3 lecturas de grasa en 14 días; si no, de Mifflin-St Jeor con peso, altura, edad y sexo. No se usa la «energía en reposo» de Salud. Para llegar al objetivo, el menú ajusta en toda la semana la ración de hidratos de comida, cena, batido y tentempiés (entre ×0,7 y ×1,6) y, si aún falta, añade hasta 20 g de aceite de oliva en comida y cena. Si ni así llega, añade un **refuerzo** (unas 450–500 kcal: batido, tostadas o arroz con leche) los días con menos kcal, como mucho uno al día; y si sigue sin llegar, el menú avisa de cuánto se queda corto.

**Comí fuera.** En Hoy, «Fuera» en la comida o la cena (o «Añadir comida fuera»). Tres maneras: rápida (tipo de plato y tamaño), foto o descripción; las dos últimas las estima Claude (función `estimate-meal`) y puedes corregir los números. La foto se reduce en el móvil, se envía y se descarta: no se guarda en ningún sitio. Con lo comido fuera, Hoy dice si te falta proteína y cómo cuadrarla; esa comida no gasta despensa, y si era un tupper avisa de que queda.

**Revisión de raciones.** En Semana, bajo el repaso. Mide el ritmo de tu peso (recta de las pesadas, como mucho las últimas 4 semanas) desde tu primera compra marcada o desde el último ajuste. Con al menos 14 días y 6 pesadas: por debajo de 0,25 % del peso por semana propone +150 kcal (si bajas, +250); por encima de 0,5 %, −150 (más de 0,75 %, −250). «Aplicar» suma el ajuste al objetivo desde la próxima semana que generes y vuelve a contar desde ese día; «Ahora no» lo aparca hasta el lunes.

En Ajustes → Comida eliges qué excluir, si lo quieres sin lactosa, cada cuánto como mucho quieres pescado y cuántos tuppers caben en tu nevera y en tu congelador. La noche antes de un tupper congelado llega un aviso para pasarlo al frigorífico.

## Patrones personales

La app aprende de tus propios datos (últimos 90 días, calculado en el móvil; nada sale a terceros):
- **Hoy → Recuperación**: compara la VFC y la FC en reposo de hoy con tu nivel de los 28 días anteriores y sugiere intensidad.
- **Semana → Lo que dicen tus datos**: relaciones hábito → resultado (cafeína de tarde, sueño corto, entrenar, agua, pasos, tiempo para ti, recuperación tras cirugía), solo si hay al menos 5 días en cada grupo y la diferencia importa. Detalle en `docs/2026-12-06-app-habitos-design.md` §13.

## Estructura

| Carpeta | Qué hay |
|---|---|
| `src/` | la app (pantallas Hoy, Semana, Ajustes; cola sin conexión; service worker) |
| `supabase/functions/_shared/domain/` | lógica pura compartida (semana, avisos, salud, Hoy) con tests |
| `supabase/functions/` | Edge Functions: `ingest-health`, `generate-week`, `push-dispatch`, `snooze` |
| `supabase/migrations/` | esquema y RLS |
| `docs/` | guías de los Atajos de Salud y WOD, y de Claude |
| `tools/build-maniqui.mjs` | prepara `public/maniqui/makehuman.bin` con la malla y los morphs de [MakeHuman](https://github.com/makehumancommunity/makehuman) (licencia CC0) |
