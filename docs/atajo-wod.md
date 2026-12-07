# Atajo «Hábitos · WOD»

Pasa el WOD de una captura de pantalla a la pestaña **Entreno**, sin pagar API:

1. «Extraer texto de la imagen» (Apple) lee cada captura.
2. «Preguntar a Claude», de la app de Claude del iPhone, lo convierte en ejercicios. Usa tu cuenta de Claude, no la API.
3. El resultado se envía a la app y queda como **WOD por revisar**. No cuenta para el volumen hasta que lo confirmas.

## Instalarlo (una vez)

Necesitas tener la app de **Claude** instalada en el iPhone, con la sesión iniciada.

1. Consigue el archivo firmado `Hábitos · WOD.shortcut`. Si ya lo tienes, salta al paso 2. Para generarlo tú, ejecuta esto **desde la carpeta del proyecto** (no desde tu carpeta personal), sustituyendo `<project-ref>` por la referencia de tu proyecto de Supabase, sin los signos `< >`:
   ```bash
   node tools/build-shortcut.mjs <project-ref> atajos
   plutil -convert binary1 -o atajos/wod.unsigned.shortcut atajos/Habitos-WOD.xml.plist
   shortcuts sign --mode anyone --input atajos/wod.unsigned.shortcut --output "atajos/Hábitos · WOD.shortcut"
   ```
   El atajo no lleva el token dentro: lo pide al añadirlo.
2. Pasa `atajos/Hábitos · WOD.shortcut` al iPhone por AirDrop y pulsa **Añadir atajo**.
3. Cuando lo pida, pega tu token. Es el mismo `HEALTH_INGEST_TOKEN` del Atajo de Salud.
4. Comprueba que aparece en la Hoja de compartir: en Atajos, mantén pulsado el atajo → **Detalles** → activa **Mostrar en la hoja de compartir**. Normalmente ya viene activado.

## Usarlo

1. En Cross Hero, haz una captura del WOD. Si no cabe en una, haz varias.
2. En Fotos, selecciona la captura o las capturas → **Compartir** → **Hábitos · WOD**.
3. La primera vez, iOS pide permiso para usar Claude y para conectar con `supabase.co`: pulsa **Permitir siempre**.
4. Espera la notificación «WOD recibido: N ejercicios. Revísalo en Entreno.».
5. Abre la app → **Entreno** → **WOD por revisar**.
   - Corrige la fecha, los ejercicios y los grupos musculares si hace falta.
   - Apunta los kg de cada serie si quieres. Es opcional: puedes confirmar sin ellos.
   - Pulsa **Confirmar**.

## Cuándo subirlo

- **Lunes, martes y miércoles:** después de entrenar, sube el WOD de ese día.
- **Jueves por la mañana:** sube el WOD del jueves. Con los cuatro, la entrega 2 propondrá la sesión de fuerza definitiva.

Si Claude no encuentra la fecha en la captura, se usa el último día con CrossFit de tu plan de los últimos 7 días. La puedes cambiar al revisar.

## Errores

| Mensaje | Qué hacer |
|---|---|
| `No se pudo leer el WOD. Vuelve a intentarlo.` | Claude no devolvió ejercicios válidos. Repite con una captura más nítida o recortada al WOD. El texto recibido queda 7 días en `wod_ingest_log` para revisarlo. |
| `{"error":"unauthorized"}` | El token está mal pegado. Abre el atajo y corrige el texto de la segunda acción. |
| La acción de Claude sale en rojo | Abre la app de Claude e inicia sesión. Después, vuelve a abrir el atajo. |
| No aparece en Compartir | Activa **Mostrar en la hoja de compartir** en los detalles del atajo. |
