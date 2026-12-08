# Piezas pequeñas: mini-lista, fuerza en congreso y referencias de suplementos — diseño corto

## 1. Mini-lista al cambiar la semana (§7.2)

- **Por qué:** rehacer todo el menú a mitad de semana cambiaba días pasados y tuppers ya cocinados.
- **Decidido:** si la semana ya empezó (hoy entre lunes y domingo) y hay menú, `generate-week` llama a `replanFrom(guardado, planSinBatch, hoy)`:
  - un día cambia si su tipo (`kind`, `earlyBox`) difiere del guardado en `MenuPlan.dayInfo`; en planes antiguos sin `dayInfo`, si cambian sus comidas o cuáles son fuera;
  - se quedan los días pasados, el batch, la compra del sábado y los días sin cambios;
  - los días que cambian toman las comidas de `planMenu({ noBatch: true })` (sin bases: lo de casa se cocina ese día);
  - `ajustadoDesde` = hoy y un aviso «Menú reajustado desde el …».
- **Compra:** con `ajustadoDesde`, encabezado «Compra extra». La lista ya resta despensa y cuenta desde hoy.
- **Descartado:** cocinar un batch nuevo a mitad de semana.

## 2. Fuerza en congreso (§7.4)

- **Decidido:**
  - cada ejercicio tiene `kit` (`box`, `mancuernas` o `nada`), y `viaje` marca los pensados para fuera del box (no salen en el box);
  - con gimnasio de hotel o mancuernas valen `mancuernas` y `nada`; sin material, solo `nada`;
  - las elevaciones laterales sin mancuernas pasan al ejercicio de hombro que haya;
  - la cabecera dice el equipamiento;
  - la versión suave por congreso sigue igual.
- Nuevos ejercicios de viaje: goblet y rumano con mancuernas, búlgara sin peso, hip thrust en la cama, flexiones pike, remo bajo una mesa, fondos en silla y zancadas sin peso.
- **Cambio sobre lo propuesto:** la sentadilla isométrica en pared no entra. Se mide en segundos y la sesión cuenta repeticiones.
- **Vacaciones:** sin cambio, porque no tienen campo de equipamiento.

## 3. Referencias de suplementos (§8.2, §10)

- Enlaces por DOI, comprobados en Crossref (título, revista, año y primer autor):
  - creatina: Kreider 2017;
  - omega-3: Abdelhamid, Cochrane 2020;
  - vitamina D: Demay, Endocrine Society 2024;
  - psyllium: McRorie 2015;
  - magnesio: Mah y Pitre 2021;
  - proteína, en el menú: Morton, BJSM 2018.
- Se abren en otra pestaña (`noopener noreferrer`).
