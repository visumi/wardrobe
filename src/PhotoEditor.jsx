// Foto com os pontos arrastáveis e o desenho-guia (não há componente do Astryx para isso).
import { useEffect, useRef, useState } from 'react';
import { VStack } from '@astryxdesign/core/Layout';
import { Text } from '@astryxdesign/core/Text';
import { baseName, pointLabel } from './points.js';

const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

function Lines({ outline, at }) {
  return outline.map((names, i) => <polyline key={i} points={names.map((name) => at[name].join()).join(' ')} />);
}

export function PhotoEditor({ shot, spec: { points: spec, outline, hints, guide, ratio }, onMove, onDone }) {
  const canvas = useRef(null);
  const [active, setActive] = useState(null);
  const { image, points } = shot;
  const { width, height } = image;
  // o desenho tem proporção fixa e usa as posições de partida, não as da foto nem as que o usuário arrastou
  const drawing = Object.fromEntries(Object.keys(points).map((name) => {
    const [x, y] = (guide ?? spec)[baseName(spec, name)];
    return [name, [(name.endsWith('R') && !spec[name] ? 1 - x : x) * 100, y * 100 * ratio]];
  }));

  useEffect(() => {
    canvas.current.width = image.width;
    canvas.current.height = image.height;
    canvas.current.getContext('2d').putImageData(image, 0, 0);
  }, [image]);

  const move = (name, x, y) => {
    const clamp = (v, max) => Math.round(Math.min(max - 1, Math.max(0, v)));
    onMove(name, [clamp(x, image.width), clamp(y, image.height)]);
  };

  return (
    <VStack gap={2}>
      <svg className="guide" viewBox={`-6 -6 112 ${100 * ratio + 12}`} aria-hidden="true">
        <Lines outline={outline} at={drawing} />
        {Object.entries(drawing).map(([name, [x, y]]) => (
          <circle key={name} cx={x} cy={y} r={name === active ? 4.5 : 1.8} data-active={name === active || undefined} />
        ))}
      </svg>
      {/* o espaço vazio guarda a linha, para a foto não pular quando um ponto é tocado */}
      <Text type="supporting" justify="center">{active ? pointLabel(spec, active) : '\u00a0'}</Text>
      <div className="stage">
        <canvas ref={canvas} aria-label="Foto da peça" />
        <svg className="outline" viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
          <Lines outline={outline} at={points} />
        </svg>
        {Object.entries(points).map(([name, [x, y]]) => {
          const label = pointLabel(spec, name);
          return (
            <button
              key={name}
              type="button"
              className="point"
              data-active={name === active || undefined}
              title={label}
              aria-label={`${label}. ${hints[baseName(spec, name)]} Setas movem.`}
              style={{ left: `${(x / image.width) * 100}%`, top: `${(y / image.height) * 100}%` }}
              onFocus={() => setActive(name)}
              onPointerEnter={(e) => e.buttons || setActive(name)}
              onPointerDown={(e) => {
                setActive(name);
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerMove={(e) => {
                if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
                const r = canvas.current.getBoundingClientRect();
                move(name, ((e.clientX - r.left) / r.width) * image.width, ((e.clientY - r.top) / r.height) * image.height);
              }}
              onLostPointerCapture={onDone}
              onKeyUp={(e) => ARROWS[e.key] && onDone()}
              onKeyDown={(e) => {
                const step = ARROWS[e.key];
                if (!step) return;
                e.preventDefault();
                const n = e.shiftKey ? 10 : 2;
                move(name, x + step[0] * n, y + step[1] * n);
              }}
            />
          );
        })}
      </div>
    </VStack>
  );
}
