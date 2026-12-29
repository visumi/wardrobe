// Molde low-poly de calça. Função pura.
import { along, dist, lerp, mix, toMesh, tube } from './mesh.js';
import { bend, chain, rows, straightOf } from './points.js';

export function buildPants(p, k, imageW, imageH, trecho = straightOf(p)) {
  const line = (names) => chain(p, trecho, names);
  const s = dist(p.waistL, p.waistR) || 1; // tudo relativo à largura da cintura
  const midY = (name) => (p[name + 'L'][1] + p[name + 'R'][1]) / 2;
  const down = (y) => (y - midY('waist')) / s;
  const crotchY = Math.max(0.3, down(p.crotch[1]));
  const kneeY = Math.max(crotchY + 0.2, down((midY('kneeOut') + midY('kneeIn')) / 2));
  const hemY = Math.max(kneeY + 0.2, down((midY('hemOut') + midY('hemIn')) / 2));
  const hip = (dist(p.hipL, p.hipR) / s / 2) * k.width;
  const leg = (name) => {
    const half = (d) => mix(p[`${name}Out${d}`], p[`${name}In${d}`], 0.5);
    const wide = (d) => dist(p[`${name}Out${d}`], p[`${name}In${d}`]) / 2;
    return { offset: dist(half('L'), half('R')) / 2 / s, half: Math.max(0.08, (wide('L') + wide('R')) / 2 / s) };
  };
  const knee = leg('knee'), hem = leg('hem');
  const yAt = (y) => -(y <= crotchY ? y : crotchY + (y - crotchY) * k.length);

  // quadril: anéis de 8 lados. Tabela: [meia largura, meia espessura]
  const waist = 0.5 * k.width;
  const table = [[waist, 0.27], [waist * 1.01, 0.28], [lerp(waist, hip, 0.6), 0.33], [hip, 0.34]];
  const waistEdge = bend(line(['waistL', 'waistR']));
  const pelvis = rows(line(['waistL', 'hipL']), line(['waistR', 'hipR']), [0, 0.14, 0.32, 0.5, 0.7, 0.9]).map((row, i) => {
    const [rx, rz] = along(table, [0, 0.14, 0.5, 0.9], row.t);
    return Array.from({ length: 8 }, (_, j) => {
      const a = (j * Math.PI) / 4;
      const square = (v) => (Math.abs(v) < 1e-9 ? 0 : Math.sign(v) * Math.abs(v) ** 0.7);
      const x = square(Math.cos(a)), z = square(Math.sin(a));
      const u = (x + 1) / 2, off = i ? [0, 0] : waistEdge(u), at = mix(row.L, row.R, u);
      return {
        pos: [x * rx * row.wide, yAt(crotchY * row.t) - off[1] / s, z * rz * k.volume],
        photo: [at[0] + off[0], at[1] + off[1]],
      };
    });
  });
  const low = pelvis.at(-1);
  const tris = [];
  tube(tris, pelvis);

  // pernas: 6 lados; o anel de cima é metade do quadril mais o ponto do gancho
  const crotch = { pos: [0, yAt(crotchY), 0], photo: p.crotch };
  const legs = ['L', 'R'].map((side) => rows(
    line(['hip' + side, 'kneeOut' + side, 'hemOut' + side]), line(['crotch', 'kneeIn' + side, 'hemIn' + side]),
    [0, 0.2, 0.35, 0.5, 0.64, 0.78, 1],
  ));
  for (const [side, dir] of [['L', -1], ['R', 1]]) {
    const top = (dir > 0 ? [0, 1, 2] : [4, 3, 2]).map((j) => low[j]);
    top.push(crotch, ...(dir > 0 ? [6, 7] : [6, 5]).map((j) => low[j]));
    const hemEdge = bend(line(['hemIn' + side, 'hemOut' + side]));
    const mine = legs[side === 'L' ? 0 : 1];
    // t: 0 = gancho, 0.5 = joelho, 1 = barra
    const ring = (row, i) => {
      const { t } = row, end = i === mine.length - 2;
      const flare = end ? k.hem : 1;
      const wide = (legs[0][i + 1].wide + legs[1][i + 1].wide) / 2;
      const pick = (a, b, c) => (t < 0.5 ? lerp(a, b, t * 2) : lerp(b, c, t * 2 - 1));
      const half = pick(hip / 2, knee.half, hem.half) * k.legWidth * flare * wide;
      const offset = Math.max(pick(hip / 2, knee.offset, hem.offset) * k.width, half + 0.015);
      return Array.from({ length: 6 }, (_, j) => {
        const a = (j * Math.PI) / 3, c = Math.cos(a);
        const off = end ? hemEdge((c + 1) / 2) : [0, 0], at = mix(row.R, row.L, (c + 1) / 2);
        return {
          pos: [dir * (offset + c * half), yAt(pick(crotchY, kneeY, hemY)) - off[1] / s, Math.sin(a) * half * 1.05 * k.volume],
          photo: [at[0] + off[0], at[1] + off[1]],
        };
      });
    };
    tube(tris, [top, ...mine.slice(1).map(ring)]);
  }
  return toMesh(tris, imageW, imageH);
}
