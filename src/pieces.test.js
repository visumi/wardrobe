import test from 'node:test';
import assert from 'node:assert/strict';
import { makeSides, makeAtlas, cutOut, shiftPoints } from './texture.js';
import { initialPoints } from './points.js';
import { PIECES } from './pieces.js';
import { buildPiece } from './mesh.js';

const W = 381, H = 463;

// bordas abertas de propósito: gola, barra, punhos, cintura, base da copa...
const OPEN = { shirt: 28, tee: 28, pants: 20 };
for (const [name, piece] of Object.entries(PIECES)) test(`molde de ${piece.label}: até 300 triângulos, sem NaN e costuras fechadas`, () => {
  const points = initialPoints(piece, W, H);
  const mesh = piece.build(points, piece.defaults, W, H);
  assert.ok(mesh.positions.every(Number.isFinite));
  assert.ok(mesh.normals.every(Number.isFinite));
  assert.ok(mesh.uvs.every((v) => v >= 0 && v <= 1));
  assert.ok(mesh.positions.length / 9 <= 300, `triângulos: ${mesh.positions.length / 9}`);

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
