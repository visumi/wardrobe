// Molde low-poly de tênis: seções do bico ao calcanhar. O lado que não aparece na foto é o espelho do outro.
import { along, lerp, mix, quad, toMesh } from './mesh.js';

// [posição, base: meia largura e altura, topo da sola, borda do cabedal: meia largura e altura, altura no centro]
// sem altura no centro = abertura do pé
const SECTIONS = [
  [0, 0.06, 0.05, 0.1, 0.035, 0.15, 0.16],
  [0.07, 0.115, 0.02, 0.09, 0.075, 0.19, 0.21],
  [0.22, 0.165, 0, 0.09, 0.105, 0.235, 0.275],
  [0.35, 0.17, 0, 0.095, 0.095, 0.275, 0.35],
  [0.5, 0.145, 0, 0.105, 0.085, 0.33, 0.42],
  [0.62, 0.13, 0, 0.115, 0.085, 0.35, 0.48],
  [0.8, 0.135, 0, 0.12, 0.09, 0.35],
  [0.94, 0.12, 0.005, 0.125, 0.075, 0.41],
  [1, 0.07, 0.02, 0.13, 0.045, 0.44],
];

export function buildShoe(p, k, imageW, imageH) {
  const base = [p.toe, p.ball, p.arch, p.heel], edge = [p.toeTop, p.eyelet, p.collar, p.heelTop];
  const center = [p.toeTop, p.laces, p.tongue], stops = [0, 0.35, 0.65, 1];
  const half = SECTIONS.map(([s, w, y0, sole, wTop, yTop, yCenter]) => {
    const b = along(base, stops, s), e = along(edge, stops, s);
    const soleY = y0 + (sole - y0) * k.sole;
    const lift = (y) => soleY + (y - sole) * k.height;
    const at = (x, y, photo) => ({ pos: [x * k.width, y, (0.5 - s) * k.length], photo });
    const row = [
      at(0, y0, b), at(w, y0, b), at(w * 1.04, soleY, mix(b, e, 0.27)),
      at(lerp(w, wTop, 0.3), lift(lerp(sole, yTop, 0.55)), mix(b, e, 0.65)), at(wTop, lift(yTop), e),
    ];
    if (yCenter) {
      const c = along(center, [0, 0.35, 0.62], s);
      row.push(at(wTop * 0.6, lift(lerp(yTop, yCenter, 0.88)), mix(e, c, 0.6)), at(0, lift(yCenter), c));
    }
    return row;
  });
  const mirror = (v) => ({ ...v, pos: [-v.pos[0], v.pos[1], v.pos[2]] });
  const tris = [];
  const inside = (i) => [0, 0.16, half[i][0].pos[2]];
  for (const flip of [(v) => v, mirror]) {
    for (let i = 0; i < half.length - 1; i++) {
      for (let r = 0; r < Math.min(half[i].length, half[i + 1].length) - 1; r++) {
        quad(tris, ...[half[i][r], half[i + 1][r], half[i + 1][r + 1], half[i][r + 1]].map(flip), inside(i), flip === mirror);
      }
    }
  }
  // fecha o bico e o calcanhar
  for (const [i, next] of [[0, 1], [half.length - 1, half.length - 2]]) {
    for (let r = 1; r < 4; r++) {
      quad(tris, half[i][r], mirror(half[i][r]), mirror(half[i][r + 1]), half[i][r + 1], inside(next));
    }
  }
  const [edgeToe, midToe, topToe] = half[0].slice(4);
  quad(tris, edgeToe, mirror(edgeToe), mirror(midToe), midToe, inside(1));
  tris.push({ verts: [midToe, mirror(midToe), topToe], center: inside(1) });
  return toMesh(tris, imageW, imageH);
}
