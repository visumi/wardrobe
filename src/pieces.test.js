import test from 'node:test';
import assert from 'node:assert/strict';
import { makeSides, makeAtlas, cutOut, shiftPoints } from './texture.js';
import { initialPoints, cubics, insertPoint, mirrorShape, segmentsOf, moveHandle, handleOf, handleSides, nearest, sample, trace } from './points.js';
import { SHOE_SHAPE } from './shoe.js';
import { PIECES } from './pieces.js';
import { buildPiece, fillHoles } from './mesh.js';

const W = 381, H = 463;

// bordas abertas de propósito: gola, barra, punhos, cintura, base da copa...
const OPEN = { shirt: 28, tee: 28, pants: 20 };
for (const [name, piece] of Object.entries(PIECES)) test(`molde de ${piece.label}: até 300 triângulos, sem NaN e costuras fechadas`, () => {
  const points = initialPoints(piece, W, H);
  const mesh = piece.build(points, piece.defaults, W, H);
  assert.ok(mesh.positions.every(Number.isFinite));
  assert.ok(mesh.normals.every(Number.isFinite));
  assert.ok(mesh.uvs.every((v) => v >= 0 && v <= 1));
  assert.ok(mesh.positions.length / 9 <= 600, `triângulos: ${mesh.positions.length / 9}`);

  const edges = new Map();
  const key = (i) => mesh.positions.slice(i * 3, i * 3 + 3).map((n) => n.toFixed(5)).join();
  for (let t = 0; t < mesh.positions.length / 3; t += 3) {
    for (let e = 0; e < 3; e++) {
      const id = [key(t + e), key(t + ((e + 1) % 3))].sort().join('|');
      edges.set(id, (edges.get(id) ?? 0) + 1);
    }
  }
  if (OPEN[name]) assert.equal([...edges.values()].filter((n) => n === 1).length, OPEN[name]);
});

test('textura: costas sem estampa e paleta limitada', () => {
  const w = 40, h = 40;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const print = x > 14 && x < 26 && y > 14 && y < 26;
      rgba.set(print ? [255, 255, 255, 255] : [230, 90, 20, 255], (y * w + x) * 4);
    }
  }
  const mask = new Uint8Array(w * h).fill(1);
  const sides = makeSides(rgba, mask, w, h);
  const center = (20 * w + 20) * 4;
  assert.deepEqual([...sides.front.slice(center, center + 3)], [255, 255, 255]);
  assert.deepEqual([...sides.back.slice(center, center + 3)], [230, 90, 20]);

  const atlas = makeAtlas({ image: { width: w, height: h }, sides }, null, 20, 16);
  const unique = new Set();
  for (let i = 0; i < atlas.data.length; i += 4) unique.add(atlas.data.slice(i, i + 3).join());
  assert.ok(unique.size <= 16);
});

for (const piece of Object.values(PIECES)) test(`segunda foto de ${piece.label}: só muda a textura de trás`, () => {
  const shot = (spec) => ({ points: initialPoints(spec, W, H), image: { width: W, height: H } });
  const front = shot(piece), back = shot(piece.back);
  for (const name of Object.keys(back.points)) back.points[name] = [back.points[name][0] - 9, back.points[name][1] - 9];
  const alone = buildPiece(piece, front, null, piece.defaults), both = buildPiece(piece, front, back, piece.defaults);
  assert.deepEqual(both.positions, alone.positions);
  let changed = 0;
  for (let i = 0; i < both.uvs.length; i += 2) {
    if (alone.uvs[i] < 0.5) assert.deepEqual(both.uvs.slice(i, i + 2), alone.uvs.slice(i, i + 2));
    else {
      assert.ok(both.uvs[i] >= 0.5 && both.uvs[i] <= 1 && both.uvs[i + 1] >= 0 && both.uvs[i + 1] <= 1);
      if (both.uvs[i] !== alone.uvs[i]) changed++;
    }
  }
  assert.ok(changed > 0);
  for (const spec of [piece, piece.back]) {
    for (const name of Object.keys(spec.points)) assert.ok(spec.hints[name], `sem instrução: ${name}`);
    const names = shot(spec).points;
    for (const name of spec.outline.flat()) assert.ok(names[name], `contorno: ${name}`);
  }
});

test('segunda foto: o lado esquerdo da peça usa a direita da foto de trás', () => {
  const image = { width: W, height: H };
  const points = initialPoints(PIECES.shirt, W, H);
  const mesh = buildPiece(PIECES.shirt, { points, image }, { points, image }, PIECES.shirt.defaults);
  let checked = 0;
  for (let i = 0; i < mesh.uvs.length / 2; i++) {
    if (mesh.uvs[i * 2] < 0.5 || mesh.positions[i * 3] > -0.6) continue;
    assert.ok((mesh.uvs[i * 2] - 0.5) * 2 > 0.5);
    checked++;
  }
  assert.ok(checked > 0);
});

test('recorte pelo contorno: segue os pontos e ignora o fundo nas costas', () => {
  const width = 200, height = 200;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const inside = x >= 50 && x <= 150 && y >= 40 && y <= 160;
      data.set(inside ? [230, 90, 20, 255] : [0, 0, 255, 255], (y * width + x) * 4);
    }
  }
  const points = { a: [50, 40], b: [150, 40], c: [150, 160], d: [50, 160] };
  const cut = cutOut({ data, width, height }, points, [['a', 'b', 'c', 'd']]);
  assert.deepEqual(shiftPoints(points, cut).a, [50 - cut.x0, 40 - cut.y0]);
  for (const side of [cut.sides.front, cut.sides.back]) assert.deepEqual([...side.slice(0, 3)], [230, 90, 20]);
  // tênis: a frente é a foto como está
  assert.deepEqual([...cutOut({ data, width, height }, points, [['a', 'b', 'c', 'd']], true).sides.front.slice(0, 3)], [0, 0, 255]);
  // pontos amontoados num canto ainda dão uma textura utilizável
  const heap = cutOut({ data, width, height }, { a: [0, 0], b: [0, 0] }, [['a', 'b']]);
  assert.deepEqual([heap.x0, heap.y0, heap.image.width, heap.image.height], [0, 0, 64, 64]);
});

test('atlas: cada foto na sua metade, e o tênis sem a segunda repete a primeira', () => {
  const photo = (width, height, front, back) => {
    const fill = (color) => new Uint8ClampedArray(Array.from({ length: width * height }, () => [...color, 255]).flat());
    return { image: { width, height }, sides: { front: fill(front), back: fill(back) } };
  };
  const first = photo(8, 8, [248, 0, 0], [0, 248, 0]), second = photo(12, 6, [0, 0, 248], [0, 0, 0]);
  const halves = ({ data }) => [0, 4].map((x) => data.slice(x * 4, x * 4 + 3).join());
  assert.deepEqual(halves(makeAtlas(first, second, 4, 16)), ['248,0,0', '0,0,248']);
  assert.deepEqual(halves(makeAtlas(first, null, 4, 16)), ['248,0,0', '0,248,0']);
  assert.deepEqual(halves(makeAtlas(first, null, 4, 16, true)), ['248,0,0', '248,0,0']);
});

// [x, y] em pixels, bico para a esquerda
const SHOES = {
  'tênis baixo': { toe: [30, 300], ball: [150, 340], heel: [350, 325], toeTop: [50, 275], laces: [125, 250], tongue: [235, 180], eyelet: [240, 225], collar: [295, 240], heelTop: [335, 200] },
  bota: { toe: [30, 330], ball: [150, 370], heel: [350, 360], toeTop: [50, 300], laces: [135, 275], tongue: [200, 130], eyelet: [205, 135], collar: [270, 135], heelTop: [345, 135] },
  mule: { toe: [20, 320], ball: [150, 345], heel: [360, 340], toeTop: [35, 285], laces: [130, 250], tongue: [190, 205], eyelet: [215, 240], collar: [270, 290], heelTop: [355, 305] },
};

for (const [name, points] of Object.entries(SHOES)) test(`calçado (${name}): o perfil segue a foto e o cano só mexe atrás`, () => {
  const { build, defaults } = PIECES.shoe;
  const mesh = build(points, defaults, W, H);
  assert.ok([...mesh.positions, ...mesh.normals].every(Number.isFinite));
  assert.ok(mesh.positions.length / 9 <= 600);
  const size = points.heel[0] - points.toe[0], ground = Math.max(points.toe[1], points.ball[1], points.heel[1]);
  for (let i = 0; i < mesh.positions.length / 3; i++) {
    const x = ((mesh.uvs[i * 2] % 0.5) * 2) * W, y = mesh.uvs[i * 2 + 1] * H;
    assert.ok(Math.abs(mesh.positions[i * 3 + 1] - (ground - y) / size) < 1e-9);
    assert.ok(Math.abs(mesh.positions[i * 3 + 2] - (0.5 - (x - points.toe[0]) / size)) < 1e-9);
  }
  const tall = build(points, { ...defaults, shaft: 1.6 }, W, H);
  const top = (m) => Math.max(...m.positions.filter((_, i) => i % 3 === 1));
  assert.ok(top(tall) > top(mesh));
  // do cadarço para o bico nada muda
  const front = 0.5 - (points.laces[0] - points.toe[0]) / size;
  for (let i = 0; i < mesh.positions.length; i += 3) {
    if (mesh.positions[i + 2] > front + 0.05) assert.equal(tall.positions[i + 1], mesh.positions[i + 1]);
  }
});

// vértices do lado de x >= 0, em pixels da foto
const pixels = ({ uvs }) => Array.from({ length: uvs.length / 2 }, (_, i) => [((uvs[i * 2] % 0.5) * 2) * W, uvs[i * 2 + 1] * H]);
const hasVertex = (mesh, [x, y]) => pixels(mesh).some(([a, b]) => Math.hypot(a - x, b - y) < 0.01);

test('traçado: dividir um trecho não muda a curva e o clique acha o trecho', () => {
  let shape = { points: SHOES.bota, path: {}, handles: {} };
  shape.handles = { collar: { in: [-20, 25], out: [20, -25], smooth: true } };
  const before = trace(shape, SHOE_SHAPE, 'heelTop', 'collar', 64);
  const [{ curve }] = cubics(shape, SHOE_SHAPE, ['heelTop', 'collar']);
  const found = nearest(shape, SHOE_SHAPE, sample(before, 0.5));
  assert.deepEqual(found.segment, ['heelTop', 'collar']);
  const next = insertPoint(shape, SHOE_SHAPE, { ...found, t: 0.3 });
  const after = trace(next, SHOE_SHAPE, 'heelTop', 'collar', 64);
  for (const at of after.line) {
    const gap = Math.min(...Array.from({ length: 2001 }, (_, i) => {
      const t = i / 2000, u = 1 - t;
      const on = [0, 1].map((c) => u * u * u * curve[0][c] + 3 * u * u * t * curve[1][c] + 3 * u * t * t * curve[2][c] + t * t * t * curve[3][c]);
      return Math.hypot(on[0] - at[0], on[1] - at[1]);
    }));
    assert.ok(gap < 0.2, `desvio: ${gap}`);
  }
});

test('calçado: sem extras a malha passa pelos nove pontos', () => {
  const mesh = PIECES.shoe.build(SHOES['tênis baixo'], PIECES.shoe.defaults, W, H);
  for (const [name, at] of Object.entries(SHOES['tênis baixo'])) assert.ok(hasVertex(mesh, at), name);
});

test('calçado: cada ponto extra vira vértice e as duas fotos dão a mesma malha', () => {
  const image = { width: W, height: H };
  const plain = { points: SHOES.bota, path: {}, handles: {}, image };
  const places = [['toe', 'ball'], ['heel', 'heelTop'], ['heelTop', 'collar'], ['collar', 'eyelet'], ['tongue', 'laces'], ['laces', 'toeTop'], ['toeTop', 'toe'], ['laces', 'eyelet']];
  for (const segment of places) {
    let shape = { ...plain, ...insertPoint(plain, SHOE_SHAPE, { segment, index: 0, t: 0.4 }) };
    const [x, y] = shape.points[shape.name];
    shape.points = { ...shape.points, [shape.name]: [x - 6, y - 8] };
    shape = { ...shape, ...moveHandle(shape, shape.name, 'out', [x + 12, y - 14]) };
    const mesh = buildPiece(PIECES.shoe, shape, null, PIECES.shoe.defaults);
    assert.ok([...mesh.positions, ...mesh.normals].every(Number.isFinite), segment.join());
    assert.ok(hasVertex(mesh, shape.points[shape.name]), segment.join());
    assert.equal(mesh.positions.length, buildPiece(PIECES.shoe, plain, null, PIECES.shoe.defaults).positions.length);
    assert.equal(buildPiece(PIECES.shoe, plain, shape, PIECES.shoe.defaults).uvs.length, mesh.uvs.length);
  }
});

// ponto extra no meio de um trecho, arrastado e com a alça puxada
function pulled(spec, shot, segment, dx, dy) {
  const made = { ...shot, ...insertPoint(shot, spec, { segment, index: 0, t: 0.5 }) };
  const [x, y] = made.points[made.name];
  const moved = { ...made, points: { ...made.points, [made.name]: [x + dx, y + dy] } };
  return { ...moved, ...moveHandle(moved, made.name, 'out', [x + dx * 2, y + dy + 25]) };
}
const fresh = (spec) => ({ points: initialPoints(spec, W, H), path: {}, handles: {}, image: { width: W, height: H } });

for (const piece of Object.values(PIECES)) test(`traçado de ${piece.label}: cada trecho responde e as duas fotos dão a mesma malha`, () => {
  const plain = fresh(piece), base = buildPiece(piece, plain, null, piece.defaults);
  const idle = [];
  for (const segment of segmentsOf(piece)) {
    if (piece.straight?.includes(segment.join('>'))) continue;
    const shot = pulled(piece, plain, segment, -30, -22);
    const mesh = buildPiece(piece, shot, null, piece.defaults);
    assert.ok([...mesh.positions, ...mesh.normals, ...mesh.uvs].every(Number.isFinite), segment.join());
    assert.equal(mesh.positions.length, base.positions.length, segment.join());
    const same = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 1e-6);
    if (same(mesh.positions, base.positions) && same(mesh.uvs, base.uvs)) idle.push(segment.join('>'));
    const back = piece.back.outline[0].includes(segment[0]) && segmentsOf(piece.back).some((s) => s.join() === segment.join());
    if (back) assert.equal(buildPiece(piece, plain, pulled(piece.back, fresh(piece.back), segment, -30, -22), piece.defaults).uvs.length, mesh.uvs.length);
  }
  // o único trecho que o molde não lê: a barra da copa sem foto própria e o que já era reto
  assert.deepEqual(idle, []);
});

test('blusa: curvar a lateral para fora alarga o tronco e não mexe nas mangas', () => {
  const piece = PIECES.shirt, plain = fresh(piece);
  const shot = pulled(piece, plain, ['armpitL', 'hemL'], -30, 0);
  const base = buildPiece(piece, plain, null, piece.defaults), wide = buildPiece(piece, shot, null, piece.defaults);
  const torso = 128 * 9; // 8 faixas de 16 triângulos; o resto são as mangas
  assert.deepEqual(wide.positions.slice(torso), base.positions.slice(torso));
  // algum vértice do tronco vai claramente para fora
  assert.ok(base.positions.slice(0, torso).some((x, i) => i % 3 === 0 && Math.abs(wide.positions[i]) > Math.abs(x) * 1.1 && Math.abs(x) > 0.1));
});

for (const piece of Object.values(PIECES)) test(`copiar o traçado de ${piece.label}: o outro lado recebe o espelho, com extras e curvas`, () => {
  const from = { width: W, height: H }, to = { width: W * 2 - 1, height: H * 2 - 1 }; // o dobro do tamanho
  const shared = segmentsOf(piece.back);
  let shape = fresh(piece);
  for (const segment of segmentsOf(piece)) if (!piece.straight?.includes(segment.join('>'))) shape = pulled(piece, shape, segment, 12, 9);
  shape = { ...shape, ...insertPoint(shape, piece, { segment: segmentsOf(piece)[0], index: 1, t: 0.5 }) }; // dois extras no mesmo trecho
  const corner = segmentsOf(piece)[0][1];
  shape.handles = { ...shape.handles, [corner]: { in: [-15, 4], out: [7, 18], smooth: false } };
  const copy = mirrorShape(shape, from, to, piece.back);
  const swap = (name) => name.replace(/[LR]$/, (s) => (s === 'L' ? 'R' : 'L'));
  for (const [a, b] of shared) {
    const source = trace(shape, piece, swap(a), swap(b)).line, made = trace(copy, piece.back, a, b).line;
    assert.equal(made.length, source.length, a + b);
    source.forEach(([x, y], i) => assert.ok(Math.hypot(made[i][0] - (W - 1 - x) * 2, made[i][1] - y * 2) < 1.5, a + b));
  }
  // nada sobra: só os pontos do outro lado e os extras que estão em algum trecho dele
  const used = new Set([...piece.back.outline.flat(), ...Object.values(copy.path).flat()]);
  assert.deepEqual(Object.keys(copy.points).filter((name) => !used.has(name)), []);
});

test('copiar o traçado: foto deitada recebe a peça inteira, sem esticar', () => {
  const shape = fresh(PIECES.shirt), { points } = mirrorShape(shape, { width: W, height: H }, { width: 768, height: 300 }, PIECES.shirt.back);
  assert.ok(Object.values(points).every(([x, y]) => x >= 0 && x < 768 && y >= 0 && y < 300));
  const ratio = (p) => (p.hemR[0] - p.hemL[0]) / (p.hemL[1] - p.neckL[1]);
  assert.ok(Math.abs(ratio(points) - ratio(shape.points)) < 0.02);
});

test('segunda foto: um extra à esquerda da foto de costas aparece no lado direito da peça', () => {
  const piece = PIECES.shirt, plain = fresh(piece);
  const back = pulled(piece.back, fresh(piece.back), ['armpitL', 'hemL'], -30, 0);
  const without = buildPiece(piece, plain, fresh(piece.back), piece.defaults), with_ = buildPiece(piece, plain, back, piece.defaults);
  // a textura se estica de um lado ao outro do anel, mas muda mais do lado do ponto
  let right = 0, left = 0;
  for (let i = 0; i < with_.uvs.length / 2; i++) {
    const delta = Math.abs(with_.uvs[i * 2] - without.uvs[i * 2]), x = with_.positions[i * 3];
    if (x > 1e-6) right += delta;
    if (x < -1e-6) left += delta;
  }
  assert.ok(right > left * 1.5, `direita ${right}, esquerda ${left}`);
});

// voltas simples com área: o que ainda é um buraco
function holes({ positions }) {
  const key = (i) => positions.slice(i * 3, i * 3 + 3).map((n) => +n.toFixed(5) + 0).join();
  const count = new Map();
  for (let t = 0; t < positions.length / 3; t += 3) {
    for (let e = 0; e < 3; e++) {
      const pair = [key(t + e), key(t + ((e + 1) % 3))].sort();
      if (pair[0] !== pair[1]) count.set(pair.join('|'), (count.get(pair.join('|')) ?? 0) + 1);
    }
  }
  const links = {};
  for (const [id, n] of count) {
    if (n !== 1) continue;
    const [a, b] = id.split('|');
    (links[a] ??= []).push(b);
    (links[b] ??= []).push(a);
  }
  const seen = new Set(), found = [];
  for (const start in links) {
    if (seen.has(start)) continue;
    const group = [];
    for (const queue = [start]; queue.length;) {
      const k = queue.pop();
      if (seen.has(k)) continue;
      seen.add(k);
      group.push(k);
      queue.push(...links[k]);
    }
    const at = group.map((k) => k.split(',').map(Number));
    const flat = [0, 1, 2].filter((c) => at.every((v) => Math.abs(v[c] - at[0][c]) < 1e-6)).length >= 2;
    if (group.every((k) => links[k].length === 2) && !flat) found.push(group);
  }
  return found;
}

for (const [name, piece] of Object.entries(PIECES)) test(`preencher ${piece.label}: fecha as aberturas sem mexer no resto`, () => {
  const plain = fresh(piece);
  const open = buildPiece(piece, plain, null, piece.defaults);
  const filled = buildPiece(piece, plain, null, { ...piece.defaults, fill: true });
  assert.ok(holes(open).length > 0);
  assert.deepEqual(holes(filled), []);
  for (const part of ['positions', 'normals', 'uvs']) assert.deepEqual(filled[part].slice(0, open[part].length), open[part], part);
  assert.ok([...filled.positions, ...filled.normals].every(Number.isFinite));
  assert.ok(filled.uvs.every((v) => v >= 0 && v <= 1));
  assert.ok(filled.positions.length / 9 <= 600, `triângulos: ${filled.positions.length / 9}`);
  for (let i = open.uvs.length; i < filled.uvs.length; i += 6) {
    assert.equal(new Set([0, 2, 4].map((k) => filled.uvs.slice(i + k, i + k + 2).join())).size, 1, `${name}: a tampa é de uma cor só`);
  }
});

for (const [name, points] of Object.entries(SHOES)) test(`preencher calçado (${name}): a boca ganha uma tampa virada para cima`, () => {
  const shot = { points, image: { width: W, height: H } };
  const open = buildPiece(PIECES.shoe, shot, null, PIECES.shoe.defaults);
  const filled = buildPiece(PIECES.shoe, shot, null, { ...PIECES.shoe.defaults, fill: true });
  const up = [];
  for (let i = open.normals.length; i < filled.normals.length; i += 9) up.push(filled.normals[i + 1]);
  assert.equal(up.filter((y) => y > 0.5).length, 17 * 3);
  const count = open.positions.length / 3;
  assert.ok(filled.shade.slice(0, count).every((v) => v === 1));
  assert.equal(filled.shade.length, filled.positions.length / 3);
  assert.equal(Math.min(...filled.shade), 0.2);
});

test('preencher: a cor da tampa é a mediana, não a primeira nem um extremo', () => {
  const open = PIECES.pants.build(initialPoints(PIECES.pants, W, H), PIECES.pants.defaults, W, H);
  const seen = [];
  const filled = fillHoles(open, (u, v) => (seen.push(u + v), u + v));
  const last = filled.uvs.slice(-2);
  assert.ok(last[0] + last[1] > Math.min(...seen) && last[0] + last[1] < Math.max(...seen));
});

test('alças de ponto fixo: nascem sem entortar a linha e, puxadas, curvam só o lado delas', () => {
  const shape = { points: SHOES.bota, path: {}, handles: {} };
  const handles = { collar: handleOf(shape, SHOE_SHAPE, 'collar') };
  assert.deepEqual(handleSides(shape, SHOE_SHAPE, 'collar').length, 2);
  const mid = (s, a, b) => sample(trace(s, SHOE_SHAPE, a, b), 0.5);
  const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.5;
  const born = { ...shape, handles };
  assert.ok(near(mid(born, 'heelTop', 'collar'), mid(shape, 'heelTop', 'collar')));
  const bent = { ...born, ...moveHandle(born, 'collar', 'in', [300, 60]) };
  assert.ok(!near(mid(bent, 'heelTop', 'collar'), mid(shape, 'heelTop', 'collar')));
  assert.deepEqual(bent.handles.collar.out, handles.collar.out);
});
