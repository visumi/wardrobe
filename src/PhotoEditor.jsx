// Foto com os pontos arrastáveis e o desenho-guia (não há componente do Astryx para isso).
import { useEffect, useRef } from 'react';
import { VStack } from '@astryxdesign/core/Layout';
import { Text } from '@astryxdesign/core/Text';
import { Button } from '@astryxdesign/core/Button';
import { Trash2 } from 'lucide-react';
import {
  baseName, cubics, handleOf, handleSides, insertPoint, isExtra, moveHandle, nearest, pointLabel, removePoint, segmentsOf,
} from './points.js';

const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const SIDE_LABEL = { in: 'de antes', out: 'de depois' };

// grava a mudança e refaz a textura
const commit = ({ onChange, onDone }, patch) => {
  onChange(patch);
  onDone();
};
const removeExtra = (props, name) => {
  props.onPick(null);
  commit(props, removePoint(props.shot, name));
};
const create = (props, where) => {
  const { name, ...patch } = insertPoint(props.shot, props.spec, where);
  props.onPick(name);
  commit(props, patch);
};

// A área da foto: roda ou pinça aproximam, arrastar o fundo move. Sem estado do React: só duas variáveis CSS.
export function PhotoPane({ children }) {
  const pane = useRef(null);
  const view = useRef({ zoom: 1, x: 0, y: 0 });
  const pointers = useRef(new Map());

  // `at` fica parado enquanto o zoom muda; `move` é o quanto o ponteiro andou
  const change = (factor, at, move = [0, 0]) => {
    const { zoom, x, y } = view.current;
    const stage = pane.current.querySelector('.stage');
    if (!stage) return;
    const next = Math.min(5, Math.max(0.5, zoom * factor));
    const box = pane.current.getBoundingClientRect();
    const scale = next / zoom;
    // a foto não sai do lugar além do que o zoom escondeu; sem zoom, fica no centro
    const [nx, ny] = [x, y].map((v, i) => {
      const p = at[i] - (i ? box.top + box.height / 2 : box.left + box.width / 2);
      const limit = (Math.max(0, next - 1) * (i ? stage.offsetHeight : stage.offsetWidth)) / zoom / 2;
      return Math.min(limit, Math.max(-limit, p - (p - v) * scale + move[i]));
    });
    view.current = { zoom: next, x: nx, y: ny };
    for (const [name, value] of [['--zoom', next], ['--x', nx + 'px'], ['--y', ny + 'px']]) pane.current.style.setProperty(name, value);
    pane.current.toggleAttribute('data-zoomed', next > 1);
  };

  // o onWheel do React é passivo e não deixa impedir a rolagem da página
  useEffect(() => {
    const el = pane.current;
    const wheel = (e) => {
      e.preventDefault();
      change(Math.exp(-e.deltaY * 0.0015), [e.clientX, e.clientY]);
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, []);

  const middle = ([a, b = a]) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const spread = ([a, b]) => (b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : 0);
  const release = (e) => pointers.current.delete(e.pointerId);

  return (
    <div
      ref={pane}
      className="pane photo-pane"
      onPointerDown={(e) => {
        if (e.target.closest('button, .hit')) return; // ponto, alça e linha têm os próprios gestos
        e.currentTarget.setPointerCapture(e.pointerId);
        pointers.current.set(e.pointerId, [e.clientX, e.clientY]);
      }}
      onPointerMove={(e) => {
        if (!pointers.current.has(e.pointerId)) return;
        const before = [...pointers.current.values()];
        pointers.current.set(e.pointerId, [e.clientX, e.clientY]);
        const after = [...pointers.current.values()];
        const [from, to] = [middle(before), middle(after)];
        change(spread(before) ? spread(after) / spread(before) : 1, from, [to[0] - from[0], to[1] - from[1]]);
      }}
      onPointerUp={release}
      onPointerCancel={release}
    >
      {children}
    </div>
  );
}

// A foto com o traçado, na área principal.
export function PhotoStage(props) {
  const { shot, spec, active, selected, onActive, onPick, onChange, onDone } = props;
  const { points: defined, hints } = spec;
  const canvas = useRef(null);
  const { image, points } = shot;
  const { width, height } = image;

  useEffect(() => {
    canvas.current.width = image.width;
    canvas.current.height = image.height;
    canvas.current.getContext('2d').putImageData(image, 0, 0);
  }, [image]);

  const clamp = ([x, y]) => [x, y].map((v, i) => Math.round(Math.min((i ? height : width) - 1, Math.max(0, v))));
  const fromPointer = (e) => {
    const r = canvas.current.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * width, ((e.clientY - r.top) / r.height) * height];
  };
  const place = ([x, y]) => ({ left: `${(x / width) * 100}%`, top: `${(y / height) * 100}%` });
  // arraste e setas, para pontos e alças
  const drag = (at, move) => ({
    onPointerDown: (e) => e.currentTarget.setPointerCapture(e.pointerId),
    onPointerMove: (e) => e.currentTarget.hasPointerCapture(e.pointerId) && move(clamp(fromPointer(e))),
    onLostPointerCapture: onDone,
    onKeyUp: (e) => ARROWS[e.key] && onDone(),
    onKeyDown: (e) => {
      const step = ARROWS[e.key];
      if (!step) return;
      e.preventDefault();
      const n = e.shiftKey ? 10 : 2;
      move(clamp([at[0] + step[0] * n, at[1] + step[1] * n]));
    },
  });

  const handle = selected && handleOf(shot, spec, selected);
  const handles = handle
    ? handleSides(shot, spec, selected).map((side) => {
      const [x, y] = points[selected], [dx, dy] = handle[side];
      return { side, at: [x + dx, y + dy] };
    })
    : [];

  return (
    <>
      <div className="stage" style={{ '--ratio': width / height }}>
        <canvas ref={canvas} aria-label="Foto da peça" />
        <svg className="outline" viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
          {segmentsOf(spec).map((segment) => {
            const d = cubics(shot, spec, segment).map(({ curve: [a, b, c, e] }) => `M${a}C${b} ${c} ${e}`).join('');
            return (
              <g key={segment.join()}>
                <path d={d} />
                <path
                  className="hit"
                  d={d}
                  onClick={(e) => {
                    const found = nearest(shot, spec, fromPointer(e));
                    if (found.segment) create(props, found);
                  }}
                />
              </g>
            );
          })}
          {handles.map(({ side, at }) => <path key={side} className="arm" d={`M${points[selected]}L${at}`} />)}
        </svg>
        {Object.entries(points).map(([name, at]) => {
          const label = pointLabel(defined, name);
          const hint = isExtra(name) ? 'Ajusta o traçado; Delete remove.' : hints[baseName(defined, name)];
          const events = drag(at, (to) => onChange({ points: { ...points, [name]: to } }));
          const pick = () => {
            onActive(name);
            onPick(name);
          };
          // duplo clique ou Delete removem um ponto criado
          const remove = () => isExtra(name) && removeExtra(props, name);
          return (
            <button
              key={name}
              type="button"
              className="point"
              data-active={name === active || name === selected || undefined}
              title={label}
              aria-label={`${label}. ${hint} Setas movem.`}
              style={place(at)}
              {...events}
              onDoubleClick={remove}
              onKeyDown={(e) => (e.key === 'Delete' || e.key === 'Backspace' ? remove() : events.onKeyDown(e))}
              onFocus={pick}
              onPointerEnter={(e) => e.buttons || onActive(name)}
              onPointerDown={(e) => {
                pick();
                events.onPointerDown(e);
              }}
            />
          );
        })}
        {handles.map(({ side, at }) => (
          <button
            key={side}
            type="button"
            className="handle"
            aria-label={`Alça ${SIDE_LABEL[side]} de ${pointLabel(defined, selected)}. Setas movem.`}
            style={place(at)}
            {...drag(at, (to) => onChange(moveHandle({ ...shot, handles: { ...shot.handles, [selected]: handle } }, selected, side, to)))}
          />
        ))}
      </div>
      {/* fora do .stage: fica no rodapé da área, sem acompanhar o zoom */}
      {selected && isExtra(selected) && (
        <Button className="remove-point" label="Remover ponto" variant="destructive" size="sm" icon={<Trash2 size={16} aria-hidden="true" />} onClick={() => removeExtra(props, selected)} />
      )}
    </>
  );
}

// No painel lateral: o desenho-guia com o ponto em destaque.
export function PointPanel(props) {
  const { shot, spec, active, selected } = props;
  const { points: defined, outline, guide, ratio } = spec;
  const { points } = shot;
  // o desenho tem proporção fixa e usa as posições de partida, não as da foto nem as que o usuário arrastou
  const drawing = Object.fromEntries(Object.keys(shot.initial).map((name) => {
    const [x, y] = (guide ?? defined)[baseName(defined, name)];
    return [name, [(name.endsWith('R') && !defined[name] ? 1 - x : x) * 100, y * 100 * ratio]];
  }));
  const focus = points[active] ? active : selected;

  return (
    <VStack gap={2}>
      <svg className="guide" viewBox={`-6 -6 112 ${100 * ratio + 12}`} aria-hidden="true">
        {outline.map((names, i) => <polyline key={i} points={names.map((name) => drawing[name].join()).join(' ')} />)}
        {Object.entries(drawing).map(([name, [x, y]]) => (
          <circle key={name} cx={x} cy={y} r={name === focus ? 4.5 : 1.8} data-active={name === focus || undefined} />
        ))}
      </svg>
      {/* o espaço vazio guarda a linha, para o painel não pular quando um ponto é tocado */}
      <Text type="supporting" justify="center">{focus ? pointLabel(defined, focus) : '\u00a0'}</Text>
    </VStack>
  );
}
