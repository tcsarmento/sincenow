import { requestSync } from './engine';
import { onLocalChange } from './signal';

const DEBOUNCE_MS = 1500;
const INTERVAL_MS = 2 * 60_000;

/** Dispara a sincronização quando faz sentido: mudança local, volta da rede, app visível e de tempos em tempos. */
export function startAutoSync(): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const soon = () => {
    clearTimeout(timer);
    timer = setTimeout(() => void requestSync(), DEBOUNCE_MS);
  };
  const now = () => void requestSync();
  const onVisible = () => {
    if (document.visibilityState === 'visible') now();
  };

  const offChange = onLocalChange(soon);
  window.addEventListener('online', now);
  document.addEventListener('visibilitychange', onVisible);
  const interval = setInterval(now, INTERVAL_MS);

  return () => {
    offChange();
    clearTimeout(timer);
    clearInterval(interval);
    window.removeEventListener('online', now);
    document.removeEventListener('visibilitychange', onVisible);
  };
}
