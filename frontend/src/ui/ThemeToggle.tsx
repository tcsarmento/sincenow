import { useState } from 'react';
import { t } from '../i18n/pt-BR';
import { ThemeIcon } from './Icons';
import { getTheme, nextTheme } from './theme';

export function ThemeToggle() {
  const [mode, setMode] = useState(getTheme);
  return (
    <button className="icon-btn" onClick={() => setMode(nextTheme(mode))} aria-label={`${t.theme}: ${t.themeModes[mode]}`} title={`${t.theme}: ${t.themeModes[mode]}`}>
      <ThemeIcon mode={mode} />
    </button>
  );
}
