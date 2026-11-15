import { calculate } from '../domain/calc';
import type { Counter, CounterEvent } from '../domain/types';
import { resultLabel, t } from '../i18n/pt-BR';

interface Props {
  counter: Counter;
  events: CounterEvent[];
  now: Date;
  onOpen: () => void;
}

export function CounterCard({ counter, events, now, onOpen }: Props) {
  const result = calculate(counter, events, now);
  return (
    <button className="card" style={{ borderLeftColor: counter.color ?? 'var(--accent)' }} onClick={onOpen}>
      <span className="card-main">
        <span className="card-name">
          {counter.favorite && <span aria-label="favorito">★ </span>}
          {counter.name}
          {counter.syncStatus === 'CONFLICT' && <span aria-label="conflito de sincronização"> ⚠</span>}
        </span>
        {counter.description && <span className="card-desc">{counter.description}</span>}
      </span>
      <span className="card-value">
        <strong>{result.days}</strong>
        <small>{resultLabel(result)}</small>
      </span>
      <span className="sr-only">{t.edit}</span>
    </button>
  );
}
