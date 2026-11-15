import { useState, type FormEvent } from 'react';
import { api } from '../api/endpoints';
import { a, apiErrorMessage } from '../i18n/account-pt-BR';
import { login, register } from '../sync/session';

type Mode = 'login' | 'register' | 'forgot';

interface Props {
  onDone: () => void;
  onCancel: () => void;
}

export function AuthScreen({ onDone, onCancel }: Props) {
  const [mode, setMode] = useState<Mode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setInfo('');
    setBusy(true);
    try {
      if (mode === 'login') {
        await login(email, password);
        onDone();
      } else if (mode === 'register') {
        await register(email, password);
        onDone();
      } else {
        await api.forgotPassword(email);
        setInfo(a.forgotSent);
      }
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const title = mode === 'login' ? a.signIn : mode === 'register' ? a.signUp : a.forgot;

  return (
    <form className="panel" onSubmit={submit} noValidate>
      <h2>{title}</h2>

      <label>
        {a.email}
        <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
      </label>

      {mode !== 'forgot' && (
        <label>
          {a.password}
          <input
            type="password"
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {mode === 'register' && <small>{a.passwordHint}</small>}
        </label>
      )}

      {error && (
        <p className="errors" role="alert">
          {error}
        </p>
      )}
      {info && <p role="status">{info}</p>}

      <div className="actions">
        <button type="button" className="secondary" onClick={onCancel}>
          Voltar
        </button>
        <button type="submit" disabled={busy}>
          {busy ? a.working : mode === 'forgot' ? a.sendLink : title}
        </button>
      </div>

      <div className="links">
        {mode !== 'login' && (
          <button type="button" className="link" onClick={() => setMode('login')}>
            {a.haveAccount}
          </button>
        )}
        {mode !== 'register' && (
          <button type="button" className="link" onClick={() => setMode('register')}>
            {a.noAccount}
          </button>
        )}
        {mode === 'login' && (
          <button type="button" className="link" onClick={() => setMode('forgot')}>
            {a.forgot}
          </button>
        )}
      </div>
    </form>
  );
}
