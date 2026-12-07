// Catálogo de ejercicios de la sesión de fuerza: solo material de box, sin banco.
import type { Group, Pattern } from './wodParse.ts';

export type Slot = 'principal_pierna' | 'principal_gluteo' | 'hombro' | 'biceps' | 'triceps' | 'acc_pierna' | 'acc_gluteo';
export type Carga = 'barra' | 'mancuerna' | 'kettlebell' | 'corporal';
export interface CatalogExercise { id: string; nombre: string; slots: Slot[]; grupos: Group[]; patron: Pattern; material: string; axial: boolean; carga: Carga }

export const STEP_KG: Record<Carga, number> = { barra: 2.5, mancuerna: 2.5, kettlebell: 4, corporal: 0 };
export const LATERAL_ID = 'elevaciones_laterales';

const e = (id: string, nombre: string, slots: Slot[], grupos: Group[], patron: Pattern, material: string, carga: Carga, axial = false): CatalogExercise =>
  ({ id, nombre, slots, grupos, patron, material, axial, carga });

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
  e('bulgara_mancuernas', 'Sentadilla búlgara con mancuernas', ['acc_pierna', 'acc_gluteo'], ['cuadriceps', 'gluteo'], 'sentadilla', 'mancuernas y cajón', 'mancuerna'),
  e('zancadas', 'Zancadas con mancuernas', ['acc_pierna'], ['cuadriceps', 'gluteo'], 'sentadilla', 'mancuernas', 'mancuerna'),
  e('step_up', 'Step-up al cajón', ['acc_pierna', 'acc_gluteo'], ['cuadriceps', 'gluteo'], 'sentadilla', 'mancuernas y cajón', 'mancuerna'),
  e('empuje_trineo', 'Empuje de trineo', ['acc_pierna'], ['cuadriceps', 'gluteo', 'gemelo'], 'otro', 'trineo', 'corporal'),
  e('gemelo_mancuerna', 'Gemelo de pie con mancuerna', ['acc_pierna'], ['gemelo'], 'otro', 'mancuerna y disco', 'mancuerna'),
  // Accesorio glúteo
  e('peso_muerto_una_pierna', 'Peso muerto a una pierna', ['acc_gluteo'], ['gluteo', 'isquios'], 'bisagra', 'kettlebell', 'kettlebell'),
  e('hip_extension_ghd', 'Hip extension en GHD', ['acc_gluteo'], ['gluteo', 'isquios'], 'bisagra', 'GHD', 'corporal'),
  e('puente_una_pierna', 'Puente de glúteo a una pierna', ['acc_gluteo'], ['gluteo'], 'bisagra', 'ninguno', 'corporal'),
];

const INDEX = new Map(CATALOG.map(x => [x.id, x]));
export const byId = (id: string) => INDEX.get(id);
export const optionsFor = (slot: Slot, nonAxial: boolean) => CATALOG.filter(x => x.slots.includes(slot) && (!nonAxial || !x.axial));
