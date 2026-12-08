# Despensa: stock que se descuenta con el menú (diseño corto)

## Intención

La lista de la compra salía entera del menú, sin restar lo que ya hay en casa (§7.6 del diseño general). Se quiere comprar solo lo que falta, sin tener que llevar un inventario a mano.

## Enfoques

1. **Casilla «ya lo tengo» por producto.** Es lo más simple, pero no sirve para lo que queda a medias (media bolsa de arroz).
2. **Stock con cantidades que el menú descuenta solo.** Esta es la opción elegida.
3. **Inventario manual completo con caducidades.** Pide demasiado registro y acaba abandonado.

## Diseño (opción 2)

### Movimientos

Una tabla `pantry_move`, con un movimiento por fila. Hay dos tipos:
- **compra:** suma `qty`. Se crea al marcar un producto en la lista; guarda la semana de la lista.
- **ajuste:** fija el stock real en ese momento. Manda a partir de ahí.

### Consumo

No se guarda. Al final de cada día pasado se resta lo que ese día lleva el menú guardado, excepto las comidas «fuera». El stock nunca baja de 0.

Un ajuste del mismo día va antes que el consumo de ese día. Por eso un ajuste hecho a media tarde descuenta el día entero. El error va hacia comprar algo de más, nunca de menos.

### Lista de la semana W, el día `hoy`

Para cada ingrediente:
- **necesitas** = lo que lleva el menú de W en los días a partir de hoy.
- **stock** = lo que hay al empezar hoy. No cuenta las compras ya marcadas en la lista de W, para que una línea marcada siga mostrando lo que se compró.
- **tienes** = el stock, menos lo que piden los menús entre hoy y el lunes de W. Nunca baja de 0.
- **compra** = necesitas − tienes, redondeado a envases o unidades como antes.

Cada línea muestra «compra Z» y, debajo, «necesitas X · tienes Y» cuando hay algo en casa. Lo que no hace falta comprar va al final, en «Ya lo tienes en casa». Al marcar una línea se apunta la compra con la cantidad redondeada; al desmarcarla se borra.

### Pestaña Despensa (en Comida)

- Los ingredientes del menú de la semana vista, más lo que haya en stock, agrupados por sección. Cada uno con su cantidad actual editable (g o ud); al guardarla se crea un ajuste.
- Un desplegable «Añadir otro producto».
- Abajo, «Comprado esta semana» como historial.

### Sin red

La última copia queda en el dispositivo, igual que el menú.

## Fuera de alcance

- Caducidades y desperdicio.
- Restar «Comí fuera». Llegará con esa función: una comida marcada «fuera» ya no resta.
- Varias personas.

## Restricciones

- Repo público: los tests usan datos inventados.
- La migración se aplica en producción solo con el OK del usuario.
