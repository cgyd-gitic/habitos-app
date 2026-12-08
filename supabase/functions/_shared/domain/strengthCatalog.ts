// Catálogo de ejercicios de la sesión de fuerza: material de box, sin banco, y opciones para congresos
// (con mancuernas o sin material).
import type { Group, Pattern } from './wodParse.ts';
import type { Equipment } from './week.ts';

export type Slot = 'principal_pierna' | 'principal_gluteo' | 'hombro' | 'biceps' | 'triceps' | 'acc_pierna' | 'acc_gluteo';
export type Carga = 'barra' | 'mancuerna' | 'kettlebell' | 'corporal';
/** Material mínimo: «box» solo en el box; «mancuernas» también en un gimnasio de hotel; «nada» en cualquier sitio. */
export type Kit = 'box' | 'mancuernas' | 'nada';
export interface CatalogExercise {
  id: string; nombre: string; slots: Slot[]; grupos: Group[]; patron: Pattern; material: string; axial: boolean; carga: Carga;
  kit: Kit;
  /** Solo para cuando no estás en el box (congresos): en el box hay opciones mejores. */
  viaje?: boolean;
}

export const STEP_KG: Record<Carga, number> = { barra: 2.5, mancuerna: 2.5, kettlebell: 4, corporal: 0 };
export const LATERAL_ID = 'elevaciones_laterales';

const KIT_OF: Record<string, Kit> = {
  hip_thrust_mancuerna: 'mancuernas', press_mancuernas: 'mancuernas', elevaciones_laterales: 'mancuernas',
  curl_mancuernas: 'mancuernas', curl_martillo: 'mancuernas', extension_mancuerna: 'mancuernas',
  bulgara_mancuernas: 'mancuernas', zancadas: 'mancuernas', step_up: 'mancuernas', gemelo_mancuerna: 'mancuernas',
  flexiones_diamante: 'nada', puente_una_pierna: 'nada',
};
const e = (id: string, nombre: string, slots: Slot[], grupos: Group[], patron: Pattern, material: string, carga: Carga, axial = false): CatalogExercise =>
  ({ id, nombre, slots, grupos, patron, material, axial, carga, kit: KIT_OF[id] ?? 'box' });
const viaje = (id: string, nombre: string, slots: Slot[], grupos: Group[], patron: Pattern, material: string, carga: Carga, kit: Kit): CatalogExercise =>
  ({ id, nombre, slots, grupos, patron, material, axial: false, carga, kit, viaje: true });

export const CATALOG: CatalogExercise[] = [
  // Principal pierna
  e('back_squat', 'Back squat', ['principal_pierna'], ['cuadriceps', 'gluteo'], 'sentadilla', 'barra y rack', 'barra', true),
  e('front_squat', 'Front squat', ['principal_pierna'], ['cuadriceps', 'gluteo'], 'sentadilla', 'barra y rack', 'barra', true),
  e('box_squat', 'Box squat', ['principal_pierna'], ['cuadriceps', 'gluteo'], 'sentadilla', 'barra, rack y cajón', 'barra', true),
  e('bulgara_barra', 'Sentadilla búlgara con barra', ['principal_pierna'], ['cuadriceps', 'gluteo'], 'sentadilla', 'barra, rack y cajón', 'barra'),
  e('goblet_squat', 'Goblet squat con kettlebell', ['principal_pierna'], ['cuadriceps', 'gluteo'], 'sentadilla', 'kettlebell', 'kettlebell'),
  // Principal glúteo
  e('hip_thrust', 'Hip thrust con barra', ['principal_gluteo'], ['gluteo', 'isquios'], 'bisagra', 'barra y cajón', 'barra'),
  e('peso_muerto_rumano', 'Peso muerto rumano', ['principal_gluteo'], ['gluteo', 'isquios'], 'bisagra', 'barra', 'barra', true),
  e('peso_muerto', 'Peso muerto convencional', ['principal_gluteo'], ['gluteo', 'isquios', 'espalda'], 'bisagra', 'barra', 'barra', true),
  e('peso_muerto_sumo', 'Peso muerto sumo', ['principal_gluteo'], ['gluteo', 'isquios', 'cuadriceps'], 'bisagra', 'barra', 'barra', true),
  e('hip_thrust_mancuerna', 'Hip thrust a una pierna con mancuerna', ['principal_gluteo'], ['gluteo', 'isquios'], 'bisagra', 'mancuerna y cajón', 'mancuerna'),
  // Hombro
  e('press_estricto', 'Press estricto', ['hombro'], ['hombro', 'triceps'], 'empuje', 'barra y rack', 'barra'),
  e('press_mancuernas', 'Press con mancuernas de pie', ['hombro'], ['hombro', 'triceps'], 'empuje', 'mancuernas', 'mancuerna'),
  e('z_press_kb', 'Z-press con kettlebells', ['hombro'], ['hombro', 'triceps', 'core'], 'empuje', 'kettlebells', 'kettlebell'),
  e(LATERAL_ID, 'Elevaciones laterales', ['hombro'], ['hombro'], 'otro', 'mancuernas', 'mancuerna'),
  // Bíceps
  e('curl_barra', 'Curl con barra', ['biceps'], ['biceps'], 'tiron', 'barra', 'barra'),
  e('curl_mancuernas', 'Curl con mancuernas', ['biceps'], ['biceps'], 'tiron', 'mancuernas', 'mancuerna'),
  e('curl_martillo', 'Curl martillo', ['biceps'], ['biceps'], 'tiron', 'mancuernas', 'mancuerna'),
  e('dominadas_supinas', 'Dominadas supinas', ['biceps'], ['biceps', 'espalda'], 'tiron', 'barra de dominadas', 'corporal'),
  // Tríceps
  e('fondos_anillas', 'Fondos en anillas', ['triceps'], ['triceps', 'pecho', 'hombro'], 'empuje', 'anillas', 'corporal'),
  e('extension_mancuerna', 'Extensión por encima con mancuerna', ['triceps'], ['triceps'], 'empuje', 'mancuerna', 'mancuerna'),
  e('extension_banda', 'Extensión de tríceps con banda', ['triceps'], ['triceps'], 'empuje', 'banda', 'corporal'),
  e('flexiones_diamante', 'Flexiones diamante', ['triceps'], ['triceps', 'pecho'], 'empuje', 'ninguno', 'corporal'),
  // Accesorio pierna
  e('bulgara_mancuernas', 'Sentadilla búlgara con mancuernas', ['acc_pierna', 'acc_gluteo'], ['cuadriceps', 'gluteo'], 'sentadilla', 'mancuernas y cajón o silla', 'mancuerna'),
  e('zancadas', 'Zancadas con mancuernas', ['acc_pierna'], ['cuadriceps', 'gluteo'], 'sentadilla', 'mancuernas', 'mancuerna'),
  e('step_up', 'Step-up al cajón', ['acc_pierna', 'acc_gluteo'], ['cuadriceps', 'gluteo'], 'sentadilla', 'mancuernas y cajón', 'mancuerna'),
  e('empuje_trineo', 'Empuje de trineo', ['acc_pierna'], ['cuadriceps', 'gluteo', 'gemelo'], 'otro', 'trineo', 'corporal'),
  e('gemelo_mancuerna', 'Gemelo de pie con mancuerna', ['acc_pierna'], ['gemelo'], 'otro', 'mancuerna y un escalón', 'mancuerna'),
  // Accesorio glúteo
  e('peso_muerto_una_pierna', 'Peso muerto a una pierna', ['acc_gluteo'], ['gluteo', 'isquios'], 'bisagra', 'kettlebell', 'kettlebell'),
  e('hip_extension_ghd', 'Hip extension en GHD', ['acc_gluteo'], ['gluteo', 'isquios'], 'bisagra', 'GHD', 'corporal'),
  e('puente_una_pierna', 'Puente de glúteo a una pierna', ['acc_gluteo'], ['gluteo'], 'bisagra', 'ninguno', 'corporal'),
  // Congresos: con mancuernas (gimnasio de hotel) o sin material.
  viaje('goblet_mancuerna', 'Goblet squat con mancuerna', ['principal_pierna'], ['cuadriceps', 'gluteo'], 'sentadilla', 'una mancuerna', 'mancuerna', 'mancuernas'),
  viaje('rumano_mancuernas', 'Peso muerto rumano con mancuernas', ['principal_gluteo'], ['gluteo', 'isquios'], 'bisagra', 'mancuernas', 'mancuerna', 'mancuernas'),
  viaje('bulgara_corporal', 'Sentadilla búlgara sin peso (pie atrás en una silla)', ['principal_pierna', 'acc_pierna'], ['cuadriceps', 'gluteo'], 'sentadilla', 'una silla', 'corporal', 'nada'),
  viaje('hip_thrust_suelo', 'Hip thrust a una pierna (espalda en la cama o el sofá)', ['principal_gluteo'], ['gluteo', 'isquios'], 'bisagra', 'ninguno', 'corporal', 'nada'),
  viaje('flexiones_pike', 'Flexiones pike', ['hombro'], ['hombro', 'triceps'], 'empuje', 'ninguno', 'corporal', 'nada'),
  viaje('remo_mesa', 'Remo invertido bajo una mesa firme', ['biceps'], ['biceps', 'espalda'], 'tiron', 'una mesa firme', 'corporal', 'nada'),
  viaje('fondos_silla', 'Fondos en una silla', ['triceps'], ['triceps', 'pecho', 'hombro'], 'empuje', 'una silla', 'corporal', 'nada'),
  viaje('zancadas_corporal', 'Zancadas sin peso', ['acc_pierna'], ['cuadriceps', 'gluteo'], 'sentadilla', 'ninguno', 'corporal', 'nada'),
];

const INDEX = new Map(CATALOG.map(x => [x.id, x]));
export const byId = (id: string) => INDEX.get(id);
/** Kits que valen con un equipamiento; null = en el box (todo menos lo de viaje). */
export const kitsFor = (equipment: Equipment | null): Kit[] | null =>
  equipment === 'nada' ? ['nada'] : equipment ? ['mancuernas', 'nada'] : null;

export function optionsFor(slot: Slot, nonAxial: boolean, equipment: Equipment | null = null): CatalogExercise[] {
  const kits = kitsFor(equipment);
  const fits = (x: CatalogExercise) => x.slots.includes(slot) && (kits ? kits.includes(x.kit) : !x.viaje);
  const all = CATALOG.filter(fits);
  // Fuera del box: primero lo que usa mancuernas (si las hay) y, dentro, lo pensado para viaje.
  const rank = (x: CatalogExercise) => (x.kit === 'mancuernas' ? 0 : 2) + (x.viaje ? 0 : 1);
  if (kits) all.sort((a, b) => rank(a) - rank(b));
  const safe = all.filter(x => !nonAxial || !x.axial);
  return safe.length ? safe : all;
}
