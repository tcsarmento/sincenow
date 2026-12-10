import { useId, useState } from 'react';
import { chooseLanguage } from '../data/languageService';
import { LANGUAGES, LANGUAGE_NAMES, isLanguage, useI18n } from '../i18n';

/** RN030: seletor de idioma, cada idioma no próprio nome. Troca na hora; com conta, também grava na conta. */
export function LanguageSelect({ showHint = false }: { showHint?: boolean }) {
  const { lang, language } = useI18n();
  const [notice, setNotice] = useState('');
  const hintId = useId();

  async function change(value: string) {
    if (!isLanguage(value)) return;
    setNotice('');
    const synced = await chooseLanguage(value);
    if (!synced) setNotice(language.saveFailed);
  }

  return (
    <div className="language-select">
      <label>
        {language.label}
        <select value={lang} onChange={(e) => void change(e.target.value)} aria-describedby={showHint ? hintId : undefined}>
          {LANGUAGES.map((l) => (
            <option key={l} value={l} lang={l}>
              {LANGUAGE_NAMES[l]}
            </option>
          ))}
        </select>
      </label>
      {showHint && (
        <small id={hintId} className="muted">
          {language.hint}
        </small>
      )}
      {notice && <p role="status">{notice}</p>}
    </div>
  );
}
