import { useLiveQuery } from 'dexie-react-hooks';
import { useState, type CSSProperties } from 'react';
import { db } from '../data/db';
import { deleteCounterAndDismiss } from '../data/holidayService';
import { resetCounter } from '../data/repo';
import { calculate } from '../domain/calc';
import type { Counter } from '../domain/types';
import { useI18n } from '../i18n';

interface Props {
  counter: Counter;
  now: Date;
  onBack: () => void;
  onEdit: () => void;
}

type HistoryItem = { id: string; at: string; text: string; note?: string };

export function CounterDetail({ counter, now, onBack, onEdit }: Props) {
  const { t, typeLabels, resultLabel, formatDate, formatInstant, formatNumber } = useI18n();
  const events = useLiveQuery(() => db.events.where('counterId').equals(counter.id).toArray(), [counter.id]) ?? [];
  const audit = useLiveQuery(() => db.audit.where('counterId').equals(counter.id).toArray(), [counter.id]) ?? [];
  const [confirming, setConfirming] = useState<'reset' | 'delete' | null>(null);

  const result = calculate(counter, events, now);

  const history: HistoryItem[] = [
    ...events.map((e) => ({
      id: e.id,
      at: e.eventDate,
      text: t.resetEvent,
      note: e.origin === 'OFFLINE' ? t.localEvent : undefined,
    })),
    ...audit.map((a) => ({
      id: a.id,
      at: a.createdAt,
      text: t.startDateChanged(formatDate(String(a.oldValue.startDate)), formatDate(String(a.newValue.startDate))),
    })),
  ].sort((a, b) => (a.at < b.at ? 1 : -1));

  return (
    <section className="panel">
      <button className="link" onClick={onBack}>
        ← {t.back}
      </button>

      <h2>
        {counter.favorite && '★ '}
        {counter.name}
      </h2>
      {counter.description && <p className="muted">{counter.description}</p>}

      <div className="hero" style={counter.color ? ({ '--c': counter.color } as CSSProperties) : undefined}>
        <strong>{formatNumber(result.days)}</strong>
        <span>{resultLabel(result)}</span>
      </div>

      <p className="muted meta">
        {typeLabels[counter.type]} · {t.startingOn} {formatDate(counter.startDate)}
        {counter.targetDate && ` · ${t.targetOn} ${formatDate(counter.targetDate)}`} · {t.timezoneShort}{' '}
        {counter.timezoneId}
      </p>

      {counter.type === 'RESETTABLE' &&
        (confirming === 'reset' ? (
          <div className="confirm">
            <p>{t.resetNote}</p>
            <div className="actions">
              <button className="secondary" onClick={() => setConfirming(null)}>
                {t.cancel}
              </button>
              <button
                onClick={async () => {
                  await resetCounter(counter.id);
                  setConfirming(null);
                }}
              >
                {t.confirmReset}
              </button>
            </div>
          </div>
        ) : (
          <button onClick={() => setConfirming('reset')}>{t.reset}</button>
        ))}

      <div className="actions">
        <button className="secondary" onClick={onEdit}>
          {t.edit}
        </button>
        {confirming === 'delete' ? (
          <button
            className="danger"
            onClick={async () => {
              await deleteCounterAndDismiss(counter.id);
              onBack();
            }}
          >
            {t.confirmDelete}
          </button>
        ) : (
          <button className="secondary danger-text" onClick={() => setConfirming('delete')}>
            {t.delete}
          </button>
        )}
      </div>
      {confirming === 'delete' && (
        <p className="muted">{counter.source === 'HOLIDAY' ? t.deleteHolidayNote : t.deleteNote}</p>
      )}

      <h3>{t.history}</h3>
      {history.length === 0 ? (
        <p className="muted">{t.noHistory}</p>
      ) : (
        <ul className="history">
          {history.map((h) => (
            <li key={h.id}>
              <span>{h.text}</span>
              <small>
                {formatInstant(h.at, counter.timezoneId)}
                {h.note && ` · ${h.note}`}
              </small>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
