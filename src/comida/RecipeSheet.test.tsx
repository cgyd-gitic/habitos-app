import { render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import { DEFAULT_DIET } from '@domain/menuPlan.ts';
import { RecipeSheet } from './RecipeSheet';

test('con aceite extra, la receta lo suma y dice cuándo echarlo', () => {
  render(<RecipeSheet meal={{ recipeId: 'pollo_arroz', variationId: 'pimenton_limon', factor: 1, aceiteG: 10 }} prefs={DEFAULT_DIET} onClose={() => {}} />);
  expect(screen.getByText('Aceite de oliva virgen extra').nextSibling).toHaveTextContent('15 g');
  expect(screen.getByText('Al servir, riega con 10 g más de aceite de oliva en crudo (una cucharada; ya está en los ingredientes).')).toBeVisible();
});

test('sin aceite extra no aparece ese paso', () => {
  render(<RecipeSheet meal={{ recipeId: 'pollo_arroz', variationId: 'pimenton_limon', factor: 1 }} prefs={DEFAULT_DIET} onClose={() => {}} />);
  expect(screen.queryByText(/Al servir, riega/)).toBeNull();
});

test('lo que va por piezas lleva «ud»', () => {
  render(<RecipeSheet meal={{ recipeId: 'fajitas_ternera', factor: 1, hidratoFactor: 1.6 }} prefs={DEFAULT_DIET} onClose={() => {}} />);
  expect(screen.getByText('Tortillas de trigo integrales').nextSibling).toHaveTextContent(/^3 ud$/);
});
