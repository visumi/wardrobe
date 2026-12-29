// Estado do estúdio fora dos componentes: sobrevive à ida à página inicial e a fotos ainda carregando.
import { useSyncExternalStore } from 'react';
import { PIECES } from './pieces.js';
import { preparePhoto, rotatePhoto } from './photo.js';
import { cutOut } from './texture.js';
import { trace } from './points.js';

export const MAX_MB = 10;
const EMPTY = { file: null, shot: null, busy: false, error: '' };

let state = {
  active: 'shirt', size: '128', colors: '256', jitter: 1, lines: '240', view: 'split',
  format: 'gif', delay: 8, spinning: false,
  pieces: Object.fromEntries(Object.entries(PIECES).map(([name, piece]) => [
    name, { side: 'front', params: piece.defaults, front: EMPTY, back: EMPTY },
  ])),
};
const listeners = new Set();
const loads = {}; // só a foto escolhida por último vale

export function set(patch) {
  state = { ...state, ...patch };
  listeners.forEach((notify) => notify());
}

export function setPiece(name, patch) {
  set({ pieces: { ...state.pieces, [name]: { ...state.pieces[name], ...patch } } });
}

const subscribe = (notify) => {
  listeners.add(notify);
  return () => listeners.delete(notify);
};
export const useStudio = () => useSyncExternalStore(subscribe, () => state);

export function setSide(name, side, patch) {
  setPiece(name, { [side]: { ...state.pieces[name][side], ...patch } });
}

// refaz a textura quando o usuário solta um ponto (é pesado demais para cada movimento)
export function recut(name, side) {
  const { shot } = state.pieces[name][side];
  if (!shot) return;
  const piece = PIECES[name], spec = side === 'back' ? piece.back : piece;
  // o recorte segue as curvas: cada linha do contorno vira os pontos amostrados dela
  const drawn = {};
  const outline = spec.outline.map((names) => names.slice(1).flatMap((b, i) =>
    trace(shot, spec, names[i], b).line.map((at, j) => {
      const key = `${names[i]}>${b}:${j}`;
      drawn[key] = at;
      return key;
    })));
  setSide(name, side, { shot: { ...shot, cut: cutOut(shot.image, { ...shot.points, ...drawn }, outline, piece.wholePhoto) } });
}

export function rotate(name, side) {
  const { shot } = state.pieces[name][side];
  if (!shot) return;
  const piece = PIECES[name];
  setSide(name, side, { shot: rotatePhoto(shot, side === 'back' ? piece.back : piece, piece.wholePhoto) });
}

export async function choosePhoto(name, side, file) {
  // recusa antes de mexer no estado: a foto que já está carregada continua valendo
  if (file && file.size > MAX_MB * 1024 * 1024) {
    return setSide(name, side, { error: `${file.name} passa de ${MAX_MB} MB. Escolha uma foto menor.` });
  }
  const key = name + side;
  const id = (loads[key] = (loads[key] ?? 0) + 1);
  if (!file) {
    if (side === 'back') return setSide(name, side, EMPTY);
    // sem a primeira foto não há molde: descarta também a segunda, inclusive se ainda estiver carregando
    loads[name + 'back'] = (loads[name + 'back'] ?? 0) + 1;
    return setPiece(name, { side: 'front', params: PIECES[name].defaults, front: EMPTY, back: EMPTY });
  }
  setSide(name, side, { file, busy: true, error: '' });
  try {
    const piece = PIECES[name];
    const shot = await preparePhoto(file, side === 'back' ? piece.back : piece, piece.wholePhoto);
    if (id === loads[key]) setSide(name, side, { shot, busy: false });
  } catch (error) {
    console.error(error);
    if (id === loads[key]) setSide(name, side, { file: null, busy: false, error: error.message });
  }
}
