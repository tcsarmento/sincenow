import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../data/db';
import { useI18n } from '../i18n';
import { useAppState } from '../sync/store';

/** Resumo do estado da conta e da sincronização; abre a tela de conta. */
export function SyncChip({ onOpen }: { onOpen: () => void }) {
  const { syncText, a } = useI18n();
  const { session, sync } = useAppState();
  const ops = useLiveQuery(() => db.queue.toArray()) ?? [];
  const conflicts = ops.filter((o) => o.status === 'CONFLICT').length;
  const pending = ops.length - conflicts;

  if (session.status === 'loading') return null;
  if (session.status === 'guest') {
    return (
      <button className="chip" onClick={onOpen}>
        {syncText.guest}
      </button>
    );
  }

  let text: string;
  let tone: 'ok' | 'warn' | 'bad' = 'ok';
  if (conflicts > 0) [text, tone] = [syncText.conflict(conflicts), 'bad'];
  else if (sync.needsConsent) [text, tone] = [syncText.consent, 'warn'];
  else if (sync.phase === 'needs-verification') [text, tone] = [syncText.verify, 'warn'];
  else if (sync.phase === 'offline') [text, tone] = [pending ? `${syncText.offline} · ${syncText.pending(pending)}` : syncText.offline, 'warn'];
  else if (sync.phase === 'error') [text, tone] = [syncText.error, 'bad'];
  else if (sync.phase === 'syncing') text = syncText.syncing;
  else if (pending > 0) [text, tone] = [syncText.pending(pending), 'warn'];
  else text = `✓ ${syncText.idle}`;

  return (
    <button className={`chip chip-${tone}`} onClick={onOpen} aria-label={a.accountState(text)}>
      {text}
    </button>
  );
}
