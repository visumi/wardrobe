import '@astryxdesign/theme-neutral/fonts.css';
import '@astryxdesign/core/reset.css';
import '@astryxdesign/core/astryx.css';
import '@astryxdesign/theme-neutral/theme.css';
import '../style.css';
import { lazy, Suspense, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { Theme } from '@astryxdesign/core/theme';
import { InternationalizationProvider } from '@astryxdesign/core/i18n';
import ptBR from '@astryxdesign/core/locales/pt-BR.generated.js';
import { neutralTheme } from '@astryxdesign/theme-neutral/built';
import { Landing } from './Landing.jsx';
import { Loading } from './Loading.jsx';

// o estúdio (e o three.js) só é baixado quando alguém entra nele
const Studio = lazy(() => import('./Studio.jsx'));

const onHash = (change) => {
  addEventListener('hashchange', change);
  return () => removeEventListener('hashchange', change);
};

function App() {
  const hash = useSyncExternalStore(onHash, () => location.hash);
  if (hash !== '#estudio') return <Landing />;
  return (
    <Suspense fallback={<Loading />}>
      <Studio />
    </Suspense>
  );
}

createRoot(document.getElementById('root')).render(
  <Theme theme={neutralTheme}>
    <InternationalizationProvider locale="pt-BR" messages={{ 'pt-BR': ptBR }}>
      <App />
    </InternationalizationProvider>
  </Theme>,
);
