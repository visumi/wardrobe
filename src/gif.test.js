import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp'; // só no teste: leitor independente
import { encodeGif } from './gif.js';

test('gif: leitor independente recupera pixels, transparência, tempo e loop', async () => {
  const size = 90, scale = 2;
  let seed = 1;
  const random = () => (seed = (seed * 48271) % 2147483647);
  // ruído com poucas cores enche a tabela do LZW várias vezes
  const frames = [0, 1, 2].map(() => {
    const f = new Uint8Array(size * size * 4);
    for (let i = 0; i < f.length; i += 4) if (random() % 3) f.set([random() % 6 * 50, random() % 6 * 50, 80, 255], i);
    return f;
  });
  const bytes = Buffer.from(await encodeGif(frames, size, { delay: 8, scale }).arrayBuffer());
  const image = sharp(bytes, { animated: true });
  const { pages, delay, loop } = await image.metadata();
  assert.deepEqual({ pages, delay, loop }, { pages: 3, delay: [80, 80, 80], loop: 0 });

  const { data, info } = await image.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const full = size * scale;
  assert.equal(info.width, full);
  frames.forEach((f, n) => {
    for (let y = 0; y < full; y++) {
      for (let x = 0; x < full; x++) {
        const got = data.subarray(((n * full + y) * full + x) * 4).subarray(0, 4);
        const want = f.subarray(((y >> 1) * size + (x >> 1)) * 4).subarray(0, 4);
        if (got[3] !== want[3] || (want[3] && got.compare(want))) assert.fail(`quadro ${n} (${x},${y}): ${got.join()} ≠ ${want.join()}`);
      }
    }
  });
});
