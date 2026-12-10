import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api } from '../api/endpoints';
import { useI18n } from '../i18n';
import { refreshUser } from '../sync/session';

/** Página aberta pelo link do e-mail de verificação (/verify-email?token=...). */
export function VerifyEmailPage({ token, onDone }: { token: string; onDone: () => void }) {
  const { a, apiErrorMessage } = useI18n();
  const [state, setState] = useState<'working' | 'ok' | 'error'>('working');
  const [error, setError] = useState('');

  // O link só vale uma vez: em desenvolvimento o React executa o efeito duas vezes (StrictMode), então a chamada é protegida.
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    api
      .verifyEmail(token)
      .then(async () => {
        await refreshUser();
        setState('ok');
      })
      .catch((e) => {
        setError(apiErrorMessage(e));
        setState('error');
      });
  }, [token]);

  return (
    <section className="panel">
      <h2>{a.verifyTitle}</h2>
      {state === 'working' && <p role="status">{a.verifyingEmail}</p>}
      {state === 'ok' && <p role="status">{a.emailConfirmed}</p>}
      {state === 'error' && (
        <p className="errors" role="alert">
          {error}
        </p>
      )}
      <button onClick={onDone} disabled={state === 'working'}>
        {a.continueApp}
      </button>
    </section>
  );
}

/** Página aberta pelo link de recuperação de senha (/reset-password?token=...). */
export function ResetPasswordPage({ token, onDone }: { token: string; onDone: () => void }) {
  const { a, apiErrorMessage } = useI18n();
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await api.resetPassword(token, password);
      setDone(true);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="panel" onSubmit={submit} noValidate>
      <h2>{a.resetTitle}</h2>
      {done ? (
        <>
          <p role="status">{a.resetDone}</p>
          <button type="button" onClick={onDone}>
            {a.signIn}
          </button>
        </>
      ) : (
        <>
          <label>
            {a.newPassword}
            <input type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus />
            <small>{a.passwordHint}</small>
          </label>
          {error && (
            <p className="errors" role="alert">
              {error}
            </p>
          )}
          <div className="actions">
            <button type="submit" disabled={busy}>
              {busy ? a.working : a.resetTitle}
            </button>
          </div>
        </>
      )}
    </form>
  );
}
