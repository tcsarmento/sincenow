import type { CSSProperties } from 'react';
import { calculate } from '../domain/calc';
import type { Counter, CounterEvent } from '../domain/types';
import { useI18n } from '../i18n';
import { Chevron } from './Icons';

interface Props {
  counter: Counter;
  events: CounterEvent[];
  now: Date;
  onOpen: () => void;
}

export function CounterCard({ counter, events, now, onOpen }: Props) {
  const { t, typeLabels, resultLabel, formatNumber } = useI18n();
  const result = calculate(counter, events, now);
  const style = counter.color ? ({ '--c': counter.color } as CSSProperties) : undefined;
  return (
    <button className="card" style={style} onClick={onOpen}>
      <span className="card-value">
        <strong>{formatNumber(result.days)}</strong>
        <small>{counter.source === 'HOLIDAY' && result.kind === 'AFTER_TARGET' && result.days === 0 ? t.holidayToday : resultLabel(result)}</small>
      </span>
      <span className="card-main">
        <span className="card-name">
          {counter.favorite && <span aria-label={t.favoriteMark}>★ </span>}
          {counter.name}
          {counter.syncStatus === 'CONFLICT' && <span aria-label={t.conflictMark}> ⚠</span>}
        </span>
        {counter.description && <span className="card-desc">{counter.description}</span>}
        <span className="card-type">
          {counter.source === 'HOLIDAY' ? <span className="badge">{t.holidayBadge}</span> : typeLabels[counter.type]}
        </span>
      </span>
      <Chevron className="card-arrow" />
      <span className="sr-only">{t.edit}</span>
    </button>
  );
}
