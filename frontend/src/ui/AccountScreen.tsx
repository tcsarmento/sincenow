import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { api } from '../api/endpoints';
import { db } from '../data/db';
import { useI18n } from '../i18n';
import { conflictKind, resolveConflict, type Resolution } from '../sync/conflicts';
import { requestSync } from '../sync/engine';
import { acceptSyncConsent, deleteAccount, logout } from '../sync/session';
import { useAppState } from '../sync/store';
import type { QueueOp } from '../sync/types';
import { HolidaySettings } from './HolidaySettings';
import { LanguageSelect } from './LanguageSelect';
import { PushSettings } from './PushSettings';

interface Props {
  onBack: () => void;
  onSignIn: () => void;
}

export function AccountScreen({ onBack, onSignIn }: Props) {
  const { a, t, apiErrorMessage, conflictText, formatDateTime } = useI18n();
  const CHOICES: Record<ReturnType<typeof conflictKind>, { label: string; resolution: Resolution }[]> = {
    VERSION: [
      { label: a.conflictMine, resolution: 'mine' },
      { label: a.conflictServer, resolution: 'server' },
    ],
    EVENT: [
      { label: a.conflictNow, resolution: 'now' },
      { label: a.conflictDiscard, resolution: 'discard' },
    ],
    CREATE: [{ label: a.conflictDeleteLocal, resolution: 'delete-local' }],
    OTHER: [
      { label: a.conflictRecreate, resolution: 'recreate' },
      { label: a.conflictServer, resolution: 'server' },
    ],
  };
  const { session, sync } = useAppState();
  const ops = useLiveQuery(() => db.queue.toArray()) ?? [];
  const counters = useLiveQuery(() => db.counters.toArray()) ?? [];
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const conflicts = ops.filter((o) => o.status === 'CONFLICT');
  const pending = ops.length - conflicts.length;
  const nameOf = (id: string) => counters.find((c) => c.id === id)?.name;

  async function run(action: () => Promise<unknown>, done?: string) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await action();
      if (done) setMessage(done);
    } catch (e) {
      setError(apiErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function download() {
    const data = await api.exportData();
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = a.exportFileName;
    link.click();
    URL.revokeObjectURL(url);
  }

  if (session.status !== 'authenticated' || !session.user) {
    return (
      <section className="panel">
        <button className="link" onClick={onBack}>
          ← {t.back}
        </button>
        <h2>{a.guestTitle}</h2>
        <p className="muted">{a.guestText}</p>
        <button onClick={onSignIn}>
          {a.signIn} / {a.signUp}
        </button>
        <hr />
        <LanguageSelect showHint />
        <hr />
        <HolidaySettings />
      </section>
    );
  }

  const user = session.user;

  return (
    <section className="panel">
      <button className="link" onClick={onBack}>
        ← {t.back}
      </button>
      <h2>{a.account}</h2>
      <p>
        <strong>{user.email}</strong>
        {user.emailVerified && <span className="muted"> · {a.verified}</span>}
      </p>

      {!user.emailVerified && (
        <div className="confirm">
          <strong>{a.verifyTitle}</strong>
          <p>{a.verifyText}</p>
          <button className="secondary" disabled={busy} onClick={() => run(api.resendVerification, a.resent)}>
            {a.resend}
          </button>
        </div>
      )}

      {sync.needsConsent && (
        <div className="confirm">
          <strong>{a.consentTitle}</strong>
          <p>{a.consentText(counters.length)}</p>
          <div className="actions">
            <button disabled={busy} onClick={() => run(acceptSyncConsent)}>
              {a.consentYes}
            </button>
          </div>
          <small className="muted">{a.consentLaterNote}</small>
        </div>
      )}

      {conflicts.length > 0 && (
        <div className="confirm">
          <strong>{a.conflicts}</strong>
          {conflicts.map((op: QueueOp) => (
            <div key={op.seq} className="conflict">
              <p>{conflictText(op, nameOf(op.counterId))}</p>
              <div className="actions">
                {CHOICES[conflictKind(op)].map((c) => (
                  <button key={c.resolution} className="secondary" disabled={busy} onClick={() => run(async () => {
                    await resolveConflict(op, c.resolution);
                    await requestSync();
                  })}>
                    {c.label}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      <p className="muted">
        {sync.lastSyncAt ? a.lastSync(formatDateTime(sync.lastSyncAt)) : a.neverSynced}
        {pending > 0 && ` · ${a.pendingCount(pending)}`}
      </p>
      <div className="actions">
        <button className="secondary" disabled={busy} onClick={() => run(requestSync)}>
          {a.syncNow}
        </button>
        <button className="secondary" disabled={busy} onClick={() => run(download)}>
          {a.downloadData}
        </button>
      </div>

      {message && <p role="status">{message}</p>}
      {error && (
        <p className="errors" role="alert">
          {error}
        </p>
      )}

      <hr />
      <LanguageSelect showHint />
      <hr />
      <HolidaySettings />

      {user.emailVerified && (
        <>
          <hr />
          <PushSettings />
        </>
      )}

      <hr />
      <div className="actions">
        <button className="secondary" disabled={busy} onClick={() => run(async () => { await logout(); onBack(); })}>
          {a.signOut}
        </button>
      </div>
      <small className="muted">{a.signOutNote}</small>

      {confirmDelete ? (
        <div className="confirm">
          <strong>{a.deleteTitle}</strong>
          <ul>
            {a.deleteBullets(ops.length).map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
          <div className="actions">
            <button className="secondary" onClick={() => setConfirmDelete(false)}>
              {t.cancel}
            </button>
            <button
              className="danger"
              disabled={busy}
              onClick={() => run(async () => { await deleteAccount(); onBack(); })}
            >
              {a.deleteConfirm}
            </button>
          </div>
        </div>
      ) : (
        <button className="secondary danger-text" onClick={() => setConfirmDelete(true)}>
          {a.deleteAccount}
        </button>
      )}
    </section>
  );
}
