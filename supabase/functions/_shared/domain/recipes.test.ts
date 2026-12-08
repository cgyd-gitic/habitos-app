import { describe, expect, it } from 'vitest';
import { DIET_TAGS, INGREDIENTS, RECIPES, ingredientById, type Recipe } from './recipes';

const ingsOf = (r: Recipe) => [...r.items, ...(r.variations ?? []).flatMap(v => v.extra)].map(i => ingredientById(i.ingredientId)!);
const ofKind = (k: Recipe['kind']) => RECIPES.filter(r => r.kind === k);

describe('recetario', () => {
  it('ids únicos', () => {
    expect(new Set(INGREDIENTS.map(i => i.id)).size).toBe(INGREDIENTS.length);
    expect(new Set(RECIPES.map(r => r.id)).size).toBe(RECIPES.length);
    const vids = RECIPES.flatMap(r => (r.variations ?? []).map(v => `${r.id}/${v.id}`));
    expect(new Set(vids).size).toBe(vids.length);
  });

  it('todo ingrediente referenciado existe', () => {
    RECIPES.forEach(r => [...r.items, ...(r.variations ?? []).flatMap(v => v.extra)].forEach(i =>
      expect(ingredientById(i.ingredientId), `${r.id} → ${i.ingredientId}`).toBeDefined()));
  });

  it('la verdura siempre es congelada y no hay verdura fresca', () => {
    INGREDIENTS.filter(i => i.section === 'verdura_congelada').forEach(i => expect(i.congelado, i.id).toBe(true));
    INGREDIENTS.filter(i => i.section !== 'lacteos').forEach(i => expect(i.nombre, i.id).not.toMatch(/fresc/i));
    INGREDIENTS.filter(i => i.section === 'verdura_congelada').forEach(i => expect(i.nombre, i.id).toMatch(/congelad/i));
  });

  it('el pescado solo va en cenas de olor bajo y nunca en tupper', () => {
    const fish = RECIPES.filter(r => ingsOf(r).some(i => i.tags.includes('pescado')));
    fish.forEach(r => {
      expect(r.kind, r.id).toBe('cena');
      expect(r.aptoTupper, r.id).toBe(false);
      expect(r.olorBajo, r.id).toBe(true);
    });
    expect(fish.length).toBeGreaterThanOrEqual(3);
  });

  it('bases: variaciones, tupper y motivo si no se congelan', () => {
    ofKind('base').forEach(r => {
      expect(r.variations?.length ?? 0, r.id).toBeGreaterThanOrEqual(2);
      expect(r.variations!.length, r.id).toBeLessThanOrEqual(4);
      expect(r.aptoTupper, r.id).toBe(true);
      if (!r.congelable) expect(r.noCongelableMotivo, r.id).toBeTruthy();
    });
    expect(ofKind('base').filter(r => r.congelable).length).toBeGreaterThanOrEqual(6);
  });

  it('tamaño mínimo del catálogo', () => {
    expect(ofKind('base').length).toBeGreaterThanOrEqual(12);
    expect(ofKind('cena').length).toBeGreaterThanOrEqual(15);
    expect(ofKind('comida_finde').length).toBeGreaterThanOrEqual(6);
    expect(ofKind('snack').length).toBeGreaterThanOrEqual(10);
    expect(ofKind('snack').filter(r => r.guardia).length).toBeGreaterThanOrEqual(3);
    expect(ofKind('batido').length).toBe(1);
    expect(ofKind('pre').length).toBeGreaterThanOrEqual(3);
  });

  it('tiempos: cena ≤ 20 min y comida de fin de semana ≤ 30 min contigo', () => {
    ofKind('cena').forEach(r => expect(r.minContigo, r.id).toBeLessThanOrEqual(20));
    ofKind('comida_finde').forEach(r => expect(r.minContigo, r.id).toBeLessThanOrEqual(30));
  });

  it('todo ingrediente con lactosa tiene alternativa sin lactosa', () => {
    INGREDIENTS.filter(i => i.tags.includes('lactosa')).forEach(i => {
      const alt = ingredientById(i.sinLactosaAlt ?? '');
      expect(alt, i.id).toBeDefined();
      expect(alt!.tags, i.id).not.toContain('lactosa');
    });
    expect(INGREDIENTS.some(i => i.tags.includes('lactosa'))).toBe(true);
  });

  it('bases, cenas y comidas de fin de semana tienen un único ingrediente principal', () => {
    RECIPES.filter(r => ['base', 'cena', 'comida_finde'].includes(r.kind)).forEach(r =>
      expect(r.items.filter(i => i.principal).length, r.id).toBe(1));
  });

  it('al menos 30 plantas distintas en el catálogo', () => {
    expect(INGREDIENTS.filter(i => i.tags.includes('planta')).length).toBeGreaterThanOrEqual(30);
  });

  it('entre 3 y 8 pasos por receta', () => {
    RECIPES.forEach(r => {
      expect(r.pasos.length, r.id).toBeGreaterThanOrEqual(3);
      expect(r.pasos.length, r.id).toBeLessThanOrEqual(8);
    });
  });

  it('las etiquetas de Ajustes no incluyen «planta»', () => {
    expect(DIET_TAGS.map(t => t.tag)).not.toContain('planta');
    expect(DIET_TAGS.length).toBeGreaterThanOrEqual(5);
  });
});
