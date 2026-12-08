import { bmrKcal, dailyEnergy, recentFatPct } from './energy.ts';

test('metabolismo basal con Mifflin-St Jeor', () => {
  expect(bmrKcal({ sex: 'm', weightKg: 80, heightCm: 178, age: 35 })).toBe(1743); // 800 + 1112,5 − 175 + 5 = 1742,5
  expect(bmrKcal({ sex: 'f', weightKg: 60, heightCm: 165, age: 35 })).toBe(1295);  // 600 + 1031,25 − 175 − 161
  expect(bmrKcal({ sex: null, weightKg: 80, heightCm: 178, age: 35 })).toBeNull();
});

test('gasto del día: basal + 10 % digestión + energía activa de Salud', () => {
  expect(dailyEnergy({ bmr: 1800, activeKcal: 650, steps: 12000, weightKg: 80 })).toEqual({ bmr: 1800, active: 650, source: 'salud', total: 2630 });
});

test('sin energía activa se estima con los pasos', () => {
  expect(dailyEnergy({ bmr: 1800, steps: 10000, weightKg: 80 })).toEqual({ bmr: 1800, active: 400, source: 'pasos', total: 2380 });
});

test('sin basal no se inventa el total', () => {
  expect(dailyEnergy({ bmr: null, activeKcal: 500, weightKg: 80 })).toBeNull();
});

test('con % de grasa de la báscula usa la masa magra (Katch-McArdle)', () => {
  // 80 kg al 15 % → 68 kg magros → 370 + 21,6 × 68 = 1838,8
  expect(bmrKcal({ sex: 'm', weightKg: 80, heightCm: 178, age: 35, fatPct: 15 })).toBe(1839);
  // Con la masa magra no hacen falta sexo, talla ni edad.
  expect(bmrKcal({ sex: null, weightKg: 80, heightCm: null, age: null, fatPct: 15 })).toBe(1839);
});

test('un % de grasa imposible se ignora y vuelve a Mifflin-St Jeor', () => {
  expect(bmrKcal({ sex: 'm', weightKg: 80, heightCm: 178, age: 35, fatPct: 0 })).toBe(1743);
  expect(bmrKcal({ sex: 'm', weightKg: 80, heightCm: 178, age: 35, fatPct: 75 })).toBe(1743);
  expect(bmrKcal({ sex: 'm', weightKg: 80, heightCm: 178, age: 35, fatPct: null })).toBe(1743);
});

test('grasa reciente: media de las lecturas de 14 días, con al menos 3', () => {
  const rows = [
    { day: '2027-01-10', fat_pct: 16 }, { day: '2027-01-08', fat_pct: 15 }, { day: '2027-01-05', fat_pct: 14 },
    { day: '2026-12-20', fat_pct: 30 }, // fuera de la ventana
    { day: '2027-01-09', fat_pct: null }, { day: '2027-01-07', fat_pct: 0 },
  ];
  expect(recentFatPct(rows, '2027-01-10')).toBe(15);
  expect(recentFatPct(rows.slice(0, 2), '2027-01-10')).toBeNull();
  expect(recentFatPct([], '2027-01-10')).toBeNull();
});
