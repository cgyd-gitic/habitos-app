# «Comí fuera» (diseño corto)

**Intención:** según el diseño general (§7.7), registrar una comida hecha fuera sin llevar un diario. Sirve para tres cosas: reajustar el resto del día, que la despensa no la descuente y dar contexto a la revisión de raciones.

## Enfoques

1. **Solo opción rápida.** Sin IA. Es lo más simple, pero poco preciso.
2. **Rápida, foto o descripción, estimadas con Claude.** Esta es la opción elegida.
3. **Registro completo de lo comido.** Es un anti-objetivo del diseño general.

## Decisiones

- **Fotos:** las del plato pueden ir a Claude; las del cuerpo nunca salen del iPhone. La foto se reduce en el móvil (unos 800 px, JPEG) y se descarta tras estimarla.
- **Dónde se guarda:** en `meal_out` (día, hueco o ninguno si es extra, nombre, kcal, proteína, origen de la estimación). Solo hay una por hueco.
- **Dónde se marca:** «Fuera» solo en comida y cena. Lo demás va por «Añadir comida fuera».
- **Proteína:** si faltan más de 15 g para el objetivo del menú, la propuesta es subir la cena con su ingrediente principal; si la cena también es fuera, añadir proteína en polvo.
- **Despensa:** esa comida no gasta ingredientes. Un tupper que no se come avisa de que queda.
- **Revisión de raciones:** muestra cuántas comidas fuera hubo en el periodo, solo como contexto.
