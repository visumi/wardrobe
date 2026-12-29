// Ajudantes de malha dos moldes. Funções puras.
import { trace } from './points.js';

// Cada vértice é { pos: [x, y, z], photo: [x, y] em pixels da foto }.
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a) => { const l = Math.hypot(...a) || 1; return a.map((c) => c / l); };

export const lerp = (a, b, t) => a + (b - a) * t;
export const mix = (a, b, t) => a.map((c, k) => lerp(c, b[k], t));
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
// ponto em `t` (0 a 1) de uma linha quebrada; `stops` diz onde fica cada vértice dela
export function along(line, stops, t) {
  const k = Math.max(1, stops.findIndex((s, i) => i > 0 && t <= s));
  return mix(line[k - 1], line[k], (t - stops[k - 1]) / (stops[k] - stops[k - 1]));
}

export function quad(out, a, b, c, d, center, back = false) {
  out.push({ verts: [a, b, c], center, back }, { verts: [a, c, d], center, back });
}

// Tubo entre anéis com o mesmo número de vértices; a primeira metade de cada anel é a frente.
export function tube(out, rings) {
  const mid = (ring) => [0, 1, 2].map((c) => ring.reduce((s, v) => s + v.pos[c], 0) / ring.length);
  for (let i = 0; i < rings.length - 1; i++) {
    const lo = rings[i], hi = rings[i + 1], n = lo.length;
    const center = mix(mid(lo), mid(hi), 0.5);
    for (let j = 0; j < n; j++) {
      const k = (j + 1) % n;
      quad(out, lo[j], lo[k], hi[k], hi[j], center, j >= n / 2);
    }
  }
}

// a esquerda da foto de trás é o lado direito da peça vista de frente
export const swapSide = (name) => name.replace(/[LR]$/, (s) => (s === 'L' ? 'R' : 'L'));

// A forma vem da primeira foto; a segunda só muda de onde as costas tiram a textura (a ordem dos triângulos é a mesma).
export function buildPiece(piece, front, back, params) {
  // o molde pede trechos do traçado pelo nome dos pontos
  const tracer = (shot, spec, name = (n) => n) => (a, b) => trace(shot, spec, name(a), name(b));
  const mesh = piece.build(front.points, params, front.image.width, front.image.height, tracer(front, piece));
  // brilho do pixel da foto que o atlas mostra em (u, v); mesma escolha de fotos que o makeAtlas
  const light = (u, v) => {
    const shot = u < 0.5 ? front : back ?? front;
    const rgba = shot.sides?.[u < 0.5 || back || piece.wholePhoto ? 'front' : 'back'];
    if (!rgba) return 0;
    const { width, height } = shot.image;
    const x = Math.min(width - 1, Math.floor((u < 0.5 ? u : u - 0.5) * 2 * width));
    const i = (Math.min(height - 1, Math.floor(v * height)) * width + x) * 4;
    return 0.3 * rgba[i] + 0.6 * rgba[i + 1] + 0.1 * rgba[i + 2];
  };
  const done = (m) => (params.fill ? fillHoles(m, light) : m);
  if (!back) return done(mesh);
  const swapped = Object.fromEntries(Object.entries(back.points).map(([name, at]) => [swapSide(name), at]));
  const { uvs } = piece.build(swapped, params, back.image.width, back.image.height, tracer(back, piece.back, swapSide));
  return done({ ...mesh, uvs: mesh.uvs.map((v, i) => (mesh.uvs[i - (i % 2)] >= 0.5 ? uvs[i] : v)) });
}

// [distância do centro até a borda, claridade]: escurece para dentro, como um buraco
const DEPTH = [[1, 1], [0.85, 0.45], [0, 0.2]];

// Tampa cada abertura de borda a borda. Cada tampa tem uma cor só (a de brilho mediano junto à borda) e sombra em `shade`.
// shortcut: o leque a partir do centro pode dobrar a tampa numa borda muito recortada; se acontecer, triangular por recorte de orelhas.
export function fillHoles({ positions, normals, uvs }, light = () => 0) {
  const at = (i) => positions.slice(i * 3, i * 3 + 3);
  const key = (i) => at(i).map((n) => +n.toFixed(5) + 0).join(); // + 0: -0 e 0 são o mesmo vértice
  const edges = new Map();
  for (let t = 0; t < positions.length / 3; t += 3) {
    for (let e = 0; e < 3; e++) {
      const a = t + e, b = t + ((e + 1) % 3), ka = key(a), kb = key(b);
      if (ka === kb) continue;
      const id = ka < kb ? ka + '|' + kb : kb + '|' + ka;
      edges.set(id, edges.has(id) ? null : { a, b, inner: t + ((e + 2) % 3), ka, kb }); // null: aresta fechada
    }
  }
  const links = new Map();
  for (const edge of edges.values()) {
    if (!edge) continue;
    for (const k of [edge.ka, edge.kb]) links.set(k, [...(links.get(k) ?? []), edge]);
  }

  const out = { positions: [...positions], normals: [...normals], uvs: [...uvs], shade: new Array(positions.length / 3).fill(1) };
  const seen = new Set();
  for (const start of links.keys()) {
    if (seen.has(start)) continue;
    // o trecho ligado; só é uma abertura se cada vértice tem exatamente duas arestas
    let simple = true;
    for (const queue = [start]; queue.length;) {
      const k = queue.pop();
      if (seen.has(k)) continue;
      seen.add(k);
      simple &&= links.get(k).length === 2;
      queue.push(...links.get(k).map((e) => (e.ka === k ? e.kb : e.ka)));
    }
    if (!simple) continue;
    const ring = [], sides = [];
    for (let k = start, edge = links.get(start)[0]; ;) {
      const forward = edge.ka === k;
      ring.push({ at: at(forward ? edge.a : edge.b) });
      sides.push(edge);
      k = forward ? edge.kb : edge.ka;
      if (k === start) break;
      edge = links.get(k).find((e) => e !== edge);
    }

    // direção da tampa: soma das áreas, apontando para longe do triângulo vizinho
    const n = ring.length;
    let area = [0, 0, 0], away = [0, 0, 0];
    ring.forEach((v, i) => {
      const next = ring[(i + 1) % n].at;
      area = area.map((c, j) => c + cross(v.at, next)[j]);
      away = away.map((c, j) => c + v.at[j] - at(sides[i].inner)[j]);
    });
    if (Math.hypot(...area) < 1e-6) continue; // fenda sem área: não há o que tampar
    const normal = norm(dot(area, away) < 0 ? area.map((c) => -c) : area);

    // os vértices de dentro ficam no tecido; os da borda podem cair no fundo da foto
    const inner = sides.map(({ inner: i }) => [uvs[i * 2], uvs[i * 2 + 1]]);
    const color = inner.sort((a, b) => light(...a) - light(...b))[n >> 1];

    const center = [0, 1, 2].map((c) => ring.reduce((sum, v) => sum + v.at[c], 0) / n);
    const point = (i, [reach, light]) => ({ at: mix(center, ring[i % n].at, reach), light });
    const [rim, mid, core] = DEPTH;
    for (let i = 0; i < n; i++) {
      const a = point(i, rim), b = point(i + 1, rim), c = point(i + 1, mid), d = point(i, mid);
      for (const v of [a, b, c, a, c, d, d, c, point(i, core)]) {
        out.positions.push(...v.at);
        out.normals.push(...normal);
        out.uvs.push(...color);
        out.shade.push(v.light);
      }
    }
  }
  return out;
}

// Triângulos -> atributos, com normais suaves. `center` fica do lado de dentro.
// Metade esquerda do atlas = frente, metade direita = costas.
export function toMesh(triangles, imageW, imageH) {
  const sums = new Map();
  const key = (v) => v.pos.map((n) => n.toFixed(5)).join();
  for (const { verts, center } of triangles) {
    const [a, b, c] = verts.map((v) => v.pos);
    let n = cross(sub(b, a), sub(c, a));
    if (dot(n, sub(mix(mix(a, b, 0.5), c, 1 / 3), center)) < 0) n = n.map((v) => -v);
    for (const v of verts) {
      const s = sums.get(key(v)) ?? [0, 0, 0];
      sums.set(key(v), s.map((c0, k) => c0 + n[k]));
    }
  }
  const clamp = (n) => Math.min(1, Math.max(0, n));
  const positions = [], normals = [], uvs = [];
  for (const { verts, back } of triangles) {
    for (const v of verts) {
      positions.push(...v.pos);
      normals.push(...norm(sums.get(key(v))));
      uvs.push(clamp(v.photo[0] / imageW) / 2 + (back ? 0.5 : 0), clamp(v.photo[1] / imageH));
    }
  }
  return { positions, normals, uvs };
}
