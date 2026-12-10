import { useState } from 'react';
import { useI18n } from '../i18n';
import { ThemeIcon } from './Icons';
import { getTheme, nextTheme } from './theme';

export function ThemeToggle() {
  const { t } = useI18n();
  const [mode, setMode] = useState(getTheme);
  return (
    <button className="icon-btn" onClick={() => setMode(nextTheme(mode))} aria-label={`${t.theme}: ${t.themeModes[mode]}`} title={`${t.theme}: ${t.themeModes[mode]}`}>
      <ThemeIcon mode={mode} />
    </button>
  );
}
