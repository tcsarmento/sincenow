import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import './styles.css';
import { initLanguage } from './data/languageService';
import { applyTheme, getTheme } from './ui/theme';

applyTheme(getTheme());
registerSW({ immediate: true });

// RN030: o idioma salvo (ou o do navegador) é aplicado antes da primeira tela, sem piscar.
void initLanguage().finally(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
});
