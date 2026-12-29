// Molde low-poly de blusa e camiseta: pontos da foto + controles -> triângulos. Funções puras.
export const DEFAULT_PARAMS = {
  width: 1, length: 1, volume: 1, sleeveLength: 1, sleeveWidth: 1, collar: 1, hem: 1,
};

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
export function buildGarment(p, params, imageW, imageH, { angle = 0.24, cuff = 0.9 } = {}) {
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
  const pair = (name) => [p[name + 'L'], p[name + 'R']];
  const between = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t)];
  const hemPhoto = pair('hem'), pitPhoto = pair('armpit');
  const shoulderPhoto = pair('shoulder'), neckPhoto = pair('neck');

  const torsoRing = (y, rx, rz, photo) => Array.from({ length: 8 }, (_, j) => {
    const a = (j * Math.PI) / 4;
    const c = Math.cos(a), s = Math.sin(a);
    const x = Math.sign(c) * Math.abs(c) ** 0.7; // seção mais quadrada que um círculo
    const z = Math.sign(s) * Math.abs(s) ** 0.7;
    const nl = Math.hypot(c / rx, s / rz) || 1;
    return {
      pos: [x * rx, y, z * rz * (Math.abs(c) < 0.99 ? 1 : 0)],
      nor: [c / rx / nl, 0, s / rz / nl],
      photo: mix(photo[0], photo[1], (x + 1) / 2),
    };
  });

  const d = k.volume;
  const rise = Math.min(m.rise * 0.6, 0.12); // a foto mostra a gola de trás, mais alta que a da frente
  bands([
    torsoRing(-length, hemW * 0.93 * k.hem, 0.19 * d, hemPhoto),
    torsoRing(-length + 0.08, hemW * 1.02, 0.22 * d, between(hemPhoto, pitPhoto, 0.08)),
    torsoRing(lerp(-length, armpitY, 0.5), lerp(hemW, chest, 0.5), 0.23 * d, between(hemPhoto, pitPhoto, 0.5)),
    torsoRing(armpitY, chest, 0.25 * d, pitPhoto),
    torsoRing(-0.03, 0.44 * k.width, 0.19 * d, shoulderPhoto),
    torsoRing(rise, neckW * 1.1, 0.13 * d, between(neckPhoto, shoulderPhoto, 0.3)),
    torsoRing(rise + 0.04, neckW, 0.12 * d, between(neckPhoto, shoulderPhoto, 0.18)),
  ]);

  // Mangas: anéis de 6 lados ao longo de uma pose em A
  for (const [side, dir] of [['L', -1], ['R', 1]]) {
    const along = [dir * Math.sin(angle), -Math.cos(angle)];
    const out = [dir * Math.cos(angle), Math.sin(angle)];
    const start = [dir * 0.38 * k.width, -0.15];
    const armLen = m.arm * k.sleeveLength;
    const top = Math.min(0.17, m.armpit * 0.35);
    const elbow = Math.max(0.08, m.elbow / 2);
    const wrist = Math.max(0.05, m.wrist / 2);
    const outer = [p['shoulder' + side], p['elbowOut' + side], p['wristOut' + side]];
    const inner = [p['armpit' + side], p['elbowIn' + side], p['wristIn' + side]];
    const at = (line, t) => (t < 0.5 ? mix(line[0], line[1], t * 2) : mix(line[1], line[2], t * 2 - 1));

    const profile = [
      [0, top], [0.25, lerp(top, elbow, 0.5)], [0.5, elbow], [0.88, lerp(elbow, wrist, 0.76) * lerp(cuff, 1, 0.5)], [1, wrist * cuff],
    ];
    const rings = profile.map(([t, radius]) => {
      const r = radius * k.sleeveWidth;
      return Array.from({ length: 6 }, (_, j) => {
        const a = (j * Math.PI) / 3;
        const c = Math.cos(a), s = Math.sin(a);
        return {
          pos: [
            start[0] + along[0] * armLen * t + out[0] * c * r,
            start[1] + along[1] * armLen * t + out[1] * c * r,
            s * r * d,
          ],
          nor: [out[0] * c, out[1] * c, s],
          photo: mix(at(inner, t), at(outer, t), (c + 1) / 2),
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
export function buildTee(p, params, imageW, imageH) {
  const elbows = {};
  for (const d of ['L', 'R']) {
    elbows['elbowOut' + d] = mix(p['shoulder' + d], p['wristOut' + d], 0.5);
    elbows['elbowIn' + d] = mix(p['armpit' + d], p['wristIn' + d], 0.5);
  }
  return buildGarment({ ...p, ...elbows }, params, imageW, imageH, { angle: 0.5, cuff: 1 });
}
