# Cuerpo · entrega 2: maniquí 3D — diseño

## Intención

§7.5 del diseño general pide un maniquí 3D realista que reproduzca las medidas con cinta y permita comparar fechas, sin deformaciones raras. La entrega 1 de Cuerpo dejó las medidas guardadas; esta las convierte en un cuerpo que se puede girar con el dedo.

## Objetivos

- Tarjeta **Maniquí** en Cuerpo con tres vistas: **Hoy**, **Fecha anterior** y **Comparar** (la anterior, translúcida y superpuesta).
- **±1 cm:** cada perímetro medido sobre el modelo queda a ±1 cm de lo medido con cinta.
- **Sin deformaciones desproporcionadas:** solo morphs anatómicos de MakeHuman dentro de sus límites. Si una zona no llega, **se avisa** («Cintura: el maniquí llega a 92,0 cm y mediste 96,0. ¿Repasas la medida?») en vez de forzar.
- **Lista de cambios** por zona entre las dos fechas.
- **Acabado** de la prueba 3D: escultura gris, sin piel, pelo ni cara detallada.

## No objetivos

- Editar el maniquí a mano.
- Pose distinta de la de MakeHuman (postura en A).
- Edades distintas de adulto joven (las medidas ya recogen la forma).

## Anti-objetivos

- Que salga nada del iPhone: todo se calcula en el navegador.
- Desplazamientos libres por zona (lo que hacía la prueba desechable).
- Descargar el 3D al abrir la app: solo al abrir Cuerpo.

## Enfoques

- **Elegido:** activos de MakeHuman (CC0) compactados en un binario por un script, three.js en el navegador y el ajuste en TypeScript. Control total de cómo se mide cada perímetro.
- **Descartado:** exportar un GLB con morphs desde Blender (MPFB). Exige Blender y se pierde el control sobre los anillos de medida.

## Lo decidido

### Activos (`tools/build-maniqui.mjs` → `public/maniqui/makehuman.bin`)

- Malla base de MakeHuman, solo el grupo `body` (13 380 vértices, 26 756 triángulos).
- Morphs (adulto joven):
  - forma de hombre y de mujer: mezcla por defecto de MakeHuman (un tercio de cada origen), sumada en uno;
  - los 9 «universal» de musculatura × peso por sexo;
  - altura mínima y máxima por sexo, solo los de musculatura y peso medios (la altura aporta proporciones; el tamaño final es una escala exacta);
  - de medida: cuello, anchura de hombros, pecho, brazo, cintura, cadera, muslo y gemelo (−/+), y deltoides de ambos lados.
- Formato: cabecera JSON, posiciones `f32`, triángulos `u16` y morphs dispersos `u16` + `i16` con escala por morph. ~1,7 MB (~1,3 MB comprimido).

### Medir como una cinta (`src/cuerpo/maniqui/tape.ts`)

- Anillos de vértices de MakeHuman (`plugins/0_modeling_a_measurement.py`, clase `Ruler`) para cuello, pecho, brazo, cintura, cadera, muslo y gemelo.
- Perímetro = envolvente convexa del anillo proyectado sobre su plano (normal de Newell): la cinta pasa por encima de los huecos.
- **Hombros** no tiene anillo: sección horizontal de la malla 0,02 × altura por debajo del acromion (vértice 8274), brazos incluidos. *(Llamada del diseñador: más abajo, los brazos abiertos de la postura en A inflan el contorno; con 0,02 la relación hombros/pecho del modelo medio es ~1,2, la de las tablas antropométricas.)*

### Ajuste (`src/cuerpo/maniqui/fit.ts`)

1. **Altura:** el macro de altura se elige por bisección para que la malla mida la altura de Ajustes; al final, escala uniforme exacta.
2. **Cuerpo base:** musculatura y peso (0–1) que minimizan el error relativo absoluto de las zonas medidas, con un sobrecoste (×3) para la parte de la diferencia que los morphs de esa zona no pueden corregir. Sin medidas: el peso sale del IMC con la media de 7 días; musculatura media.
3. **Morphs de medida:** valor por zona en −1…1 (hombros mueve a la vez anchura y deltoides), descenso por coordenadas con paso de secante, hasta 10 rondas o error ≤ 0,2 cm.
4. **Avisos:** zonas que quedan a más de 1 cm.

Medido en Node: ~0,6 s por ajuste. En el móvil corre en un Web Worker para no congelar la pantalla.

### Datos de cada fecha

- Sexo y altura: Ajustes. Sin ellos, la tarjeta pide completarlos.
- Medidas: el último valor de cada zona hasta esa fecha.
- Peso: media de 7 días de esa fecha (`weightTrend`), solo como base si faltan medidas.

### Pantalla

- Tarjeta «Maniquí» tras Medidas.
- Pestañas Hoy / Fecha anterior / Comparar. «Fecha anterior» es un selector de las fechas con medidas (por defecto, la penúltima). Con una sola fecha, solo Hoy.
- Lienzo de three.js: material gris mate, luces suaves, giro con el dedo (sin desplazar), zoom limitado.
- Comparar: la fecha anterior como malla translúcida verde azulada sobre la actual.
- Debajo: cambios por zona («Cintura −2,0 cm») y avisos de zonas fuera de ±1 cm.

## Lo que queda al builder

- Detalles visuales del lienzo (cámara, luces) siguiendo la prueba 3D.
- Mensajes de carga y error.
