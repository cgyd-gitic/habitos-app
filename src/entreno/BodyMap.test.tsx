import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { GROUPS, type Group } from '@domain/wodParse.ts';
import { BodyMap, level } from './BodyMap';

const detail = (over: Partial<Record<Group, number>> = {}) =>
  Object.fromEntries(GROUPS.map(g => [g, over[g] ?? 0])) as Record<Group, number>;

describe('level', () => {
  it('cuantiza en los límites', () => {
    expect([0, 0.5, 2.9, 3, 5.9, 6, 9.9, 10, 14.9, 15, 30].map(level)).toEqual([0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
  });
});

describe('BodyMap', () => {
  it('colorea cada región por su nivel con etiqueta accesible', () => {
    const { container } = render(<BodyMap detail={detail({ gluteo: 10.5 })} />);
    const glutes = container.querySelectorAll('[data-group="gluteo"]');
    expect(glutes.length).toBeGreaterThan(0);
    glutes.forEach(r => {
      expect(r).toHaveAttribute('data-level', '4');
      expect(r).toHaveAttribute('aria-label', 'Glúteo: 10,5 series');
    });
    container.querySelectorAll('[data-group="pecho"]').forEach(r => expect(r).toHaveAttribute('data-level', '0'));
  });

  it('dibuja todos los grupos entre las dos vistas', () => {
    const { container } = render(<BodyMap detail={detail()} />);
    for (const g of GROUPS) expect(container.querySelector(`[data-group="${g}"]`)).not.toBeNull();
    expect(screen.getByText('Delante')).toBeInTheDocument();
    expect(screen.getByText('Detrás')).toBeInTheDocument();
  });

  it('dibuja líneas anatómicas que no se pueden tocar', () => {
    const { container } = render(<BodyMap detail={detail()} />);
    for (const svg of container.querySelectorAll('svg')) {
      const lines = svg.querySelectorAll('.bm-line');
      expect(lines.length).toBeGreaterThan(0);
      lines.forEach(l => { expect(l).not.toHaveAttribute('role'); expect(l).not.toHaveAttribute('data-group'); });
    }
  });

  it('al tocar una región muestra su detalle', async () => {
    const { container } = render(<BodyMap detail={detail({ gluteo: 10.5 })} />);
    await userEvent.click(container.querySelector('[data-group="gluteo"]')!);
    expect(screen.getByRole('status')).toHaveTextContent('Glúteo · 10,5 series');
  });

  it('incluye una tabla con una fila por grupo', () => {
    render(<BodyMap detail={detail({ hombro: 4 })} />);
    const table = screen.getByRole('table');
    expect(within(table).getAllByRole('row')).toHaveLength(GROUPS.length + 1);
    expect(within(table).getByText('Hombro').closest('tr')).toHaveTextContent('4');
  });
});
