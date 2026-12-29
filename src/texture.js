// Textura a partir da foto: frente, costas sem estampa, redução e paleta. Funções puras sobre RGBA.

// Pinta cada pixel fora de `known` com a cor do pixel conhecido mais próximo (BFS).
export function fillFrom(rgba, known, w, h) {
  const out = new Uint8ClampedArray(rgba);
  const seen = Uint8Array.from(known, (v) => (v ? 1 : 0));
  const queue = new Int32Array(w * h);
  let tail = 0;
  for (let i = 0; i < w * h; i++) if (seen[i]) queue[tail++] = i;
  for (let head = 0; head < tail; head++) {
    const i = queue[head], x = i % w;
    for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
      if (j < 0 || j >= w * h || seen[j]) continue;
      seen[j] = 1;
      out.copyWithin(j * 4, i * 4, i * 4 + 4);
      queue[tail++] = j;
    }
  }
  return out;
}

export function fabricColor(rgba, mask) {
  return [0, 1, 2].map((c) => {
    const values = [];
    for (let i = 0; i < mask.length; i++) if (mask[i]) values.push(rgba[i * 4 + c]);
    values.sort((a, b) => a - b);
    return values[values.length >> 1] ?? 128;
  });
}

function grow(mask, w, h, rounds) {
  for (let n = 0; n < rounds; n++) {
    const next = mask.slice();
    for (let i = 0; i < w * h; i++) {
      if (mask[i - 1] || mask[i + 1] || mask[i - w] || mask[i + w]) next[i] = 1;
    }
    mask = next;
  }
  return mask;
}

// Estampa = o que não é o tecido mais claro/escuro (dobras continuam).
export function printMask(rgba, mask, w, h) {
  const f = fabricColor(rgba, mask);
  const f2 = f[0] ** 2 + f[1] ** 2 + f[2] ** 2 || 1;
  const print = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    if (!mask[i]) continue;
    const r = rgba[i * 4], g = rgba[i * 4 + 1], b = rgba[i * 4 + 2];
    const k = (r * f[0] + g * f[1] + b * f[2]) / f2;
    const off = Math.hypot(r - k * f[0], g - k * f[1], b - k * f[2]);
    // em tecido escuro, 18% a mais de luz ainda é só dobra: exige também uma diferença absoluta
    const bright = k > 1.18 && (k - 1) * Math.sqrt(f2) > 50;
    if (off > 30 || bright || k < 0.4) print[i] = 1;
  }
  return grow(print, w, h, 4);
}

// Suaviza só o que foi preenchido, para não ficar riscado; altera `rgba` no lugar.
function smoothFill(rgba, known, w, h, rounds) {
  for (let n = 0; n < rounds; n++) {
    for (let i = w; i < w * h - w; i++) {
      if (known[i]) continue;
      for (let c = 0; c < 3; c++) {
        const j = i * 4 + c;
        rgba[j] = (rgba[j - 4] + rgba[j + 4] + rgba[j - w * 4] + rgba[j + w * 4]) / 4;
      }
    }
  }
}

// Come a borda da máscara, onde a cor da peça já vem misturada com a do fundo.
function erode(mask, w, h, rounds) {
  for (let n = 0; n < rounds; n++) {
    mask = mask.map((v, i) => {
      const x = i % w;
      return v && (x === 0 || mask[i - 1]) && (x === w - 1 || mask[i + 1]) && (i < w || mask[i - w]) && (i >= w * (h - 1) || mask[i + w]) ? 1 : 0;
    });
  }
  return mask;
}

export function makeSides(rgba, fullMask, w, h) {
  const mask = erode(fullMask, w, h, Math.max(1, Math.round(w * 0.015)));
  const front = fillFrom(rgba, mask, w, h);
  const print = printMask(rgba, mask, w, h);
  const plain = mask.map((v, i) => (v && !print[i] ? 1 : 0));
  const back = fillFrom(rgba, plain, w, h);
  smoothFill(back, plain, w, h, 12);
  return { front, back };
}

export const shiftPoints = (points, { x0, y0 }) =>
  Object.fromEntries(Object.entries(points).map(([name, [x, y]]) => [name, [x - x0, y - y0]]));

// Máscara (0/1) do que está dentro de qualquer um dos contornos (par-ímpar, linha a linha).
function polygonMask(polygons, w, h) {
  const mask = new Uint8Array(w * h);
  for (const polygon of polygons) {
    for (let y = 0; y < h; y++) {
      const crossings = [];
      polygon.forEach(([x1, y1], i) => {
        const [x2, y2] = polygon[(i + 1) % polygon.length];
        if ((y1 <= y) !== (y2 <= y)) crossings.push(x1 + ((y - y1) / (y2 - y1)) * (x2 - x1));
      });
      crossings.sort((a, b) => a - b);
      for (let i = 0; i < crossings.length; i += 2) {
        mask.fill(1, y * w + Math.max(0, Math.ceil(crossings[i])), y * w + Math.min(w, Math.floor(crossings[i + 1]) + 1));
      }
    }
  }
  return mask;
}

// Recorta a foto em volta dos pontos (para a textura não gastar resolução com o fundo) e gera frente e costas.
// `wholePhoto`: a frente usa a foto como está, sem limitar ao contorno.
export function cutOut({ data, width, height }, points, outline, wholePhoto) {
  const span = (axis, max) => {
    const values = Object.values(points).map((p) => p[axis]);
    const low = Math.min(...values), high = Math.max(...values);
    // mínimo de 64 px: pontos amontoados não podem gerar uma textura sem altura
    const size = Math.min(max, Math.max(64, Math.round((high - low) * 1.12) + 1));
    return [Math.max(0, Math.min(max - size, Math.round((low + high - size) / 2))), size];
  };
  const [x0, w] = span(0, width), [y0, h] = span(1, height);
  const part = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    const from = ((y + y0) * width + x0) * 4;
    part.set(data.subarray(from, from + w * 4), y * w * 4);
  }
  const at = shiftPoints(points, { x0, y0 });
  const mask = wholePhoto ? new Uint8Array(w * h).fill(1) : polygonMask(outline.map((names) => names.map((n) => at[n])), w, h);
  return { x0, y0, image: { data: part, width: w, height: h }, sides: makeSides(part, mask, w, h) };
}

export function downscale(rgba, w, h, outW, outH) {
  const out = new Uint8ClampedArray(outW * outH * 4);
  for (let y = 0; y < outH; y++) {
    const y0 = Math.floor((y * h) / outH), y1 = Math.max(y0 + 1, Math.floor(((y + 1) * h) / outH));
    for (let x = 0; x < outW; x++) {
      const x0 = Math.floor((x * w) / outW), x1 = Math.max(x0 + 1, Math.floor(((x + 1) * w) / outW));
      const sum = [0, 0, 0];
      for (let yy = y0; yy < y1; yy++) {
        for (let xx = x0; xx < x1; xx++) for (let c = 0; c < 3; c++) sum[c] += rgba[(yy * w + xx) * 4 + c];
      }
      const count = (x1 - x0) * (y1 - y0), i = (y * outW + x) * 4;
      for (let c = 0; c < 3; c++) out[i + c] = sum[c] / count;
      out[i + 3] = 255;
    }
  }
  return out;
}

// Paleta por median cut; altera `rgba` no lugar.
export function quantize(rgba, colors) {
  const spread = (box) => [0, 1, 2].map((c) => {
    let min = 255, max = 0;
    for (const i of box) { min = Math.min(min, rgba[i + c]); max = Math.max(max, rgba[i + c]); }
    return max - min;
  });
  const make = (box) => {
    const s = spread(box), range = Math.max(...s);
    return { box, channel: s.indexOf(range), range };
  };
  const boxes = [make(Array.from({ length: rgba.length / 4 }, (_, i) => i * 4))];
  while (boxes.length < colors) {
    boxes.sort((a, b) => b.range - a.range);
    const { box, channel, range } = boxes[0];
    if (!range) break;
    box.sort((a, b) => rgba[a + channel] - rgba[b + channel]);
    boxes.splice(0, 1, make(box.slice(0, box.length >> 1)), make(box.slice(box.length >> 1)));
  }
  for (const { box } of boxes) {
    const sum = [0, 0, 0];
    for (const i of box) for (let c = 0; c < 3; c++) sum[c] += rgba[i + c];
    for (const i of box) for (let c = 0; c < 3; c++) rgba[i + c] = sum[c] / box.length;
  }
  return rgba;
}

// Atlas: frente à esquerda, costas à direita. Cada foto é { image, sides } e pode ter um tamanho diferente.
// Sem a foto de trás: costas sem estampa, ou a própria primeira foto se `mirrored` (tênis).
export function makeAtlas(first, second, size, colors, mirrored = false) {
  const outH = Math.round((size * first.image.height) / first.image.width);
  const behind = second ? [second.sides.front, second.image] : [mirrored ? first.sides.front : first.sides.back, first.image];
  const sides = [[first.sides.front, first.image], behind].map(([rgba, { width, height }]) => downscale(rgba, width, height, size, outH));
  const atlas = new Uint8ClampedArray(size * 2 * outH * 4);
  for (let y = 0; y < outH; y++) {
    sides.forEach((side, n) => {
      atlas.set(side.subarray(y * size * 4, (y + 1) * size * 4), (y * size * 2 + n * size) * 4);
    });
  }
  return { data: quantize(atlas, colors), width: size * 2, height: outH };
}
