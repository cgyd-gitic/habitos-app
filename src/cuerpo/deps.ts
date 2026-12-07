import type { ArmMode, Measurement } from '@domain/bodyMeasure.ts';
import type { CuerpoData } from '../data/cuerpoRepo';

/** Lo que la pantalla Cuerpo necesita de los datos (Supabase o demo). Las fotos van aparte: viven en el dispositivo. */
export interface CuerpoDeps {
  load(today: string): Promise<CuerpoData>;
  saveMeasure(m: Measurement): Promise<void>;
  saveArmMode(mode: ArmMode): Promise<void>;
}
