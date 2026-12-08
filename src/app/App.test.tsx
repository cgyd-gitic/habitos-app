import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App';

test('muestra las 5 pestañas y abre Hoy por defecto', () => {
  render(<App />);
  for (const name of ['Hoy', 'Semana', 'Entreno', 'Cuerpo', 'Comida'])
    expect(screen.getByRole('link', { name })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Hoy' })).toHaveAttribute('aria-current', 'page');
});

test('Entreno muestra su pantalla cuando se le pasa', async () => {
  render(<App screens={{ entreno: <p>pantalla entreno</p> }} />);
  await userEvent.click(screen.getByRole('link', { name: 'Entreno' }));
  expect(screen.getByText('pantalla entreno')).toBeInTheDocument();
});

test('Cuerpo muestra su pantalla cuando se le pasa', async () => {
  render(<App screens={{ cuerpo: <p>pantalla cuerpo</p> }} />);
  await userEvent.click(screen.getByRole('link', { name: 'Cuerpo' }));
  expect(screen.getByText('pantalla cuerpo')).toBeInTheDocument();
});

test('cada pestaña lleva su icono', () => {
  render(<App />);
  for (const name of ['Hoy', 'Semana', 'Entreno', 'Cuerpo', 'Comida'])
    expect(screen.getByRole('link', { name }).querySelector('svg[aria-hidden="true"]')).not.toBeNull();
});

test('Comida sustituye a Despensa y muestra su pantalla', async () => {
  render(<App screens={{ comida: <p>pantalla comida</p> }} />);
  expect(screen.queryByRole('link', { name: 'Despensa' })).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('link', { name: 'Comida' }));
  expect(screen.getByText('pantalla comida')).toBeInTheDocument();
});

test('la ruta antigua #/despensa abre Comida', () => {
  window.location.hash = '#/despensa';
  render(<App screens={{ comida: <p>pantalla comida</p> }} />);
  expect(screen.getByText('pantalla comida')).toBeInTheDocument();
  window.location.hash = '';
});
