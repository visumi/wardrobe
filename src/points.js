// Posição inicial dos pontos: o desenho da peça no meio da foto, para o usuário arrastar até o lugar.

// spec.points: { nome: [x, y, rótulo, tipo] }. Com tipo = dos dois lados, espelhado; sem tipo = ponto único.
export function initialPoints({ points: spec, ratio }, width, height) {
  const w = Math.min(width, height / ratio) * 0.8, h = w * ratio; // 80% da foto, na proporção da peça
  const points = {};
  for (const [name, [rx, ry, , kind]] of Object.entries(spec)) {
    for (const side of kind ? ['L', 'R'] : ['']) {
      points[name + side] = [
        Math.round((width - w) / 2 + (side === 'R' ? 1 - rx : rx) * w),
        Math.round((height - h) / 2 + ry * h),
      ];
    }
  }
  return points;
}

export const baseName = (spec, name) => (spec[name] ? name : name.slice(0, -1));

export function pointLabel(spec, name) {
  if (spec[name]) return spec[name][2];
  return `${spec[name.slice(0, -1)][2]} ${name.endsWith('L') ? 'esquerda' : 'direita'} da foto`;
}
