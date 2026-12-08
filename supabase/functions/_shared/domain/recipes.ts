// Recetario de Nutrición: bases de batch con variaciones, cenas rápidas, comidas de fin de semana y tentempiés.
// Valores nutricionales aproximados (BEDCA/USDA) por 100 g o por unidad. La verdura entra siempre congelada.

export type Section = 'proteina' | 'hidratos' | 'verdura_congelada' | 'fruta' | 'lacteos' | 'despensa';
export type Tag = 'pescado' | 'lactosa' | 'atun' | 'cerdo' | 'frutos_secos' | 'huevo' | 'gluten' | 'legumbre' | 'fermentado' | 'setas' | 'planta';

export interface Ingredient {
  id: string; nombre: string; section: Section; unit: 'g' | 'ud';
  /** Por 100 g (unit 'g') o por unidad (unit 'ud'). */
  kcal: number; proteinG: number;
  tags: Tag[]; congelado?: boolean; sinLactosaAlt?: string;
  /** Envase típico para redondear la compra: tamaño en la unidad del ingrediente y nombre en singular. */
  envase?: { size: number; label: string };
}
/** principal: se escala para la proteína. hidrato: se escala para acercarse a las kcal. opcional: si está excluido se quita y la receta sigue. */
export interface RecipeItem { ingredientId: string; qty: number; principal?: true; hidrato?: true; opcional?: true }
export type RecipeKind = 'base' | 'cena' | 'comida_finde' | 'snack' | 'batido' | 'pre' | 'refuerzo';
export interface Variation { id: string; nombre: string; extra: RecipeItem[]; paso: string }
export interface Recipe {
  id: string; nombre: string; kind: RecipeKind;
  /** Cantidades por ración. */
  items: RecipeItem[];
  minContigo: number; minSolo: number;
  aparato: 'robot' | 'horno' | 'air_fryer' | 'sarten' | 'ninguno';
  pasos: string[];
  congelable: boolean; noCongelableMotivo?: string;
  olorBajo?: boolean; aptoTupper: boolean; guardia?: boolean;
  variations?: Variation[];
}

const P: Tag[] = ['planta'];
const V = (id: string, nombre: string, kcal: number, proteinG: number, tags: Tag[] = []): Ingredient =>
  ({ id, nombre, section: 'verdura_congelada', unit: 'g', kcal, proteinG, tags: ['planta', ...tags], congelado: true, envase: { size: 750, label: 'bolsa' } });

export const INGREDIENTS: Ingredient[] = [
  // Proteína
  { id: 'pollo_pechuga', nombre: 'Pechuga de pollo', section: 'proteina', unit: 'g', kcal: 110, proteinG: 23, tags: [], envase: { size: 500, label: 'bandeja' } },
  { id: 'pollo_contramuslo', nombre: 'Contramuslo de pollo deshuesado', section: 'proteina', unit: 'g', kcal: 160, proteinG: 18, tags: [], envase: { size: 500, label: 'bandeja' } },
  { id: 'pavo_pechuga', nombre: 'Pechuga de pavo', section: 'proteina', unit: 'g', kcal: 105, proteinG: 24, tags: [], envase: { size: 500, label: 'bandeja' } },
  { id: 'pavo_picado', nombre: 'Pavo picado', section: 'proteina', unit: 'g', kcal: 120, proteinG: 21, tags: [], envase: { size: 400, label: 'bandeja' } },
  { id: 'ternera_picada', nombre: 'Ternera picada 5 %', section: 'proteina', unit: 'g', kcal: 135, proteinG: 21, tags: [], envase: { size: 400, label: 'bandeja' } },
  { id: 'ternera_tiras', nombre: 'Ternera en tiras', section: 'proteina', unit: 'g', kcal: 130, proteinG: 22, tags: [], envase: { size: 400, label: 'bandeja' } },
  { id: 'cerdo_lomo', nombre: 'Lomo de cerdo', section: 'proteina', unit: 'g', kcal: 150, proteinG: 22, tags: ['cerdo'], envase: { size: 500, label: 'bandeja' } },
  { id: 'huevo', nombre: 'Huevos', section: 'proteina', unit: 'ud', kcal: 72, proteinG: 6.3, tags: ['huevo'], envase: { size: 12, label: 'docena' } },
  { id: 'jamon_pavo', nombre: 'Fiambre de pavo', section: 'proteina', unit: 'g', kcal: 100, proteinG: 18, tags: [], envase: { size: 200, label: 'paquete' } },
  { id: 'salmon', nombre: 'Lomos de salmón congelados', section: 'proteina', unit: 'g', kcal: 200, proteinG: 20, tags: ['pescado'], congelado: true, envase: { size: 500, label: 'bolsa' } },
  { id: 'merluza', nombre: 'Lomos de merluza congelados', section: 'proteina', unit: 'g', kcal: 80, proteinG: 17, tags: ['pescado'], congelado: true, envase: { size: 500, label: 'bolsa' } },
  { id: 'bacalao', nombre: 'Lomos de bacalao congelados', section: 'proteina', unit: 'g', kcal: 80, proteinG: 18, tags: ['pescado'], congelado: true, envase: { size: 500, label: 'bolsa' } },
  { id: 'tofu', nombre: 'Tofu firme', section: 'proteina', unit: 'g', kcal: 145, proteinG: 15, tags: ['planta', 'legumbre'], envase: { size: 400, label: 'bloque' } },
  { id: 'proteina_wpi', nombre: 'Proteína en polvo aislada (WPI)', section: 'despensa', unit: 'g', kcal: 370, proteinG: 88, tags: [] },
  // Lácteos (cada uno con su versión sin lactosa)
  { id: 'leche', nombre: 'Leche semidesnatada', section: 'lacteos', unit: 'g', kcal: 46, proteinG: 3.3, tags: ['lactosa'], sinLactosaAlt: 'leche_sl', envase: { size: 1000, label: 'brik' } },
  { id: 'leche_sl', nombre: 'Leche semidesnatada sin lactosa', section: 'lacteos', unit: 'g', kcal: 46, proteinG: 3.3, tags: [], envase: { size: 1000, label: 'brik' } },
  { id: 'yogur', nombre: 'Yogur natural', section: 'lacteos', unit: 'g', kcal: 60, proteinG: 3.5, tags: ['lactosa', 'fermentado'], sinLactosaAlt: 'yogur_sl', envase: { size: 500, label: 'pack' } },
  { id: 'yogur_sl', nombre: 'Yogur natural sin lactosa', section: 'lacteos', unit: 'g', kcal: 60, proteinG: 3.5, tags: ['fermentado'], envase: { size: 500, label: 'pack' } },
  { id: 'queso_batido', nombre: 'Queso fresco batido 0 %', section: 'lacteos', unit: 'g', kcal: 50, proteinG: 8, tags: ['lactosa'], sinLactosaAlt: 'queso_batido_sl', envase: { size: 500, label: 'tarrina' } },
  { id: 'queso_batido_sl', nombre: 'Queso fresco batido sin lactosa', section: 'lacteos', unit: 'g', kcal: 55, proteinG: 8, tags: [], envase: { size: 500, label: 'tarrina' } },
  { id: 'queso_rallado', nombre: 'Queso rallado', section: 'lacteos', unit: 'g', kcal: 380, proteinG: 28, tags: ['lactosa'], sinLactosaAlt: 'queso_rallado_sl', envase: { size: 150, label: 'bolsa' } },
  { id: 'queso_rallado_sl', nombre: 'Queso rallado sin lactosa', section: 'lacteos', unit: 'g', kcal: 370, proteinG: 27, tags: [], envase: { size: 150, label: 'bolsa' } },
  { id: 'kefir', nombre: 'Kéfir', section: 'lacteos', unit: 'g', kcal: 60, proteinG: 3.5, tags: ['lactosa', 'fermentado'], sinLactosaAlt: 'kefir_sl', envase: { size: 500, label: 'botella' } },
  { id: 'kefir_sl', nombre: 'Kéfir sin lactosa', section: 'lacteos', unit: 'g', kcal: 55, proteinG: 3.4, tags: ['fermentado'], envase: { size: 500, label: 'botella' } },
  // Hidratos
  { id: 'arroz', nombre: 'Arroz', section: 'hidratos', unit: 'g', kcal: 350, proteinG: 7, tags: P, envase: { size: 1000, label: 'paquete' } },
  { id: 'arroz_integral', nombre: 'Arroz integral', section: 'hidratos', unit: 'g', kcal: 350, proteinG: 7.5, tags: P, envase: { size: 1000, label: 'paquete' } },
  { id: 'pasta', nombre: 'Pasta', section: 'hidratos', unit: 'g', kcal: 355, proteinG: 12, tags: ['planta', 'gluten'], envase: { size: 500, label: 'paquete' } },
  { id: 'quinoa', nombre: 'Quinoa', section: 'hidratos', unit: 'g', kcal: 365, proteinG: 14, tags: P, envase: { size: 500, label: 'paquete' } },
  { id: 'cuscus', nombre: 'Cuscús', section: 'hidratos', unit: 'g', kcal: 360, proteinG: 12, tags: ['planta', 'gluten'], envase: { size: 500, label: 'paquete' } },
  { id: 'avena', nombre: 'Copos de avena', section: 'hidratos', unit: 'g', kcal: 380, proteinG: 13, tags: ['planta', 'gluten'], envase: { size: 500, label: 'paquete' } },
  { id: 'pan_integral', nombre: 'Pan integral', section: 'hidratos', unit: 'g', kcal: 250, proteinG: 9, tags: ['planta', 'gluten'], envase: { size: 500, label: 'barra' } },
  { id: 'tortitas_arroz', nombre: 'Tortitas de arroz', section: 'hidratos', unit: 'g', kcal: 390, proteinG: 8, tags: P, envase: { size: 130, label: 'paquete' } },
  { id: 'tortilla_trigo', nombre: 'Tortillas de trigo integrales', section: 'hidratos', unit: 'ud', kcal: 140, proteinG: 4, tags: ['planta', 'gluten'], envase: { size: 8, label: 'paquete' } },
  { id: 'patata_dados', nombre: 'Patata en dados congelada', section: 'hidratos', unit: 'g', kcal: 77, proteinG: 2, tags: P, congelado: true, envase: { size: 1000, label: 'bolsa' } },
  { id: 'boniato_dados', nombre: 'Boniato en dados congelado', section: 'hidratos', unit: 'g', kcal: 86, proteinG: 1.6, tags: P, congelado: true, envase: { size: 750, label: 'bolsa' } },
  { id: 'barrita_avena', nombre: 'Barrita de avena', section: 'hidratos', unit: 'ud', kcal: 190, proteinG: 4, tags: ['planta', 'gluten'], envase: { size: 6, label: 'caja' } },
  // Verdura congelada
  V('brocoli', 'Brócoli congelado', 34, 2.8),
  V('judias_verdes', 'Judías verdes congeladas', 31, 1.8),
  V('espinacas', 'Espinacas congeladas', 23, 2.9),
  V('coliflor', 'Coliflor congelada', 25, 1.9),
  V('salteado_verduras', 'Salteado de verduras congelado', 40, 2),
  V('pimientos', 'Pimientos en tiras congelados', 25, 1),
  V('cebolla', 'Cebolla picada congelada', 40, 1.1),
  V('zanahoria', 'Zanahoria en dados congelada', 41, 0.9),
  V('guisantes', 'Guisantes congelados', 80, 5.4, ['legumbre']),
  V('calabacin', 'Calabacín en dados congelado', 17, 1.2),
  V('champinones', 'Champiñones laminados congelados', 22, 3.1, ['setas']),
  V('calabaza', 'Calabaza en dados congelada', 26, 1),
  V('esparragos', 'Espárragos trigueros congelados', 20, 2.2),
  V('maiz', 'Maíz congelado', 86, 3.2),
  V('edamame', 'Edamame congelado', 120, 11, ['legumbre']),
  V('alcachofa', 'Corazones de alcachofa congelados', 47, 3.3),
  V('col_bruselas', 'Coles de Bruselas congeladas', 43, 3.4),
  // Fruta
  { id: 'platano', nombre: 'Plátano', section: 'fruta', unit: 'ud', kcal: 105, proteinG: 1.3, tags: P },
  { id: 'manzana', nombre: 'Manzana', section: 'fruta', unit: 'ud', kcal: 80, proteinG: 0.4, tags: P },
  { id: 'naranja', nombre: 'Naranja', section: 'fruta', unit: 'ud', kcal: 60, proteinG: 1.2, tags: P },
  { id: 'pera', nombre: 'Pera', section: 'fruta', unit: 'ud', kcal: 85, proteinG: 0.5, tags: P },
  { id: 'kiwi', nombre: 'Kiwi', section: 'fruta', unit: 'ud', kcal: 45, proteinG: 0.8, tags: P },
  { id: 'frutos_rojos', nombre: 'Frutos rojos congelados', section: 'fruta', unit: 'g', kcal: 45, proteinG: 1, tags: P, congelado: true, envase: { size: 500, label: 'bolsa' } },
  // Despensa
  { id: 'garbanzos', nombre: 'Garbanzos cocidos', section: 'despensa', unit: 'g', kcal: 120, proteinG: 7, tags: ['planta', 'legumbre'], envase: { size: 400, label: 'bote' } },
  { id: 'lentejas', nombre: 'Lentejas cocidas', section: 'despensa', unit: 'g', kcal: 100, proteinG: 8, tags: ['planta', 'legumbre'], envase: { size: 400, label: 'bote' } },
  { id: 'alubias', nombre: 'Alubias rojas cocidas', section: 'despensa', unit: 'g', kcal: 95, proteinG: 7, tags: ['planta', 'legumbre'], envase: { size: 400, label: 'bote' } },
  { id: 'tomate_triturado', nombre: 'Tomate triturado', section: 'despensa', unit: 'g', kcal: 30, proteinG: 1.3, tags: P, envase: { size: 400, label: 'bote' } },
  { id: 'leche_coco', nombre: 'Leche de coco ligera', section: 'despensa', unit: 'g', kcal: 75, proteinG: 0.7, tags: P, envase: { size: 400, label: 'lata' } },
  { id: 'caldo_pollo', nombre: 'Caldo de pollo', section: 'despensa', unit: 'g', kcal: 5, proteinG: 0.5, tags: [], envase: { size: 1000, label: 'brik' } },
  { id: 'aceite', nombre: 'Aceite de oliva virgen extra', section: 'despensa', unit: 'g', kcal: 884, proteinG: 0, tags: P },
  { id: 'salsa_soja', nombre: 'Salsa de soja', section: 'despensa', unit: 'g', kcal: 60, proteinG: 8, tags: ['planta', 'gluten', 'fermentado'] },
  { id: 'miel', nombre: 'Miel', section: 'despensa', unit: 'g', kcal: 300, proteinG: 0.3, tags: [] },
  { id: 'mostaza', nombre: 'Mostaza', section: 'despensa', unit: 'g', kcal: 66, proteinG: 4, tags: P },
  { id: 'zumo_limon', nombre: 'Zumo de limón', section: 'despensa', unit: 'g', kcal: 22, proteinG: 0.4, tags: P },
  { id: 'aceitunas', nombre: 'Aceitunas', section: 'despensa', unit: 'g', kcal: 145, proteinG: 1, tags: P, envase: { size: 200, label: 'bote' } },
  { id: 'chucrut', nombre: 'Chucrut', section: 'despensa', unit: 'g', kcal: 20, proteinG: 1, tags: ['planta', 'fermentado'], envase: { size: 350, label: 'tarro' } },
  { id: 'hummus', nombre: 'Hummus', section: 'despensa', unit: 'g', kcal: 170, proteinG: 7, tags: ['planta', 'legumbre'], envase: { size: 240, label: 'tarrina' } },
  { id: 'tahini', nombre: 'Tahini (sésamo)', section: 'despensa', unit: 'g', kcal: 595, proteinG: 17, tags: P },
  { id: 'crema_cacahuete', nombre: 'Crema de cacahuete', section: 'despensa', unit: 'g', kcal: 590, proteinG: 25, tags: ['planta', 'frutos_secos'] },
  { id: 'frutos_secos_mix', nombre: 'Frutos secos naturales', section: 'despensa', unit: 'g', kcal: 600, proteinG: 18, tags: ['planta', 'frutos_secos'], envase: { size: 200, label: 'bolsa' } },
  { id: 'nueces', nombre: 'Nueces', section: 'despensa', unit: 'g', kcal: 650, proteinG: 15, tags: ['planta', 'frutos_secos'], envase: { size: 200, label: 'bolsa' } },
  { id: 'semillas_chia', nombre: 'Semillas de chía', section: 'despensa', unit: 'g', kcal: 490, proteinG: 17, tags: P },
  { id: 'chocolate_negro', nombre: 'Chocolate negro 85 %', section: 'despensa', unit: 'g', kcal: 600, proteinG: 10, tags: P, envase: { size: 100, label: 'tableta' } },
  { id: 'cacao_puro', nombre: 'Cacao puro en polvo', section: 'despensa', unit: 'g', kcal: 230, proteinG: 20, tags: P },
  { id: 'curry', nombre: 'Curry en polvo', section: 'despensa', unit: 'g', kcal: 325, proteinG: 13, tags: P },
  { id: 'pimenton', nombre: 'Pimentón', section: 'despensa', unit: 'g', kcal: 280, proteinG: 14, tags: P },
  { id: 'comino', nombre: 'Comino molido', section: 'despensa', unit: 'g', kcal: 375, proteinG: 18, tags: P },
  { id: 'curcuma', nombre: 'Cúrcuma', section: 'despensa', unit: 'g', kcal: 312, proteinG: 10, tags: P },
  { id: 'jengibre', nombre: 'Jengibre molido', section: 'despensa', unit: 'g', kcal: 335, proteinG: 9, tags: P },
  { id: 'oregano', nombre: 'Orégano', section: 'despensa', unit: 'g', kcal: 265, proteinG: 9, tags: P },
  { id: 'hierbas', nombre: 'Hierbas provenzales', section: 'despensa', unit: 'g', kcal: 260, proteinG: 10, tags: P },
  { id: 'ajo_polvo', nombre: 'Ajo en polvo', section: 'despensa', unit: 'g', kcal: 330, proteinG: 17, tags: P },
  { id: 'canela', nombre: 'Canela', section: 'despensa', unit: 'g', kcal: 247, proteinG: 4, tags: P },
];

const byIngredient = new Map(INGREDIENTS.map(i => [i.id, i]));
export const ingredientById = (id: string): Ingredient | undefined => byIngredient.get(id);

const it = (ingredientId: string, qty: number, flag?: 'principal' | 'hidrato' | 'opcional'): RecipeItem =>
  flag ? { ingredientId, qty, [flag]: true } : { ingredientId, qty };
const vr = (id: string, nombre: string, extra: RecipeItem[], paso: string): Variation => ({ id, nombre, extra, paso });

const BASES: Recipe[] = [
  {
    id: 'pollo_arroz', nombre: 'Pollo al horno con arroz y brócoli', kind: 'base', aparato: 'horno', minContigo: 15, minSolo: 35,
    items: [it('pollo_pechuga', 150, 'principal'), it('arroz', 80, 'hidrato'), it('brocoli', 150), it('aceite', 5)],
    pasos: ['Horno a 200 °C. Pollo en dados en una bandeja con el aceite y sal.', 'Hornea 20 min; los últimos 10 min añade el brócoli congelado en la misma bandeja.', 'Mientras, cuece el arroz en el robot (programa arroz o hervir 12 min) y escúrrelo.', 'Reparte arroz, pollo y brócoli en los tuppers y añade la variación de cada uno.'],
    congelable: true, aptoTupper: true,
    variations: [
      vr('curry', 'Curry suave', [it('curry', 3), it('leche_coco', 50)], 'Mezcla el curry con la leche de coco y riega el tupper.'),
      vr('teriyaki', 'Teriyaki', [it('salsa_soja', 15), it('miel', 8), it('jengibre', 1)], 'Mezcla soja, miel y jengibre y riega el pollo.'),
      vr('pimenton_limon', 'Pimentón y limón', [it('pimenton', 3), it('zumo_limon', 10)], 'Espolvorea pimentón y añade el limón.'),
    ],
  },
  {
    id: 'albondigas_pavo', nombre: 'Albóndigas de pavo al horno con boniato', kind: 'base', aparato: 'horno', minContigo: 20, minSolo: 25,
    items: [it('pavo_picado', 150, 'principal'), it('avena', 15), it('cebolla', 30), it('boniato_dados', 180, 'hidrato'), it('judias_verdes', 120), it('aceite', 5)],
    pasos: ['Horno a 200 °C. Mezcla el pavo con la avena, la cebolla y sal.', 'Forma bolas del tamaño de una nuez y ponlas en una bandeja con papel.', 'En otra bandeja, el boniato y las judías congelados con el aceite.', 'Hornea las dos bandejas 20–25 min.', 'Reparte en tuppers con la variación de cada uno.'],
    congelable: true, aptoTupper: true,
    variations: [
      vr('tomate', 'En salsa de tomate', [it('tomate_triturado', 120), it('oregano', 1)], 'Calienta el tomate con orégano 5 min y cubre las albóndigas.'),
      vr('curry', 'Al curry', [it('curry', 3), it('leche_coco', 50)], 'Calienta la leche de coco con el curry y cubre las albóndigas.'),
      vr('mostaza_miel', 'Mostaza y miel', [it('mostaza', 10), it('miel', 8)], 'Mezcla mostaza y miel y pinta las albóndigas.'),
    ],
  },
  {
    id: 'chili_ternera', nombre: 'Chili de ternera con alubias y arroz', kind: 'base', aparato: 'robot', minContigo: 10, minSolo: 35,
    items: [it('ternera_picada', 130, 'principal'), it('alubias', 100), it('tomate_triturado', 120), it('pimientos', 80), it('cebolla', 40), it('arroz', 70, 'hidrato'), it('comino', 2), it('aceite', 5)],
    pasos: ['Sofríe en el robot la cebolla y los pimientos congelados con el aceite (8 min, 120 °C).', 'Añade la ternera y rehoga 5 min, giro inverso.', 'Añade tomate, alubias escurridas y comino; 20 min a 100 °C.', 'Mientras, cuece el arroz aparte.', 'Reparte con la variación de cada tupper.'],
    congelable: true, aptoTupper: true,
    variations: [
      vr('clasico', 'Clásico', [it('pimenton', 3)], 'Añade el pimentón al servir.'),
      vr('ahumado', 'Ahumado con cacao', [it('pimenton', 4), it('cacao_puro', 3)], 'Mezcla pimentón y cacao en la ración.'),
      vr('mexicano', 'Con maíz', [it('maiz', 40), it('comino', 1)], 'Añade el maíz congelado al tupper; se descongela al calentar.'),
    ],
  },
  {
    id: 'lentejas_pollo', nombre: 'Lentejas guisadas con pollo', kind: 'base', aparato: 'robot', minContigo: 10, minSolo: 30,
    items: [it('pollo_contramuslo', 110, 'principal'), it('lentejas', 150), it('zanahoria', 60), it('cebolla', 40), it('tomate_triturado', 60), it('patata_dados', 120, 'hidrato'), it('pimenton', 2), it('aceite', 5)],
    pasos: ['Sofríe en el robot cebolla y zanahoria congeladas con el aceite (6 min, 120 °C).', 'Añade el pollo en dados y el pimentón; 4 min giro inverso.', 'Añade tomate, patata, lentejas escurridas y 300 ml de agua por cada 2 raciones.', '25 min a 100 °C, giro inverso.', 'Reparte con la variación de cada tupper.'],
    congelable: true, aptoTupper: true,
    variations: [
      vr('clasica', 'Clásica', [it('comino', 1)], 'Nada más: sal y listo.'),
      vr('curry', 'Al curry', [it('curry', 3), it('leche_coco', 40)], 'Mezcla curry y leche de coco en la ración.'),
      vr('espinacas', 'Con espinacas', [it('espinacas', 80)], 'Añade las espinacas congeladas al tupper; se hacen al calentar.'),
    ],
  },
  {
    id: 'pavo_quinoa', nombre: 'Pavo al horno con quinoa y verduras', kind: 'base', aparato: 'horno', minContigo: 15, minSolo: 25,
    items: [it('pavo_pechuga', 150, 'principal'), it('quinoa', 70, 'hidrato'), it('salteado_verduras', 150), it('aceite', 5)],
    pasos: ['Horno a 200 °C. Pavo en tiras con el aceite y sal en una bandeja.', 'En la misma bandeja, el salteado de verduras congelado. Hornea 20 min.', 'Mientras, cuece la quinoa 12 min en el robot o un cazo y escúrrela.', 'Reparte con la variación de cada tupper.'],
    congelable: true, aptoTupper: true,
    variations: [
      vr('provenzal', 'Provenzal', [it('hierbas', 2), it('ajo_polvo', 1)], 'Espolvorea hierbas y ajo.'),
      vr('cajun', 'Cajún', [it('pimenton', 2), it('comino', 1), it('ajo_polvo', 1)], 'Espolvorea la mezcla de especias.'),
      vr('limon', 'Limón y orégano', [it('zumo_limon', 10), it('oregano', 1)], 'Riega con limón y orégano.'),
    ],
  },
  {
    id: 'curry_garbanzos', nombre: 'Curry de pollo y garbanzos con arroz integral', kind: 'base', aparato: 'robot', minContigo: 10, minSolo: 30,
    items: [it('pollo_pechuga', 120, 'principal'), it('garbanzos', 100), it('espinacas', 100), it('tomate_triturado', 80), it('arroz_integral', 70, 'hidrato'), it('curry', 3), it('leche_coco', 50)],
    pasos: ['Pon el arroz integral a cocer aparte (unos 25 min).', 'En el robot, pollo en dados con el curry: 5 min, 120 °C, giro inverso.', 'Añade tomate, leche de coco, garbanzos escurridos y espinacas congeladas.', '15 min a 100 °C, giro inverso.', 'Reparte con la variación de cada tupper.'],
    congelable: true, aptoTupper: true,
    variations: [
      vr('suave', 'Suave con cúrcuma', [it('curcuma', 1)], 'Añade la cúrcuma a la ración.'),
      vr('tikka', 'Estilo tikka', [it('pimenton', 2), it('jengibre', 1), it('comino', 1)], 'Mezcla las especias en la ración.'),
      vr('lima', 'Con limón', [it('zumo_limon', 10)], 'Riega con el limón.'),
    ],
  },
  {
    id: 'bolonesa_pavo', nombre: 'Pasta con boloñesa de pavo', kind: 'base', aparato: 'robot', minContigo: 10, minSolo: 25,
    items: [it('pavo_picado', 130, 'principal'), it('pasta', 85, 'hidrato'), it('tomate_triturado', 150), it('zanahoria', 50), it('cebolla', 40), it('aceite', 5)],
    pasos: ['Sofríe en el robot cebolla y zanahoria congeladas con el aceite (6 min, 120 °C).', 'Añade el pavo y rehoga 5 min, giro inverso.', 'Añade el tomate y 15 min a 100 °C.', 'Mientras, cuece la pasta al dente y escúrrela.', 'Reparte con la variación de cada tupper.'],
    congelable: false, noCongelableMotivo: 'La pasta cocida se ablanda al descongelar.', aptoTupper: true,
    variations: [
      vr('clasica', 'Clásica', [it('oregano', 1)], 'Orégano por encima.'),
      vr('picante', 'Picante', [it('pimenton', 2), it('ajo_polvo', 1)], 'Añade pimentón y ajo.'),
      vr('verduras', 'Con calabacín', [it('calabacin', 80)], 'Añade calabacín congelado al tupper; se hace al calentar.'),
    ],
  },
  {
    id: 'ternera_salteada', nombre: 'Ternera salteada con verduras y arroz', kind: 'base', aparato: 'sarten', minContigo: 20, minSolo: 15,
    items: [it('ternera_tiras', 130, 'principal'), it('arroz', 80, 'hidrato'), it('salteado_verduras', 150), it('aceite', 5)],
    pasos: ['Cuece el arroz en el robot o un cazo.', 'Saltea la ternera en la sartén muy caliente con el aceite, 3–4 min; resérvala.', 'En la misma sartén, el salteado de verduras congelado 6–8 min.', 'Junta ternera y verduras y reparte con el arroz y la variación de cada tupper.'],
    congelable: true, aptoTupper: true,
    variations: [
      vr('soja_jengibre', 'Soja y jengibre', [it('salsa_soja', 15), it('jengibre', 1)], 'Riega con soja y jengibre.'),
      vr('ajo', 'Ajo y pimentón', [it('ajo_polvo', 1), it('pimenton', 2)], 'Espolvorea ajo y pimentón.'),
      vr('satay', 'Satay de cacahuete', [it('crema_cacahuete', 12), it('salsa_soja', 10)], 'Mezcla crema de cacahuete, soja y un poco de agua caliente y riega.'),
    ],
  },
  {
    id: 'pollo_patata_af', nombre: 'Contramuslo con patata en air fryer', kind: 'base', aparato: 'air_fryer', minContigo: 10, minSolo: 40,
    items: [it('pollo_contramuslo', 150, 'principal'), it('patata_dados', 200, 'hidrato'), it('judias_verdes', 120), it('aceite', 5)],
    pasos: ['Patata congelada con la mitad del aceite en la air fryer: 15 min a 200 °C, en lotes que llenen la cesta como mucho a la mitad.', 'Contramuslos con sal y el resto del aceite: 18 min a 190 °C, volteando a mitad.', 'Las judías congeladas, 8 min al microondas o en el último lote.', 'Reparte con la variación de cada tupper.'],
    congelable: true, aptoTupper: true,
    variations: [
      vr('ajo_hierbas', 'Ajo y hierbas', [it('ajo_polvo', 1), it('hierbas', 1)], 'Espolvorea ajo y hierbas.'),
      vr('barbacoa', 'Barbacoa casera', [it('pimenton', 3), it('miel', 5), it('mostaza', 5)], 'Mezcla pimentón, miel y mostaza y pinta el pollo.'),
      vr('mediterraneo', 'Mediterráneo', [it('oregano', 1), it('zumo_limon', 10), it('aceitunas', 15)], 'Orégano, limón y aceitunas por encima.'),
    ],
  },
  {
    id: 'cuscus_pollo', nombre: 'Cuscús con pollo, calabacín y garbanzos', kind: 'base', aparato: 'sarten', minContigo: 15, minSolo: 5,
    items: [it('pollo_pechuga', 140, 'principal'), it('cuscus', 70, 'hidrato'), it('calabacin', 100), it('garbanzos', 60), it('aceite', 5)],
    pasos: ['Hidrata el cuscús con el mismo volumen de agua hirviendo y tápalo 5 min.', 'Saltea el pollo en dados con el aceite 6 min.', 'Añade el calabacín congelado y los garbanzos escurridos, 5 min más.', 'Mezcla con el cuscús y reparte con la variación de cada tupper.'],
    congelable: false, noCongelableMotivo: 'El cuscús se apelmaza al descongelar.', aptoTupper: true,
    variations: [
      vr('marroqui', 'Marroquí', [it('comino', 2), it('canela', 0.5), it('curcuma', 1)], 'Mezcla las especias en la ración.'),
      vr('limon_hierbas', 'Limón y hierbas', [it('zumo_limon', 10), it('hierbas', 1)], 'Riega con limón y hierbas.'),
    ],
  },
  {
    id: 'arroz_salteado_pavo', nombre: 'Arroz salteado con pavo, huevo y guisantes', kind: 'base', aparato: 'sarten', minContigo: 20, minSolo: 15,
    items: [it('pavo_pechuga', 120, 'principal'), it('arroz', 80, 'hidrato'), it('huevo', 1), it('guisantes', 60), it('zanahoria', 40), it('maiz', 30), it('aceite', 5)],
    pasos: ['Cuece el arroz y déjalo enfriar extendido (mejor si es del día anterior).', 'Saltea el pavo en dados con el aceite 5 min; resérvalo.', 'Cuaja los huevos batidos en la sartén y trocéalos.', 'Saltea guisantes, zanahoria y maíz congelados 5 min, añade arroz, pavo y huevo.', 'Reparte con la variación de cada tupper.'],
    congelable: true, aptoTupper: true,
    variations: [
      vr('soja', 'Con soja', [it('salsa_soja', 15)], 'Riega con la soja.'),
      vr('curry', 'Al curry', [it('curry', 2)], 'Espolvorea el curry.'),
      vr('picante', 'Picante con jengibre', [it('pimenton', 2), it('jengibre', 1)], 'Añade pimentón y jengibre.'),
    ],
  },
  {
    id: 'tofu_arroz', nombre: 'Tofu crujiente con arroz integral y brócoli', kind: 'base', aparato: 'air_fryer', minContigo: 10, minSolo: 30,
    items: [it('tofu', 180, 'principal'), it('arroz_integral', 70, 'hidrato'), it('brocoli', 120), it('edamame', 50), it('aceite', 5)],
    pasos: ['Pon el arroz integral a cocer (unos 25 min).', 'Tofu en dados con el aceite en la air fryer: 15 min a 200 °C, agitando a mitad.', 'Brócoli y edamame congelados 6 min al microondas.', 'Reparte con la variación de cada tupper.'],
    congelable: false, noCongelableMotivo: 'El tofu cambia de textura al descongelar.', aptoTupper: true,
    variations: [
      vr('teriyaki', 'Teriyaki', [it('salsa_soja', 15), it('miel', 8), it('jengibre', 1)], 'Mezcla soja, miel y jengibre y riega.'),
      vr('sesamo', 'Sésamo', [it('tahini', 10), it('zumo_limon', 10)], 'Mezcla tahini, limón y agua y riega.'),
      vr('picante', 'Picante', [it('pimenton', 2), it('salsa_soja', 10)], 'Pimentón y soja por encima.'),
    ],
  },
  {
    id: 'hamburguesas_boniato', nombre: 'Hamburguesas de ternera con boniato', kind: 'base', aparato: 'air_fryer', minContigo: 15, minSolo: 30,
    items: [it('ternera_picada', 140, 'principal'), it('boniato_dados', 200, 'hidrato'), it('champinones', 80), it('avena', 10), it('aceite', 5)],
    pasos: ['Mezcla la ternera con la avena y sal; forma hamburguesas de unos 140 g.', 'Boniato congelado con el aceite en la air fryer: 18 min a 200 °C, en lotes.', 'Hamburguesas 10–12 min a 190 °C, volteando a mitad.', 'Champiñones congelados 5 min en la sartén.', 'Reparte con la variación de cada tupper.'],
    congelable: true, aptoTupper: true,
    variations: [
      vr('clasica', 'Ajo y orégano', [it('ajo_polvo', 1), it('oregano', 1)], 'Espolvorea ajo y orégano.'),
      vr('ahumada', 'Ahumada', [it('pimenton', 3)], 'Pimentón por encima.'),
      vr('mostaza', 'Con mostaza', [it('mostaza', 10)], 'Mostaza al servir.'),
    ],
  },
];

const fresh = (id: string, nombre: string, kind: 'cena' | 'comida_finde', aparato: Recipe['aparato'], minContigo: number, minSolo: number, items: RecipeItem[], pasos: string[], extra: Partial<Recipe> = {}): Recipe =>
  ({ id, nombre, kind, aparato, minContigo, minSolo, items, pasos, congelable: false, noCongelableMotivo: 'Se cocina en el momento.', aptoTupper: false, ...extra });

const CENAS: Recipe[] = [
  fresh('tortilla_espinacas', 'Tortilla de espinacas con pan', 'cena', 'sarten', 12, 0,
    [it('huevo', 3, 'principal'), it('espinacas', 100), it('pan_integral', 40, 'hidrato'), it('aceite', 5)],
    ['Saltea las espinacas congeladas 4 min con la mitad del aceite.', 'Bate los huevos con sal y mézclalos con las espinacas.', 'Cuaja la tortilla 3 min por lado con el resto del aceite.', 'Sirve con el pan.']),
  fresh('revuelto_champinones', 'Revuelto de champiñones y pavo', 'cena', 'sarten', 10, 0,
    [it('huevo', 3, 'principal'), it('champinones', 100), it('jamon_pavo', 40), it('pan_integral', 40, 'hidrato'), it('aceite', 5)],
    ['Saltea los champiñones congelados 5 min con el aceite.', 'Añade el pavo en tiras 1 min.', 'Añade los huevos batidos y remueve hasta que cuajen.', 'Sirve con el pan.']),
  fresh('salteado_pollo', 'Salteado de pollo y verduras', 'cena', 'sarten', 15, 0,
    [it('pollo_pechuga', 140, 'principal'), it('salteado_verduras', 200), it('salsa_soja', 10), it('aceite', 5)],
    ['Saltea el pollo en tiras con el aceite 5 min.', 'Añade el salteado congelado y 6–8 min más a fuego fuerte.', 'Riega con la soja y sirve.']),
  fresh('wrap_pollo', 'Wrap de pollo con pimientos', 'cena', 'sarten', 15, 0,
    [it('pollo_pechuga', 120, 'principal'), it('tortilla_trigo', 1, 'hidrato'), it('pimientos', 80), it('yogur', 50), it('pimenton', 1), it('aceite', 5)],
    ['Saltea el pollo en tiras con el pimentón y el aceite 5 min.', 'Añade los pimientos congelados 5 min.', 'Calienta la tortilla, unta el yogur y rellena con el pollo.']),
  fresh('garbanzos_huevo', 'Garbanzos salteados con espinacas y huevo', 'cena', 'sarten', 12, 0,
    [it('huevo', 2, 'principal'), it('garbanzos', 120), it('espinacas', 100), it('comino', 1), it('aceite', 5)],
    ['Saltea las espinacas congeladas 4 min con el aceite.', 'Añade los garbanzos escurridos y el comino, 3 min.', 'Haz un hueco, cuaja los huevos encima tapado 4 min.']),
  fresh('hamburguesa_pavo', 'Hamburguesa de pavo con calabacín en air fryer', 'cena', 'air_fryer', 10, 12,
    [it('pavo_picado', 150, 'principal'), it('pan_integral', 50, 'hidrato'), it('calabacin', 100), it('mostaza', 5)],
    ['Forma una hamburguesa con el pavo y sal.', 'Air fryer 12 min a 190 °C con el calabacín congelado en la misma cesta.', 'Sirve con el pan y la mostaza.']),
  fresh('tofu_salteado', 'Tofu salteado con verduras', 'cena', 'sarten', 15, 0,
    [it('tofu', 180, 'principal'), it('salteado_verduras', 150), it('salsa_soja', 10), it('aceite', 5)],
    ['Dora el tofu en dados con el aceite 6 min.', 'Añade el salteado congelado 6–8 min.', 'Riega con la soja.']),
  fresh('crema_calabaza', 'Crema de calabaza con huevo cocido', 'cena', 'robot', 8, 25,
    [it('huevo', 2, 'principal'), it('calabaza', 250), it('cebolla', 40), it('leche_coco', 40), it('pan_integral', 30, 'hidrato')],
    ['Pon calabaza y cebolla congeladas en el robot con 200 ml de agua: 20 min a 100 °C.', 'Mientras, cuece los huevos 10 min.', 'Añade la leche de coco y tritura 1 min a velocidad alta.', 'Sirve con el huevo troceado y el pan.']),
  fresh('pavo_esparragos', 'Pavo a la plancha con espárragos y patata', 'cena', 'air_fryer', 10, 15,
    [it('pavo_pechuga', 150, 'principal'), it('esparragos', 150), it('patata_dados', 150, 'hidrato'), it('aceite', 5)],
    ['Patata congelada en la air fryer 15 min a 200 °C.', 'Mientras, pavo a la plancha 3 min por lado.', 'Espárragos congelados a la plancha 5 min con el aceite.']),
  fresh('pizza_tortilla', 'Pizza rápida en tortilla', 'cena', 'air_fryer', 8, 8,
    [it('jamon_pavo', 70, 'principal'), it('tortilla_trigo', 1, 'hidrato'), it('tomate_triturado', 60), it('champinones', 60), it('queso_rallado', 20), it('oregano', 1)],
    ['Unta la tortilla con el tomate.', 'Reparte champiñones congelados, pavo y queso; orégano encima.', 'Air fryer 7–8 min a 180 °C.']),
  fresh('shakshuka', 'Huevos en salsa de tomate y pimientos', 'cena', 'sarten', 15, 0,
    [it('huevo', 3, 'principal'), it('tomate_triturado', 150), it('pimientos', 80), it('cebolla', 30), it('comino', 1), it('pan_integral', 40, 'hidrato')],
    ['Sofríe cebolla y pimientos congelados 5 min.', 'Añade tomate y comino, 5 min.', 'Haz huecos, casca los huevos y tapa 5 min.', 'Sirve con el pan.']),
  fresh('pollo_brocoli_af', 'Contramuslo con brócoli en air fryer', 'cena', 'air_fryer', 5, 18,
    [it('pollo_contramuslo', 150, 'principal'), it('brocoli', 150), it('ajo_polvo', 1), it('aceite', 5)],
    ['Contramuslo con sal, ajo y la mitad del aceite.', 'Air fryer 18 min a 190 °C; a los 10 min añade el brócoli congelado con el resto del aceite.', 'Sirve.']),
  fresh('salmon_papillote', 'Salmón en papillote con judías verdes', 'cena', 'horno', 8, 20,
    [it('salmon', 140, 'principal'), it('judias_verdes', 150), it('zumo_limon', 10), it('hierbas', 1), it('patata_dados', 150, 'hidrato')],
    ['Horno a 200 °C.', 'Sobre papel de horno, judías congeladas y el salmón encima con limón y hierbas; cierra bien el paquete.', 'Hornea 20 min con la patata congelada en otra bandeja.', 'Abre el paquete en el plato.'],
    { olorBajo: true }),
  fresh('merluza_af', 'Merluza en air fryer con patata', 'cena', 'air_fryer', 5, 20,
    [it('merluza', 160, 'principal'), it('patata_dados', 150, 'hidrato'), it('pimenton', 1), it('aceite', 5)],
    ['Patata congelada con la mitad del aceite: 15 min a 200 °C.', 'Merluza con pimentón y el resto del aceite encima de la patata: 8 min a 190 °C.', 'Sirve.'],
    { olorBajo: true }),
  fresh('bacalao_papillote', 'Bacalao en papillote con verduras', 'cena', 'horno', 8, 20,
    [it('bacalao', 160, 'principal'), it('pimientos', 80), it('calabacin', 100), it('aceite', 5), it('pan_integral', 40, 'hidrato')],
    ['Horno a 200 °C.', 'Sobre papel de horno, pimientos y calabacín congelados y el bacalao encima con el aceite; cierra el paquete.', 'Hornea 20 min.', 'Sirve con el pan.'],
    { olorBajo: true }),
];

const FINDE: Recipe[] = [
  fresh('pasta_pollo_champinones', 'Pasta con pollo y champiñones', 'comida_finde', 'sarten', 20, 0,
    [it('pollo_pechuga', 140, 'principal'), it('pasta', 85, 'hidrato'), it('champinones', 100), it('leche_coco', 40), it('aceite', 5)],
    ['Cuece la pasta.', 'Saltea el pollo con el aceite 5 min y añade los champiñones congelados 5 min.', 'Añade la leche de coco y la pasta escurrida; mezcla 1 min.']),
  fresh('risotto_pavo', 'Arroz meloso de pavo y guisantes', 'comida_finde', 'robot', 10, 20,
    [it('pavo_pechuga', 130, 'principal'), it('arroz', 80, 'hidrato'), it('guisantes', 80), it('caldo_pollo', 250), it('queso_rallado', 10), it('aceite', 5)],
    ['Rehoga en el robot el pavo en dados con el aceite 4 min, giro inverso.', 'Añade arroz, guisantes congelados y caldo: 18 min a 100 °C, giro inverso.', 'Añade el queso, mezcla y deja reposar 2 min.']),
  fresh('fajitas_ternera', 'Fajitas de ternera', 'comida_finde', 'sarten', 15, 0,
    [it('ternera_tiras', 130, 'principal'), it('tortilla_trigo', 2, 'hidrato'), it('pimientos', 120), it('cebolla', 40), it('comino', 1), it('pimenton', 1), it('aceite', 5)],
    ['Saltea cebolla y pimientos congelados con el aceite 6 min.', 'Añade la ternera con las especias, 3–4 min a fuego fuerte.', 'Calienta las tortillas y rellena.']),
  fresh('poke_pollo', 'Bol de arroz con pollo y edamame', 'comida_finde', 'sarten', 20, 0,
    [it('pollo_pechuga', 140, 'principal'), it('arroz', 80, 'hidrato'), it('edamame', 60), it('maiz', 40), it('salsa_soja', 10), it('aceite', 5)],
    ['Cuece el arroz.', 'Pollo a la plancha con el aceite y córtalo en tiras.', 'Edamame y maíz congelados 4 min al microondas.', 'Monta el bol y riega con la soja.']),
  fresh('huevos_rotos', 'Huevos rotos con patata y pimientos en air fryer', 'comida_finde', 'air_fryer', 10, 20,
    [it('huevo', 2, 'principal'), it('patata_dados', 250, 'hidrato'), it('pimientos', 80), it('jamon_pavo', 30), it('aceite', 5)],
    ['Patata y pimientos congelados con el aceite: 18 min a 200 °C.', 'Fríe o haz los huevos a la plancha.', 'Pon los huevos encima con el pavo y rómpelos.']),
  fresh('chili_rapido', 'Chili rápido de pavo con arroz', 'comida_finde', 'sarten', 20, 0,
    [it('pavo_picado', 140, 'principal'), it('alubias', 100), it('tomate_triturado', 120), it('arroz', 70, 'hidrato'), it('comino', 1), it('aceite', 5)],
    ['Cuece el arroz.', 'Dora el pavo con el aceite 5 min.', 'Añade tomate, alubias y comino; 10 min.']),
];

const simple = (id: string, nombre: string, kind: 'snack' | 'batido' | 'pre' | 'refuerzo', items: RecipeItem[], pasos: string[], guardia = false): Recipe =>
  ({ id, nombre, kind, aparato: 'ninguno', minContigo: 3, minSolo: 0, items, pasos, congelable: false, noCongelableMotivo: 'Sin cocinar.', aptoTupper: false, ...(guardia ? { guardia: true } : {}) });

const SNACKS: Recipe[] = [
  simple('yogur_frutos_rojos', 'Yogur con frutos rojos y avena', 'snack', [it('yogur', 125), it('frutos_rojos', 80), it('avena', 40, 'hidrato')], ['Pon el yogur en un bol.', 'Añade los frutos rojos congelados (se descongelan en 10 min).', 'Termina con la avena.']),
  simple('queso_batido_platano', 'Queso batido con plátano y avena', 'snack', [it('queso_batido', 200), it('platano', 1), it('avena', 30, 'hidrato')], ['Pon el queso batido en un bol.', 'Corta el plátano en rodajas.', 'Añade la avena, mezcla y listo.']),
  simple('tortitas_cacahuete', 'Tortitas de arroz con crema de cacahuete', 'snack', [it('tortitas_arroz', 30, 'hidrato'), it('crema_cacahuete', 20)], ['Saca tres tortitas.', 'Úntalas con la crema de cacahuete.', 'Listo; no necesita nevera.'], true),
  simple('frutos_secos_manzana', 'Frutos secos y manzana', 'snack', [it('frutos_secos_mix', 35, 'hidrato'), it('manzana', 1)], ['Pesa un puñado de frutos secos.', 'Lleva la manzana entera.', 'Listo; no necesita nevera.'], true),
  simple('tostada_pavo', 'Tostada con pavo y aceite', 'snack', [it('pan_integral', 70, 'hidrato'), it('jamon_pavo', 50), it('aceite', 5)], ['Tuesta el pan.', 'Riega con el aceite.', 'Pon el pavo encima.']),
  simple('hummus_tortitas', 'Hummus con tortitas de arroz', 'snack', [it('hummus', 70), it('tortitas_arroz', 30, 'hidrato')], ['Saca tres tortitas.', 'Unta el hummus.', 'Listo.']),
  simple('kefir_avena', 'Kéfir con avena y canela', 'snack', [it('kefir', 200), it('avena', 40, 'hidrato'), it('canela', 0.5)], ['Sirve el kéfir en un vaso o bol.', 'Añade la avena.', 'Canela por encima.']),
  simple('barrita_platano', 'Barrita de avena, plátano y frutos secos', 'snack', [it('barrita_avena', 1), it('platano', 1), { ingredientId: 'frutos_secos_mix', qty: 20, hidrato: true, opcional: true }], ['Coge una barrita.', 'Coge un plátano (y un puñado de frutos secos si los lleva).', 'Listo; no necesita nevera.'], true),
  simple('huevos_naranja', 'Huevos cocidos, pan y naranja', 'snack', [it('huevo', 2), it('naranja', 1), it('pan_integral', 50, 'hidrato')], ['Cuece los huevos 10 min (o usa los que tengas cocidos).', 'Pélalos.', 'Acompaña con el pan y la naranja.']),
  simple('chocolate_nueces', 'Chocolate negro y nueces', 'snack', [it('chocolate_negro', 20), it('nueces', 25, 'hidrato'), it('pera', 1)], ['Dos onzas de chocolate.', 'Un puñado pequeño de nueces.', 'Lleva la pera entera; no necesita nevera.'], true),
  simple('edamame_sal', 'Edamame con sal y tortitas', 'snack', [it('edamame', 100), it('chucrut', 30), it('tortitas_arroz', 30, 'hidrato')], ['Edamame congelado 4 min al microondas.', 'Sal por encima.', 'Acompaña con un poco de chucrut y las tortitas.']),
  simple('kiwi_queso', 'Queso batido con kiwi, avena y chía', 'snack', [it('queso_batido', 150), it('kiwi', 2), it('avena', 30, 'hidrato'), it('semillas_chia', 5)], ['Pon el queso batido en un bol.', 'Añade el kiwi en trozos y la avena.', 'Chía por encima.']),
];

const BATIDO: Recipe = simple('batido', 'Batido de proteína con avena y plátano', 'batido',
  [it('proteina_wpi', 30), it('leche', 250), it('avena', 40, 'hidrato'), it('platano', 1), it('crema_cacahuete', 15, 'opcional')],
  ['Pon en la batidora la leche, la proteína, la avena, el plátano y la crema de cacahuete si la lleva.', 'Bate 30 segundos.', 'Bébelo en la media hora siguiente al entreno.']);

const PRES: Recipe[] = [
  simple('pre_platano', 'Plátano y tortita de arroz', 'pre', [it('platano', 1), it('tortitas_arroz', 10)], ['Coge un plátano.', 'Y una tortita de arroz.', 'Tómalo 20–30 min antes de entrenar.']),
  simple('pre_tostada_miel', 'Tostada con miel', 'pre', [it('pan_integral', 40), it('miel', 10)], ['Tuesta el pan.', 'Unta la miel.', 'Tómalo 20–30 min antes de entrenar.']),
  simple('pre_tortitas_miel', 'Tortitas de arroz con miel', 'pre', [it('tortitas_arroz', 15), it('miel', 8)], ['Saca dos tortitas.', 'Un hilo de miel.', 'Tómalo 20–30 min antes de entrenar.']),
];

/** Refuerzo: solo cuando el menú no llega a las kcal del objetivo; unas 450–500 kcal. */
const REFUERZOS: Recipe[] = [
  simple('refuerzo_batido', 'Batido de refuerzo: leche, avena, plátano y crema de cacahuete', 'refuerzo',
    [it('leche', 250), it('avena', 50), it('platano', 1), it('crema_cacahuete', 15, 'opcional')],
    ['Pon en la batidora la leche, la avena, el plátano y la crema de cacahuete si la lleva.', 'Bate 30 segundos.', 'Tómalo cuando mejor te venga: a media tarde o de recena.']),
  simple('refuerzo_tostadas', 'Tostadas con crema de cacahuete, plátano y miel', 'refuerzo',
    [it('pan_integral', 80), it('crema_cacahuete', 20), it('platano', 1), it('miel', 10)],
    ['Tuesta el pan.', 'Unta la crema de cacahuete y pon el plátano en rodajas.', 'Un hilo de miel por encima.']),
  simple('refuerzo_arroz_leche', 'Arroz con leche exprés con canela', 'refuerzo',
    [it('arroz', 50), it('leche', 300), it('miel', 15), it('canela', 1)],
    ['Cuece el arroz en la leche a fuego suave 20 min, removiendo de vez en cuando.', 'Endulza con la miel y espolvorea canela.', 'Aguanta 2 días en la nevera.']),
];

export const RECIPES: Recipe[] = [...BASES, ...CENAS, ...FINDE, ...SNACKS, BATIDO, ...PRES, ...REFUERZOS];
const byRecipe = new Map(RECIPES.map(r => [r.id, r]));
export const recipeById = (id: string): Recipe | undefined => byRecipe.get(id);

/** Etiquetas que se pueden excluir desde Ajustes. */
export const DIET_TAGS: { tag: Tag; label: string }[] = [
  { tag: 'atun', label: 'Atún' },
  { tag: 'pescado', label: 'Pescado' },
  { tag: 'cerdo', label: 'Cerdo' },
  { tag: 'frutos_secos', label: 'Frutos secos' },
  { tag: 'huevo', label: 'Huevo' },
  { tag: 'gluten', label: 'Gluten' },
  { tag: 'legumbre', label: 'Legumbres' },
  { tag: 'lactosa', label: 'Lactosa' },
  { tag: 'fermentado', label: 'Fermentados' },
  { tag: 'setas', label: 'Setas y champiñones' },
];
