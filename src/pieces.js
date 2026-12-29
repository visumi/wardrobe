// Cada peça: pontos, contorno, controles e molde.
import { buildGarment, buildTee } from './garment.js';
import { buildPants } from './pants.js';
import { buildCap } from './cap.js';
import { buildShoe, SHOE_SHAPE } from './shoe.js';

const TOP_SLIDERS = {
  width: 'Largura', length: 'Comprimento', volume: 'Volume', sleeveLength: 'Comprimento da manga',
  sleeveWidth: 'Largura da manga', collar: 'Gola', hem: 'Barra',
};

// Instrução de cada ponto, mostrada quando ele está em foco.
const TOP_HINTS = {
  neck: 'Onde a gola encontra o ombro.', shoulder: 'Na costura do ombro, onde a manga começa.',
  armpit: 'Onde a manga encontra o corpo, na parte de baixo.', elbowOut: 'Na borda de fora da manga, no meio do braço.',
  elbowIn: 'Na borda de dentro da manga, no meio do braço.', wristOut: 'No canto de fora da boca da manga.',
  wristIn: 'No canto de dentro da boca da manga.', hem: 'No canto de baixo do corpo da peça.',
};
// contorno: desce pelos pontos da esquerda e volta pelos da direita
const both = (names) => [...names.map((n) => n + 'L'), ...[...names].reverse().map((n) => n + 'R')];

export const PIECES = {
  shirt: {
    label: 'Blusa', ratio: 1.1,
    points: {
      neck: [0.34, 0.03, 'Gola', 'pair'], shoulder: [0.13, 0.18, 'Ombro', 'edge'], armpit: [0.25, 0.45, 'Axila', 'pair'],
      elbowOut: [0.03, 0.6, 'Cotovelo (fora)', 'edge'], elbowIn: [0.22, 0.62, 'Cotovelo (dentro)', 'pair'],
      wristOut: [0.05, 0.93, 'Punho (fora)', 'edge'], wristIn: [0.19, 0.95, 'Punho (dentro)', 'pair'],
      hem: [0.24, 0.97, 'Barra', 'pair'],
    },
    // nas posições iniciais as mangas ficam coladas no corpo; o desenho abre um pouco os braços
    guide: {
      neck: [0.38, 0.03], shoulder: [0.24, 0.13], armpit: [0.29, 0.42], elbowOut: [0.08, 0.5],
      elbowIn: [0.22, 0.58], wristOut: [0.01, 0.87], wristIn: [0.15, 0.93], hem: [0.29, 0.97],
    },
    outline: [[...both(['neck', 'shoulder', 'elbowOut', 'wristOut', 'wristIn', 'elbowIn', 'armpit', 'hem']), 'neckL']],
    hints: TOP_HINTS, sliders: TOP_SLIDERS, build: buildGarment,
  },
  tee: {
    label: 'Camiseta', ratio: 0.9,
    points: {
      neck: [0.38, 0.03, 'Gola', 'pair'], shoulder: [0.17, 0.14, 'Ombro', 'edge'], armpit: [0.23, 0.44, 'Axila', 'pair'],
      wristOut: [0.01, 0.55, 'Barra da manga (fora)', 'edge'], wristIn: [0.21, 0.6, 'Barra da manga (dentro)', 'pair'],
      hem: [0.22, 0.95, 'Barra', 'pair'],
    },
    outline: [[...both(['neck', 'shoulder', 'wristOut', 'wristIn', 'armpit', 'hem']), 'neckL']],
    hints: { ...TOP_HINTS, wristOut: 'No canto de fora da boca da manga curta.', wristIn: 'No canto de dentro da boca da manga curta.' },
    sliders: TOP_SLIDERS, build: buildTee,
  },
  pants: {
    label: 'Calça', ratio: 1.7,
    points: {
      waist: [0.17, 0.02, 'Cintura', 'edge'], hip: [0.1, 0.34, 'Quadril', 'edge'], crotch: [0.5, 0.4, 'Gancho'],
      kneeOut: [0.04, 0.66, 'Joelho (fora)', 'edge'], kneeIn: [0.45, 0.66, 'Joelho (dentro)', 'inner'],
      hemOut: [0.05, 0.95, 'Barra (fora)', 'edge'], hemIn: [0.41, 0.95, 'Barra (dentro)', 'inner'],
    },
    outline: [['waistL', 'hipL', 'kneeOutL', 'hemOutL', 'hemInL', 'kneeInL', 'crotch', 'kneeInR', 'hemInR', 'hemOutR', 'kneeOutR', 'hipR', 'waistR', 'waistL']],
    hints: {
      waist: 'No canto de cima do cós.', hip: 'Na lateral, na parte mais larga do quadril.', crotch: 'No meio, onde as duas pernas se separam.',
      kneeOut: 'Na borda de fora da perna, na altura do joelho.', kneeIn: 'Na borda de dentro da perna, na altura do joelho.',
      hemOut: 'No canto de fora da boca da perna.', hemIn: 'No canto de dentro da boca da perna.',
    },
    sliders: { width: 'Largura', length: 'Comprimento', legWidth: 'Largura das pernas', hem: 'Barra', volume: 'Volume' },
    build: buildPants,
  },
  shoe: {
    label: 'Tênis', ratio: 0.55,
    wholePhoto: true, start: 55, tilt: 0.35,
    sides: [['Fora', 90], ['Dentro', -90]],
    tips: ['', 'Mesmo pé, bico para a direita.'],
    ...SHOE_SHAPE,
    hints: {
      toe: 'A ponta da frente da sola.', ball: 'Embaixo da sola, onde fica a base dos dedos.',
      heel: 'O canto de trás da sola.', toeTop: 'Em cima do bico, onde começa a curva.',
      laces: 'Onde o cadarço começa, ou no meio do peito do pé.',
      eyelet: 'Na lateral, onde começa a abertura do pé.',
      tongue: 'A ponta mais alta da língua ou do peito do pé.',
      collar: 'O ponto mais baixo da borda por onde o pé entra.',
      heelTop: 'O alto da parte de trás; no mule, a borda da palmilha.',
    },
    // de lado, bico para a esquerda
    points: {
      toe: [0, 0.72, 'Ponta da sola'], ball: [0.33, 1, 'Sola na parte larga do pé'], heel: [1, 0.92, 'Calcanhar, junto ao chão'],
      toeTop: [0.06, 0.55, 'Alto do bico'], laces: [0.28, 0.42, 'Peito do pé'], tongue: [0.63, 0.02, 'Alto da língua'],
      eyelet: [0.64, 0.29, 'Início da abertura'], collar: [0.81, 0.38, 'Borda baixa da abertura'], heelTop: [0.95, 0.17, 'Alto do calcanhar'],
    },
    sliders: { length: 'Comprimento', width: 'Largura', height: 'Altura', shaft: 'Altura do cano', sole: 'Altura da sola' }, build: buildShoe,
  },
  cap: {
    label: 'Boné', ratio: 0.85, start: 25, tilt: 0.2,
    points: {
      top: [0.49, 0.02, 'Botão do topo'], dome: [0.08, 0.26, 'Lateral da copa', 'edge'], crown: [0.01, 0.59, 'Base da copa', 'edge'],
      brimBase: [0.5, 0.66, 'Encontro da copa com a aba'], brim: [0.04, 0.93, 'Canto da aba', 'pair'], brimTip: [0.5, 0.92, 'Ponta da aba'],
    },
    outline: [['crownL', 'domeL', 'top', 'domeR', 'crownR', 'brimBase', 'crownL'], ['crownL', 'brimL', 'brimTip', 'brimR', 'crownR']],
    hints: {
      top: 'No botão, bem no alto do boné.', dome: 'Na borda lateral da copa, onde ela começa a curvar.',
      crown: 'Na borda lateral, embaixo, onde a copa acaba.', brimBase: 'No meio, onde a copa encontra a aba.',
      brim: 'No canto da aba, onde ela faz a curva.', brimTip: 'No meio da borda da aba, o ponto mais à frente.',
    },
    // de trás a aba não aparece
    back: {
      points: {
        top: [0.5, 0.02, 'Botão do topo'], dome: [0.08, 0.38, 'Lateral da copa', 'edge'], crown: [0.02, 0.92, 'Base da copa', 'edge'],
        brimBase: [0.5, 0.95, 'Meio da borda de baixo'],
      },
      outline: [['crownL', 'domeL', 'top', 'domeR', 'crownR', 'brimBase', 'crownL']],
    },
    sliders: { width: 'Largura', height: 'Altura da copa', brim: 'Tamanho da aba', curve: 'Curvatura da aba' }, build: buildCap,
  },
};
// lado de dentro do tênis: a mesma foto espelhada, bico para a direita
PIECES.shoe.back = {
  points: Object.fromEntries(Object.entries(PIECES.shoe.points).map(([name, [x, ...rest]]) => [name, [1 - x, ...rest]])),
};
for (const piece of Object.values(PIECES)) {
  piece.sides ??= [['Frente', 0], ['Costas', 180]];
  piece.tips ??= ['', ''];
  // o que a segunda foto não redefine vale igual ao da primeira
  piece.back = { points: piece.points, outline: piece.outline, hints: piece.hints, guide: piece.guide, ratio: piece.ratio, straight: piece.straight, ...piece.back };
  piece.defaults = Object.fromEntries(Object.keys(piece.sliders).map((key) => [key, 1]));
}
