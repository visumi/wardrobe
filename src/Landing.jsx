import './landing.css';
import { useEffect, useRef, useState } from 'react';
import { VStack } from '@astryxdesign/core/Layout';
import { Link } from '@astryxdesign/core/Link';
import FoldText from './FoldText.tsx';

export function Landing() {
  const canvas = useRef(null), room = useRef(null);
  const [stage, setStage] = useState('waiting'); // waiting -> lit -> entering

  // a sala chega depois da página; sem WebGL, fica a imagem parada
  useEffect(() => {
    let gone = false;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    import('./room.js').then(({ createRoom }) => (gone ? null : createRoom(canvas.current, { still }))).then((created) => {
      if (gone) return created?.dispose();
      room.current = created;
      setStage('lit');
    }).catch((error) => console.warn('Provador 3D indisponível:', error));
    return () => {
      gone = true;
      room.current?.dispose();
      room.current = null;
    };
  }, []);

  async function enter(e) {
    if (e.ctrlKey || e.metaKey || e.shiftKey || !room.current) return; // segue como link comum
    e.preventDefault();
    import('./Studio.jsx'); // adianta o estúdio durante a travessia
    setStage('entering');
    await room.current?.enter();
    location.hash = 'estudio';
  }
  const charge = (on) => () => room.current?.charge(on);

  return (
    <VStack as="main" className="lp" data-stage={stage}>
      <canvas ref={canvas} className="lp-room" aria-hidden="true" />
      <a
        className="lp-mirror"
        href="#estudio"
        aria-label="Abrir o estúdio"
        onClick={enter}
        onPointerEnter={charge(true)}
        onPointerLeave={charge(false)}
        onFocus={charge(true)}
        onBlur={charge(false)}
      />
      <FoldText className="lp-word" text="wardrobe." hoverRefold refoldRadius={80} fontSize="min(6svh, 9vw)" fontWeight={700} />
      <Link className="lp-site" href="https://isumi.com.br/" target="_blank" rel="noopener noreferrer" label="isumi.com.br (abre em nova aba)" type="supporting" color="inherit">isumi.com.br</Link>
    </VStack>
  );
}
