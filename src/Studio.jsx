import { useEffect, useState } from 'react';
import { Download, RotateCw } from 'lucide-react';
import { Layout, LayoutContent, LayoutHeader, LayoutPanel, VStack, HStack } from '@astryxdesign/core/Layout';
import { StackItem } from '@astryxdesign/core/Stack';
import { Text, Heading } from '@astryxdesign/core/Text';
import { Button } from '@astryxdesign/core/Button';
import { Banner } from '@astryxdesign/core/Banner';
import { Slider } from '@astryxdesign/core/Slider';
import { Selector } from '@astryxdesign/core/Selector';
import { FileInput } from '@astryxdesign/core/FileInput';
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { VisuallyHidden } from '@astryxdesign/core/VisuallyHidden';
import { useMediaQuery } from '@astryxdesign/core/hooks';
import { PIECES } from './pieces.js';
import { buildPiece } from './mesh.js';
import { makeAtlas, shiftPoints } from './texture.js';
import { createViewer } from './psx.js';
import { encodeGif } from './gif.js';
import { PhotoEditor } from './PhotoEditor.jsx';
import { useStudio, set, setPiece, setSide, recut, rotate, choosePhoto, MAX_MB } from './store.js';

const options = (list) => list.map(([value, label]) => ({ value, label }));
const SIZES = options([['64', '64 px'], ['128', '128 px'], ['256', '256 px']]);
const COLORS = options([['16', '16'], ['64', '64'], ['256', '256']]);
// a foto recortada em volta dos pontos, que é o que o molde e o atlas enxergam
const framed = (shot) => shot && { ...shot.cut, points: shiftPoints(shot.points, shot.cut) };
const LINES = options([['480', 'Leve'], ['240', 'PS1 (240 linhas)'], ['160', 'Forte']]);

export default function Studio() {
  const state = useStudio();
  const { active, size, colors, jitter, lines } = state;
  const { side, params, front, back } = state.pieces[active];
  const piece = PIECES[active];
  const { file, shot, busy, error } = side === 'back' ? back : front;
  const index = side === 'back' ? 1 : 0;
  const narrow = useMediaQuery('(max-width: 900px)');
  const [canvas, setCanvas] = useState(null);
  const [viewer, setViewer] = useState(null);

  useEffect(() => {
    if (!canvas) return;
    const created = createViewer(canvas);
    setViewer(created);
    return () => {
      created.dispose();
      setViewer(null);
    };
  }, [canvas]);

  // a ordem importa: a câmera (view) depende do tamanho da malha
  useEffect(() => {
    if (!viewer) return;
    if (!front.shot) return viewer.hide();
    viewer.setMesh(buildPiece(piece, framed(front.shot), framed(back.shot), params));
  }, [viewer, piece, front.shot, back.shot, params]);
  useEffect(() => {
    if (viewer && front.shot) viewer.setTexture(makeAtlas(front.shot.cut, back.shot?.cut, +size, +colors, piece.wholePhoto));
  }, [viewer, front.shot?.cut, back.shot?.cut, size, colors]);
  // trocar de lado ou carregar uma foto vira a peça para aquele lado
  useEffect(() => {
    if (viewer) viewer.view(piece.sides[index][1], piece.tilt ?? 0);
  }, [viewer, piece, index, front.shot?.image, back.shot?.image]);
  useEffect(() => {
    if (viewer) Object.assign(viewer.settings, { jitter, lines: +lines });
  }, [viewer, jitter, lines]);

  const restored = (photo) => photo.shot ? { ...photo, shot: { ...photo.shot, points: photo.shot.initial } } : photo;
  const reset = () => {
    setPiece(active, { params: piece.defaults, front: restored(front), back: restored(back) });
    recut(active, 'front');
    recut(active, 'back');
  };

  async function downloadGif() {
    await new Promise((done) => setTimeout(done, 50)); // deixa o carregamento aparecer antes do trabalho pesado
    const frames = viewer.spin(36, piece.start ?? 0, piece.tilt ?? 0);
    const gif = encodeGif(frames, +lines, { delay: 8, scale: 480 / +lines });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(gif);
    link.download = `${piece.label.toLowerCase()}.gif`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  const photoPanel = (
    <VStack gap={3} height={narrow ? undefined : '100%'}>
      {/* no celular os cinco nomes não cabem lado a lado */}
      {narrow ? (
        <Selector
          label="Peça de roupa"
          isLabelHidden
          options={Object.entries(PIECES).map(([value, { label }]) => ({ value, label }))}
          value={active}
          onChange={(name) => set({ active: name })}
        />
      ) : (
        <SegmentedControl label="Peça de roupa" size="sm" className="pieces" value={active} onChange={(name) => set({ active: name })}>
          {Object.entries(PIECES).map(([name, { label }]) => (
            <SegmentedControlItem key={name} value={name} label={label} />
          ))}
        </SegmentedControl>
      )}
      {front.shot && (
        <SegmentedControl label="Lado da foto" layout="fill" value={side} onChange={(value) => setPiece(active, { side: value })}>
          <SegmentedControlItem value="front" label={piece.sides[0][0]} />
          <SegmentedControlItem value="back" label={piece.sides[1][0]} />
        </SegmentedControl>
      )}
      <FileInput
        key={active + side}
        label={`Foto: ${piece.label} (${piece.sides[index][0].toLowerCase()})`}
        isLabelHidden
        // o tipo pede string, mas o componente só renderiza o valor: dá para pôr uma segunda linha
        placeholder={<>Escolher foto<Text display="block" size="xsm" color="primary" justify="center">máx. {MAX_MB} MB</Text></>}
        mode={shot ? 'input' : 'dropzone'}
        accept="image/*"
        value={file}
        isLoading={busy}
        onChange={(chosen) => choosePhoto(active, side, chosen)}
      />
      {!busy && !shot && piece.tips[index] && (
        <Text type="supporting" color="secondary">
          {piece.tips[index]}
        </Text>
      )}
      <VisuallyHidden><Text role="status">{busy ? 'Carregando a foto' : shot ? 'Foto pronta' : ''}</Text></VisuallyHidden>
      {error && <Banner status="error" title="Não deu certo" description={error} />}
      {shot && (
        <>
          <Button label="Girar foto" icon={<RotateCw size={16} aria-hidden="true" />} isDisabled={busy} onClick={() => rotate(active, side)} />
          {/* no computador só daqui para baixo rola; no celular rola a página inteira */}
          <StackItem size={narrow ? 'static' : 'fill'} isScrollable={!narrow}>
            <VStack gap={3} paddingBlockEnd={2}>
              <Text type="supporting" color="secondary">Arraste os pontos até os lugares indicados no desenho.</Text>
              <PhotoEditor
                key={active + side}
                shot={shot}
                spec={side === 'back' ? piece.back : piece}
                onMove={(name, at) => setSide(active, side, { shot: { ...shot, points: { ...shot.points, [name]: at } } })}
                onDone={() => recut(active, side)}
              />
            </VStack>
          </StackItem>
        </>
      )}
    </VStack>
  );

  const model = (
    <VStack className="viewer" height={narrow ? '70vh' : '100%'}>
      <canvas ref={setCanvas} className="view" aria-label="Peça em 3D; arraste para girar" />
      <HStack className="viewer-bar" gap={2} justify="between">
        <HStack gap={2}>
          {piece.sides.map(([label, degrees]) => (
            <Button key={label} label={label} isDisabled={!front.shot} onClick={() => viewer.view(degrees, piece.tilt)} />
          ))}
        </HStack>
        <Button label="Baixar GIF" icon={<Download size={16} aria-hidden="true" />} variant="primary" isDisabled={!front.shot} clickAction={downloadGif} />
      </HStack>
    </VStack>
  );

  const controls = (
    <VStack gap={3}>
      <Heading level={3} accessibilityLevel={2}>Forma</Heading>
      {Object.entries(piece.sliders).map(([key, label]) => (
        <Slider
          key={`${active}-${key}`}
          label={label}
          min={0.6}
          max={1.6}
          step={0.02}
          value={params[key]}
          formatValue={(v) => `${Math.round(v * 100)}%`}
          onChange={(value) => setPiece(active, { params: { ...params, [key]: value } })}
        />
      ))}
      <Heading level={3} accessibilityLevel={2}>PSX</Heading>
      <Selector label="Textura" options={SIZES} value={size} onChange={(value) => set({ size: value })} />
      <Selector label="Cores" options={COLORS} value={colors} onChange={(value) => set({ colors: value })} />
      <Slider label="Tremor" min={0} max={4} step={0.25} value={jitter} onChange={(value) => set({ jitter: value })} />
      <Selector label="Pixelização" options={LINES} value={lines} onChange={(value) => set({ lines: value })} />
      <Button label="Restaurar" onClick={reset} />
    </VStack>
  );

  return (
    <Layout
      height={narrow ? 'auto' : 'fill'}
      header={
        <LayoutHeader hasDivider>
          <HStack vAlign="center">
            <a className="wordmark" href="#" aria-label="wardrobe. Voltar ao início">wardrobe.</a>
          </HStack>
        </LayoutHeader>
      }
      start={narrow ? undefined : <LayoutPanel width={340} hasDivider label="Foto" isScrollable={false}>{photoPanel}</LayoutPanel>}
      end={narrow ? undefined : <LayoutPanel width={280} hasDivider label="Controles">{controls}</LayoutPanel>}
      content={
        <LayoutContent role="main" isScrollable={!narrow}>
          {narrow ? <VStack gap={6}>{photoPanel}{model}{controls}</VStack> : model}
        </LayoutContent>
      }
    />
  );
}
