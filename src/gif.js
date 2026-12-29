// GIF animado em loop com fundo transparente, a partir de quadros RGBA quadrados.
import { quantize } from './texture.js';

const CLEAR = 256, END = 257;

function lzw(pixels) {
  const bytes = [], table = new Map();
  let buffer = 0, bits = 0, size = 9, next = END + 1;
  const emit = (code) => {
    buffer |= code << bits;
    for (bits += size; bits >= 8; bits -= 8) { bytes.push(buffer & 255); buffer >>>= 8; }
  };
  emit(CLEAR);
  let prefix = pixels[0];
  for (let i = 1; i < pixels.length; i++) {
    const key = (prefix << 8) | pixels[i], found = table.get(key);
    if (found !== undefined) { prefix = found; continue; }
    emit(prefix);
    if (next === 4096) {
      emit(CLEAR);
      table.clear();
      size = 9;
      next = END + 1;
    } else {
      if (next === 1 << size) size++;
      table.set(key, next++);
    }
    prefix = pixels[i];
  }
  emit(prefix);
  if (next === 1 << size && size < 12) size++; // o leitor já cresceu o código ao ler o último
  emit(END);
  if (bits) bytes.push(buffer & 255);
  return bytes;
}

// Uma paleta só para todos os quadros, senão as cores piscam; o índice 0 é o transparente.
function sharedPalette(frames) {
  const colors = new Set();
  for (const f of frames) {
    for (let i = 0; i < f.length; i += 4) if (f[i + 3]) colors.add((f[i] << 16) | (f[i + 1] << 8) | f[i + 2]);
  }
  const reduced = quantize(new Uint8ClampedArray([...colors].flatMap((c) => [c >> 16, (c >> 8) & 255, c & 255, 255])), 255);
  const palette = new Uint8Array(256 * 3), slots = new Map(), index = new Map();
  [...colors].forEach((color, n) => {
    const rgb = reduced.subarray(n * 4, n * 4 + 3), key = rgb.join();
    if (!slots.has(key)) {
      slots.set(key, slots.size + 1);
      palette.set(rgb, slots.size * 3);
    }
    index.set(color, slots.get(key));
  });
  return { palette, index };
}

// `delay` em centésimos de segundo; `scale` repete os pixels, para o GIF não borrar ao ser ampliado.
export function encodeGif(frames, size, { delay, scale = 1 }) {
  const { palette, index } = sharedPalette(frames);
  const full = size * scale, word = (n) => [n & 255, n >> 8];
  const parts = [
    new TextEncoder().encode('GIF89a'), [...word(full), ...word(full), 0xf7, 0, 0], palette,
    [0x21, 0xff, 11], new TextEncoder().encode('NETSCAPE2.0'), [3, 1, 0, 0, 0], // loop infinito
  ];
  for (const f of frames) {
    const pixels = new Uint8Array(full * full);
    for (let i = 0; i < pixels.length; i++) {
      const p = (Math.floor(i / full / scale) * size + Math.floor((i % full) / scale)) * 4;
      if (f[p + 3]) pixels[i] = index.get((f[p] << 16) | (f[p + 1] << 8) | f[p + 2]);
    }
    // 0x09: usa transparência e limpa o quadro antes do próximo
    parts.push([0x21, 0xf9, 4, 0x09, ...word(delay), 0, 0], [0x2c, 0, 0, 0, 0, ...word(full), ...word(full), 0, 8]);
    const data = lzw(pixels);
    for (let i = 0; i < data.length; i += 255) {
      const block = data.slice(i, i + 255);
      parts.push([block.length], block);
    }
    parts.push([0]);
  }
  parts.push([0x3b]);
  return new Blob(parts.map((p) => Uint8Array.from(p)), { type: 'image/gif' });
}
