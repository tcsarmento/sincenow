import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { db } from '../data/db';
import { getHolidayPrefs, META_HOLIDAYS_ENABLED, setHolidaysEnabled } from '../data/holidayService';
import { useI18n } from '../i18n';
import { useAppState } from '../sync/store';

/** RN029: chave "Feriados nacionais". Visitante: só local; logado: valor da conta. */
export function HolidaySettings() {
  const { h } = useI18n();
  const { session } = useAppState();
  const cached = useLiveQuery(() => db.meta.get(META_HOLIDAYS_ENABLED))?.value as boolean | undefined;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const authed = session.status === 'authenticated';

  useEffect(() => {
    if (authed) void getHolidayPrefs(); // atualiza o cache com o valor da conta
  }, [authed]);

  async function toggle(enabled: boolean) {
    setError('');
    if (authed && navigator.onLine === false) return setError(h.needsInternet);
    setBusy(true);
    try {
      await setHolidaysEnabled(enabled);
    } catch {
      setError(h.error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="holidays-title">
      <h3 id="holidays-title">{h.title}</h3>
      <label className="check">
        <input type="checkbox" checked={!!cached} disabled={busy} onChange={(e) => void toggle(e.target.checked)} aria-describedby="holidays-help" />
        {h.title}
      </label>
      <p id="holidays-help" className="muted">
        {h.text}
      </p>
      {error && (
        <p className="errors" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
