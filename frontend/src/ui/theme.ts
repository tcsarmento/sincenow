export type ThemeMode = 'system' | 'light' | 'dark';
const KEY = 'sn.theme';
const ORDER: ThemeMode[] = ['system', 'light', 'dark'];

export function getTheme(): ThemeMode {
  try {
    const v = localStorage.getItem(KEY);
    if (v === 'light' || v === 'dark') return v;
  } catch {
    /* armazenamento indisponível: segue o sistema */
  }
  return 'system';
}

/** "system" remove o atributo e deixa valer prefers-color-scheme. */
export function applyTheme(mode: ThemeMode): void {
  const root = document.documentElement;
  if (mode === 'system') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', mode);
}

export function nextTheme(mode: ThemeMode): ThemeMode {
  const next = ORDER[(ORDER.indexOf(mode) + 1) % ORDER.length]!;
  try {
    if (next === 'system') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, next);
  } catch {
    /* só não persiste */
  }
  applyTheme(next);
  return next;
}
