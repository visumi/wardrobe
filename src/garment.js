// Molde low-poly de blusa e camiseta: pontos da foto + controles -> triângulos. Funções puras.
import { along } from './mesh.js';
import { bend, chain, rows, straightOf } from './points.js';

export const DEFAULT_PARAMS = {
  width: 1, length: 1, volume: 1, sleeveLength: 1, sleeveWidth: 1, collar: 1, hem: 1,
};

const SLEEVE = [['shoulder', 'elbowOut', 'wristOut'], ['armpit', 'elbowIn', 'wristIn']];
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const lerp = (a, b, t) => a + (b - a) * t;

// Medidas relativas à largura dos ombros. A pose é sempre a do molde.
export function measure(p) {
  const s = dist(p.shoulderL, p.shoulderR) || 1;
  const midY = (name) => (p[name + 'L'][1] + p[name + 'R'][1]) / 2;
  const both = (fn) => (fn('L') + fn('R')) / 2 / s;
  return {
    neck: dist(p.neckL, p.neckR) / s,
    chest: dist(p.armpitL, p.armpitR) / s,
    hem: dist(p.hemL, p.hemR) / s,
    rise: Math.max(0.05, (midY('shoulder') - midY('neck')) / s),
    armpit: Math.max(0.15, (midY('armpit') - midY('shoulder')) / s),
    length: Math.max(0.5, (midY('hem') - midY('shoulder')) / s),
    arm: both((d) => {
      const elbow = mix(p['elbowOut' + d], p['elbowIn' + d], 0.5);
      const wrist = mix(p['wristOut' + d], p['wristIn' + d], 0.5);
      const top = mix(p['shoulder' + d], p['armpit' + d], 0.5);
      return dist(top, elbow) + dist(elbow, wrist);
    }),
    elbow: both((d) => dist(p['elbowOut' + d], p['elbowIn' + d])),
    wrist: both((d) => dist(p['wristOut' + d], p['wristIn' + d])),
  };
}

// `angle` = abertura da manga; `cuff` = quanto o punho aperta
export function buildGarment(p, params, imageW, imageH, trecho = straightOf(p), { angle = 0.24, cuff = 0.9, sleeve = SLEEVE } = {}) {
  const m = measure(p);
  const k = { ...DEFAULT_PARAMS, ...params };
  const positions = [], normals = [], uvs = [];

  // metade esquerda do atlas = frente, metade direita = costas
  const push = (v, back) => {
    positions.push(...v.pos);
    normals.push(...v.nor);
    const clamp = (n) => Math.min(1, Math.max(0, n));
    uvs.push(clamp(v.photo[0] / imageW) / 2 + (back ? 0.5 : 0), clamp(v.photo[1] / imageH));
  };
  const tri = (a, b, c, back) => [a, b, c].forEach((v) => push(v, back));
  const bands = (rings) => {
    for (let i = 0; i < rings.length - 1; i++) {
      const lo = rings[i], hi = rings[i + 1], n = lo.length;
      for (let j = 0; j < n; j++) {
        const next = (j + 1) % n, back = j >= n / 2;
        tri(lo[j], lo[next], hi[next], back);
        tri(lo[j], hi[next], hi[j], back);
      }
    }
  };

  // Tronco: anéis de 8 lados, de baixo para cima
  const length = m.length * k.length;
  const chest = (m.chest / 2) * k.width;
  const hemW = (m.hem / 2) * k.width;
  const armpitY = -Math.min(m.armpit, length * 0.6);
  const neckW = (m.neck / 2) * k.collar;
  const unit = dist(p.shoulderL, p.shoulderR) || 1; // pixels que valem 1 no 3D
  const pair = (name) => [p[name + 'L'], p[name + 'R']];
  const shoulderPhoto = pair('shoulder');
  const line = (names) => chain(p, trecho, names);

  // `edge` = a borda do anel da ponta (barra ou gola), que pode ser curva
  const torsoRing = (y, rx, rz, photo, edge) => Array.from({ length: 8 }, (_, j) => {
    const a = (j * Math.PI) / 4;
    const c = Math.cos(a), s = Math.sin(a);
    const x = Math.sign(c) * Math.abs(c) ** 0.7; // seção mais quadrada que um círculo
    const z = Math.sign(s) * Math.abs(s) ** 0.7;
    const nl = Math.hypot(c / rx, s / rz) || 1;
    const u = (x + 1) / 2;
    const off = edge ? edge(u) : [0, 0];
    const at = mix(photo[0], photo[1], u);
    return {
      pos: [x * rx, y - off[1] / unit, z * rz * (Math.abs(c) < 0.99 ? 1 : 0)],
      nor: [c / rx / nl, 0, s / rz / nl],
      photo: [at[0] + off[0], at[1] + off[1]],
    };
  });

  const d = k.volume;
  const rise = Math.min(m.rise * 0.6, 0.12); // a foto mostra a gola de trás, mais alta que a da frente
  // laterais: da barra à axila; em cima: da gola ao ombro. Cada tabela é [altura, meia largura, meia espessura].
  const lower = [
    [-length, hemW * 0.93 * k.hem, 0.19 * d], [-length + 0.08, hemW * 1.02, 0.22 * d],
    [lerp(-length, armpitY, 0.5), lerp(hemW, chest, 0.5), 0.23 * d], [armpitY, chest, 0.25 * d],
  ];
  const upper = [[rise + 0.04, neckW, 0.12 * d], [rise, neckW * 1.1, 0.13 * d], [-0.03, 0.44 * k.width, 0.19 * d]];
  const torso = (sides, values, table, stops) => rows(...sides, values).map((row) => {
    const [y, rx, rz] = along(table, stops, row.t);
    return { y, rx: rx * row.wide, rz, photo: [row.L, row.R] };
  });
  const body = torso([line(['hemL', 'armpitL']), line(['hemR', 'armpitR'])], [0, 0.08, 0.29, 0.5, 0.75, 1], lower, [0, 0.08, 0.5, 1]);
  const top = torso([line(['neckL', 'shoulderL']), line(['neckR', 'shoulderR'])], [0.18, 0.3, 0.65, 1], upper, [0.18, 0.3, 1]).reverse();
  const hemEdge = bend(line(['hemL', 'hemR'])), neckEdge = bend(line(['neckL', 'neckR']));
  const rings = [...body, ...top];
  bands(rings.map(({ y, rx, rz, photo }, i) => torsoRing(y, rx, rz, photo, i === 0 ? hemEdge : i === rings.length - 1 ? neckEdge : null)));

  // Mangas: anéis de 6 lados ao longo de uma pose em A. A largura é a média das duas, para o 3D ficar simétrico.
  const sleeves = ['L', 'R'].map((side) => rows(...sleeve.map((names) => line(names.map((n) => n + side))), [0, 0.25, 0.38, 0.5, 0.69, 0.88, 1]));
  for (const [side, dir] of [['L', -1], ['R', 1]]) {
    const dir2 = [dir * Math.sin(angle), -Math.cos(angle)]; // direção do braço no 3D
    const out = [dir * Math.cos(angle), Math.sin(angle)];
    const start = [dir * 0.38 * k.width, -0.15];
    const armLen = m.arm * k.sleeveLength;
    const top = Math.min(0.17, m.armpit * 0.35);
    const elbow = Math.max(0.08, m.elbow / 2);
    const wrist = Math.max(0.05, m.wrist / 2);
    const radii = [[top], [lerp(top, elbow, 0.5)], [elbow], [lerp(elbow, wrist, 0.76) * lerp(cuff, 1, 0.5)], [wrist * cuff]];
    // boca da manga: o quanto ela sai da linha reta entra no comprimento do braço
    const edge = bend(line(['wristIn' + side, 'wristOut' + side]));
    const tip = mix(p['wristOut' + side], p['wristIn' + side], 0.5);
    const base = mix(p['shoulder' + side], p['armpit' + side], 0.5);
    const reach = dist(base, tip) || 1;
    const axis = [(tip[0] - base[0]) / reach, (tip[1] - base[1]) / reach];
    const mine = sleeves[side === 'L' ? 0 : 1];

    const rings = mine.map((row, i) => {
      const { t } = row;
      const wide = (sleeves[0][i].wide + sleeves[1][i].wide) / 2;
      const r = along(radii, [0, 0.25, 0.5, 0.88, 1], t)[0] * k.sleeveWidth * wide;
      return Array.from({ length: 6 }, (_, j) => {
        const a = (j * Math.PI) / 3;
        const c = Math.cos(a), s = Math.sin(a);
        const off = i === mine.length - 1 ? edge((c + 1) / 2) : [0, 0];
        const far = armLen * t + (off[0] * axis[0] + off[1] * axis[1]) / unit;
        const at = mix(row.R, row.L, (c + 1) / 2);
        return {
          pos: [start[0] + dir2[0] * far + out[0] * c * r, start[1] + dir2[1] * far + out[1] * c * r, s * r * d],
          nor: [out[0] * c, out[1] * c, s],
          photo: [at[0] + off[0], at[1] + off[1]],
        };
      });
    });
    bands(rings);

    // tampa do ombro
    const apex = {
      pos: [dir * 0.44 * k.width, -0.03, 0], // mesmo vértice do canto do ombro no tronco
      nor: [0, 1, 0],
      photo: mix(p['shoulder' + side], p['armpit' + side], 0.25),
    };
    for (let j = 0; j < 6; j++) tri(rings[0][j], rings[0][(j + 1) % 6], apex, j >= 3);
  }

  return { positions, normals, uvs };
}

// Camiseta: a mesma blusa com o cotovelo no meio da manga curta e a barra da manga solta.
export function buildTee(p, params, imageW, imageH, trecho) {
  const elbows = {};
  for (const d of ['L', 'R']) {
    elbows['elbowOut' + d] = mix(p['shoulder' + d], p['wristOut' + d], 0.5);
    elbows['elbowIn' + d] = mix(p['armpit' + d], p['wristIn' + d], 0.5);
  }
  return buildGarment({ ...p, ...elbows }, params, imageW, imageH, trecho ?? straightOf(p), {
    angle: 0.5, cuff: 1, sleeve: [['shoulder', 'wristOut'], ['armpit', 'wristIn']],
  });
}
