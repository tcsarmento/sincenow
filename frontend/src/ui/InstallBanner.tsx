import { useEffect, useState } from 'react';
import { useI18n } from '../i18n';

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
}

const KEY = 'sn.installDismissed';

function dismissed(): boolean {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

function isStandalone(): boolean {
  return matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
}

/** Convite para instalar o PWA: botão nativo no Android/desktop (Chrome) e instrução manual no iPhone (Safari). */
export function InstallBanner() {
  const { t } = useI18n();
  const [prompt, setPrompt] = useState<InstallPromptEvent | null>(null);
  const [hidden, setHidden] = useState(() => dismissed() || isStandalone());
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setPrompt(e as InstallPromptEvent);
    };
    const onInstalled = () => setHidden(true);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (hidden || (!prompt && !ios)) return null;

  const dismiss = () => {
    try {
      localStorage.setItem(KEY, '1');
    } catch {
      /* só não persiste */
    }
    setHidden(true);
  };

  return (
    <aside className="banner" aria-label={t.install.title}>
      <p>{prompt ? t.install.text : t.install.iosText}</p>
      <div className="actions">
        <button className="secondary" onClick={dismiss}>
          {prompt ? t.install.later : t.install.gotIt}
        </button>
        {prompt && (
          <button
            onClick={async () => {
              await prompt.prompt();
              setHidden(true);
            }}
          >
            {t.install.action}
          </button>
        )}
      </div>
    </aside>
  );
}
