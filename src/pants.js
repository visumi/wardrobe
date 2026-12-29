// Molde low-poly de calça. Função pura.
import { along, dist, lerp, mix, toMesh, tube } from './mesh.js';

export function buildPants(p, k, imageW, imageH) {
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

  // quadril: anéis de 8 lados
  const pelvis = (t, rx, rz) => Array.from({ length: 8 }, (_, j) => {
    const a = (j * Math.PI) / 4;
    const square = (v) => (Math.abs(v) < 1e-9 ? 0 : Math.sign(v) * Math.abs(v) ** 0.7);
    const x = square(Math.cos(a)), z = square(Math.sin(a));
    return {
      pos: [x * rx, yAt(crotchY * t), z * rz * k.volume],
      photo: mix(mix(p.waistL, p.hipL, t), mix(p.waistR, p.hipR, t), (x + 1) / 2),
    };
  });
  const waist = 0.5 * k.width;
  const low = pelvis(0.9, hip, 0.34);
  const tris = [];
  tube(tris, [pelvis(0, waist, 0.27), pelvis(0.14, waist * 1.01, 0.28), pelvis(0.5, lerp(waist, hip, 0.6), 0.33), low]);

  // pernas: 6 lados; o anel de cima é metade do quadril mais o ponto do gancho
  const crotch = { pos: [0, yAt(crotchY), 0], photo: p.crotch };
  for (const [side, dir] of [['L', -1], ['R', 1]]) {
    const top = (dir > 0 ? [0, 1, 2] : [4, 3, 2]).map((j) => low[j]);
    top.push(crotch, ...(dir > 0 ? [6, 7] : [6, 5]).map((j) => low[j]));
    const outer = [p['hip' + side], p['kneeOut' + side], p['hemOut' + side]];
    const inner = [p.crotch, p['kneeIn' + side], p['hemIn' + side]];
    // t: 0 = gancho, 0.5 = joelho, 1 = barra
    const ring = (t, flare = 1) => {
      const pick = (a, b, c) => (t < 0.5 ? lerp(a, b, t * 2) : lerp(b, c, t * 2 - 1));
      const half = pick(hip / 2, knee.half, hem.half) * k.legWidth * flare;
      const offset = Math.max(pick(hip / 2, knee.offset, hem.offset) * k.width, half + 0.015);
      return Array.from({ length: 6 }, (_, j) => {
        const a = (j * Math.PI) / 3, c = Math.cos(a);
        return {
          pos: [dir * (offset + c * half), yAt(pick(crotchY, kneeY, hemY)), Math.sin(a) * half * 1.05 * k.volume],
          photo: mix(along(inner, [0, 0.5, 1], t), along(outer, [0, 0.5, 1], t), (c + 1) / 2),
        };
      });
    };
    tube(tris, [top, ring(0.2), ring(0.5), ring(0.78), ring(1, k.hem)]);
  }
  return toMesh(tris, imageW, imageH);
}
