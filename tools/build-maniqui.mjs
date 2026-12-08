#!/usr/bin/env node
// Prepara los activos del maniquí 3D a partir de MakeHuman (licencia CC0 1.0).
// Descarga la malla base y solo los morphs que usa la app (adulto joven, hombre y mujer,
// macros de peso, musculatura y altura, y morphs de medida) y los compacta en un binario.
//
//   node tools/build-maniqui.mjs            → public/maniqui/makehuman.bin
//
// Formato (little endian):
//   u32 longitud del JSON · JSON { nVerts, nTris, targets: [{ name, count, scale }] }
//   relleno hasta múltiplo de 4
//   f32 posiciones [nVerts*3] (unidades MakeHuman: decímetros)
//   u16 triángulos [nTris*3] (+ relleno a 4)
//   por cada morph: u16 índices [count] (+ relleno a 4) · i16 desplazamientos [count*3] (+ relleno a 4)
//     desplazamiento real = i16 * scale
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = 'https://raw.githubusercontent.com/makehumancommunity/makehuman/master/makehuman/data';
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'maniqui', 'makehuman.bin');

const MUSCLE = ['minmuscle', 'averagemuscle', 'maxmuscle'];
const WEIGHT = ['minweight', 'averageweight', 'maxweight'];
const MEASURES = ['neck-circ', 'shoulder-dist', 'bust-circ', 'upperarm-circ', 'waist-circ', 'hips-circ', 'thigh-circ', 'calf-circ'];

/** Morphs que se guardan: nombre en el binario → archivos de MakeHuman que se suman (con su peso). */
function targetPlan() {
  const plan = [];
  for (const g of ['male', 'female']) {
    // Forma de hombre/mujer: la mezcla por defecto de MakeHuman, un tercio de cada origen.
    plan.push({ name: `${g}-base`, parts: ['african', 'asian', 'caucasian'].map(r => [`macrodetails/${r}-${g}-young`, 1 / 3]) });
    for (const m of MUSCLE) for (const w of WEIGHT) plan.push({ name: `${g}-${m}-${w}`, parts: [[`macrodetails/universal-${g}-young-${m}-${w}`, 1]] });
    // La altura solo aporta proporciones (el tamaño final es una escala exacta): basta la de musculatura y peso medios.
    for (const h of ['minheight', 'maxheight']) plan.push({ name: `${g}-${h}`, parts: [[`macrodetails/height/${g}-young-averagemuscle-averageweight-${h}`, 1]] });
  }
  for (const z of MEASURES) for (const d of ['decr', 'incr']) plan.push({ name: `${z}-${d}`, parts: [[`measure/measure-${z}-${d}`, 1]] });
  // Deltoides de los dos lados: junto a la anchura de hombros da el contorno de hombros.
  for (const d of ['decr', 'incr']) plan.push({ name: `shoulder-muscle-${d}`, parts: ['l', 'r'].map(s => [`armslegs/${s}-upperarm-shoulder-muscle-${d}`, 1]) });
  return plan;
}

async function get(url) {
  for (let i = 0; i < 4; i++) {
    const r = await fetch(url);
    if (r.ok) return r.text();
    if (r.status === 404) throw new Error(`No existe: ${url}`);
    await new Promise(res => setTimeout(res, 1000 * (i + 1)));
  }
  throw new Error(`No se pudo descargar: ${url}`);
}

/** Solo el grupo «body»: sin ayudantes de ropa ni articulaciones. Conserva la numeración original de vértices. */
function parseObj(text) {
  const all = [];
  const tris = [];
  let group = '';
  let maxIdx = -1;
  for (const line of text.split('\n')) {
    if (line.startsWith('v ')) {
      const [, x, y, z] = line.trim().split(/\s+/);
      all.push(+x, +y, +z);
    } else if (line.startsWith('g ')) {
      group = line.slice(2).trim();
    } else if (line.startsWith('f ') && group === 'body') {
      const idx = line.trim().split(/\s+/).slice(1).map(t => parseInt(t.split('/')[0], 10) - 1);
      for (let k = 1; k + 1 < idx.length; k++) tris.push(idx[0], idx[k], idx[k + 1]);
      for (const i of idx) maxIdx = Math.max(maxIdx, i);
    }
  }
  const nVerts = maxIdx + 1;
  return { positions: new Float32Array(all.slice(0, nVerts * 3)), tris: new Uint16Array(tris), nVerts };
}

/** Suma ponderada de varios archivos .target, solo vértices del cuerpo. */
function combineTargets(texts, weights, nVerts) {
  const acc = new Map();
  texts.forEach((text, k) => {
    for (const line of text.split('\n')) {
      const t = line.trim();
      if (!t || t.startsWith('#')) continue;
      const [i, x, y, z] = t.split(/\s+/);
      const n = parseInt(i, 10);
      if (n >= nVerts) continue;
      const v = acc.get(n) ?? [0, 0, 0];
      v[0] += +x * weights[k]; v[1] += +y * weights[k]; v[2] += +z * weights[k];
      acc.set(n, v);
    }
  });
  const sorted = [...acc.entries()].sort((a, b) => a[0] - b[0]);
  const idx = sorted.map(e => e[0]);
  const d = sorted.flatMap(e => e[1]);
  const maxAbs = d.reduce((m, v) => Math.max(m, Math.abs(v)), 0) || 1;
  const scale = maxAbs / 32767;
  return { idx: new Uint16Array(idx), d: new Int16Array(d.map(v => Math.round(v / scale))), scale };
}

const pad4 = n => (4 - (n % 4)) % 4;

async function main() {
  const { positions, tris, nVerts } = parseObj(await get(`${BASE}/3dobjs/base.obj`));
  const targets = [];
  for (const t of targetPlan()) {
    const texts = await Promise.all(t.parts.map(([file]) => get(`${BASE}/targets/${file}.target`)));
    targets.push({ name: t.name, ...combineTargets(texts, t.parts.map(p => p[1]), nVerts) });
  }
  const header = new TextEncoder().encode(JSON.stringify({
    source: 'MakeHuman 1.x (CC0 1.0) · https://github.com/makehumancommunity/makehuman',
    nVerts, nTris: tris.length / 3,
    targets: targets.map(t => ({ name: t.name, count: t.idx.length, scale: t.scale })),
  }));
  const parts = [new Uint32Array([header.length]), header, new Uint8Array(pad4(4 + header.length)), positions, tris, new Uint8Array(pad4(tris.byteLength))];
  for (const t of targets) parts.push(t.idx, new Uint8Array(pad4(t.idx.byteLength)), t.d, new Uint8Array(pad4(t.d.byteLength)));
  const bytes = Buffer.concat(parts.map(p => Buffer.from(p.buffer, p.byteOffset, p.byteLength)));
  await mkdir(dirname(OUT), { recursive: true });
  await writeFile(OUT, bytes);
  console.log(`${OUT}: ${nVerts} vértices, ${tris.length / 3} triángulos, ${targets.length} morphs, ${(bytes.length / 1024 / 1024).toFixed(2)} MB`);
}

main().catch(e => { console.error(e); process.exit(1); });
