// Ajudantes de malha dos moldes. Funções puras.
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

// A forma vem da primeira foto; a segunda só muda de onde as costas tiram a textura (a ordem dos triângulos é a mesma).
export function buildPiece(piece, front, back, params) {
  const mesh = piece.build(front.points, params, front.image.width, front.image.height);
  if (!back) return mesh;
  // a esquerda da foto de trás é o lado direito da peça vista de frente
  const swapped = Object.fromEntries(Object.entries(back.points).map(([name, at]) =>
    [name.replace(/[LR]$/, (s) => (s === 'L' ? 'R' : 'L')), at]));
  const { uvs } = piece.build(swapped, params, back.image.width, back.image.height);
  return { ...mesh, uvs: mesh.uvs.map((v, i) => (mesh.uvs[i - (i % 2)] >= 0.5 ? uvs[i] : v)) };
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
