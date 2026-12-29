// Molde low-poly de calçado visto de lado: o perfil vem dos pontos da foto. O outro lado é o espelho.
import { along, lerp, mix, quad, toMesh } from './mesh.js';
import { even, sample, snap, straightOf } from './points.js';

export const SHOE_SHAPE = {
  outline: [['toe', 'ball', 'heel', 'heelTop', 'collar', 'eyelet', 'tongue', 'laces', 'toeTop', 'toe'], ['laces', 'eyelet']],
  straight: ['eyelet>tongue'],
};

// [posição do bico (0) ao calcanhar (1), meia largura da sola, meia largura da borda do cabedal]
const WIDTHS = [
  [0, 0.06, 0.035], [0.07, 0.115, 0.075], [0.22, 0.165, 0.105], [0.35, 0.17, 0.095], [0.5, 0.145, 0.085],
  [0.62, 0.13, 0.085], [0.8, 0.135, 0.09], [0.94, 0.12, 0.075], [1, 0.07, 0.045],
];
// seções em cada trecho bico -> cadarço -> ilhós -> abertura -> calcanhar; fixo, para as duas fotos darem a mesma malha
const STEPS = [4, 3, 3, 3];

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

export function buildShoe(p, k, imageW, imageH, get = straightOf(p)) {
  const length = p.heel[0] - p.toe[0] || 1, edgeLength = p.heelTop[0] - p.toeTop[0] || 1;
  const size = Math.abs(length);
  const ground = Math.max(p.toe[1], p.ball[1], p.heel[1]);
  const keys = [0];
  [p.laces, p.eyelet, p.collar].forEach((at, i) => {
    keys.push(clamp((at[0] - p.toeTop[0]) / edgeLength, keys[i] + 0.01, 0.97 + i * 0.01));
  });
  keys.push(1);
  const [, laces, eyelet] = keys;
  // borda de cima: cada trecho tem um número fixo de seções, para as duas fotos darem a mesma malha
  const edge = ['toeTop', 'laces', 'eyelet', 'collar', 'heelTop'];
  const sections = STEPS.flatMap((n, i) => {
    const line = get(edge[i], edge[i + 1]);
    return snap(even(n), line.anchors).slice(0, n).map((f) => ({ t: lerp(keys[i], keys[i + 1], f), e: sample(line, f) }));
  });
  sections.push({ t: 1, e: p.heelTop });
  const tongue = get('laces', 'tongue');
  const top = snap(even(STEPS[1]), tongue.anchors).map((f) => sample(tongue, f));
  // sola: parametrizada pela posição horizontal
  const toBall = get('toe', 'ball'), toHeel = get('ball', 'heel');
  const sole = [...toBall.line, ...toHeel.line.slice(1)];
  const across = (at) => (at[0] - p.toe[0]) / length;
  const soleStops = sole.reduce((list, at) => [...list, Math.max(across(at), (list.at(-1) ?? -1) + 1e-9)], []);
  const extras = [toBall, toHeel].flatMap((line) => line.anchors.map((f) => sample(line, f)));
  const onSole = [p.ball, ...extras].map(across).sort((a, b) => a - b);
  const bottom = snap(sections.map((s) => s.t), onSole).map((t) => along(sole, soleStops, t));
  // perfil do bico e do calcanhar
  const front = get('toe', 'toeTop'), rear = get('heel', 'heelTop');
  const bulge = (line, from, to, f) => sample(line, f).map((c, i) => c - lerp(from[i], to[i], f));
  const opening = STEPS[0] + STEPS[1]; // índice do ilhós: daqui para trás o pé entra

  const half = sections.map(({ t, e }, i) => {
    const b = bottom[i];
    const [w, wTop] = along(WIDTHS.map(([, ...v]) => v), WIDTHS.map(([s]) => s), t);
    // sola: 10% do comprimento, sem passar de 40% da altura local (bico baixo, mule)
    const thick = Math.min(0.4, (0.1 * size) / (Math.hypot(e[0] - b[0], e[1] - b[1]) || 1));
    const height = (at) => (ground - at[1]) / size;
    // alturas entre a sola e a borda; a curva do bico e a do calcanhar perdem força em direção ao meio
    let steps = [thick, lerp(thick, 1, 0.35), lerp(thick, 1, 0.7)];
    if (i === 0 || i === sections.length - 1) steps = snap([0, ...steps, 1], (i ? rear : front).anchors).slice(1, 4);
    const nose = clamp(1 - t / 0.35, 0, 1), tail = clamp((t - 0.65) / 0.35, 0, 1);
    const [q0, q1, q2] = steps.map((f) => {
      const a = bulge(front, p.toe, p.toeTop, f), c = bulge(rear, p.heel, p.heelTop, f);
      return mix(b, e, f).map((v, j) => v + nose * a[j] + tail * c[j]);
    });
    const low = height(b), sole = height(q0);
    const newSole = low + (sole - low) * k.sole;
    const back = clamp((t - laces) / (eyelet - laces), 0, 1); // o cano age só da abertura para trás
    const above = k.height * lerp(1, k.shaft, back);
    const at = (x, photo, y = newSole + (height(photo) - sole) * above) => ({
      pos: [x * k.width, y, (0.5 - (photo[0] - p.toe[0]) / length) * k.length], photo,
    });
    // cano alto afina, borda baixa fica larga
    const rim = wTop * lerp(1, clamp(1.4 - (at(0, e).pos[1] - newSole) * 1.2, 0.65, 1.4), back);
    const row = [
      at(0, b, low), at(w, b, low), at(w * 1.04, q0, newSole),
      at(lerp(w, rim, 0.2), q1), at(lerp(w, rim, 0.55), q2), at(rim, e),
    ];
    if (i <= opening) {
      const c = i <= STEPS[0] ? e : top[i - STEPS[0]];
      row.push(at(rim * 0.6, mix(e, c, 0.85)), at(0, c));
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
  // palmilha, para a abertura não parecer oca
  for (let i = opening; i < half.length - 1; i++) {
    quad(tris, half[i][2], half[i + 1][2], mirror(half[i + 1][2]), mirror(half[i][2]), [0, -9, 0]);
  }
  // fecha o bico e o calcanhar
  for (const [i, next] of [[0, 1], [half.length - 1, half.length - 2]]) {
    for (let r = 1; r < 5; r++) {
      quad(tris, half[i][r], mirror(half[i][r]), mirror(half[i][r + 1]), half[i][r + 1], inside(next));
    }
  }
  const [edgeToe, midToe, topToe] = half[0].slice(5);
  quad(tris, edgeToe, mirror(edgeToe), mirror(midToe), midToe, inside(1));
  tris.push({ verts: [midToe, mirror(midToe), topToe], center: inside(1) });
  return toMesh(tris, imageW, imageH);
}
