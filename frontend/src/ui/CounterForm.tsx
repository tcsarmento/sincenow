import { useMemo, useState, type FormEvent } from 'react';
import { changeStartDate, createCounter, deviceTimezone, todayIn, updateCounter } from '../data/repo';
import type { ReminderRule } from '../domain/reminders';
import type { Counter, CounterType } from '../domain/types';
import { ValidationError } from '../domain/validation';
import { errorMessage, t, typeLabels } from '../i18n/pt-BR';
import { r } from '../i18n/reminders-pt-BR';
import { applyDraftReminders } from '../push/apply';
import { RemindersEditor } from './RemindersEditor';

export const COLORS = ['#4f46e5', '#0d9488', '#e11d48', '#f59e0b', '#8b5cf6', '#0ea5e9'];
const COLOR_NAMES: Record<string, string> = {
  '#4f46e5': 'Índigo',
  '#0d9488': 'Verde-água',
  '#e11d48': 'Rosa',
  '#f59e0b': 'Âmbar',
  '#8b5cf6': 'Violeta',
  '#0ea5e9': 'Azul-céu',
};

function allTimezones(): string[] {
  const zones = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.('timeZone');
  return zones ?? [deviceTimezone()];
}

interface Props {
  /** Presente = edição (tipo e fuso ficam travados). */
  counter?: Counter;
  onDone: (id?: string, notice?: string) => void;
  onCancel: () => void;
  onSignUp?: () => void;
}

export function CounterForm({ counter, onDone, onCancel, onSignUp }: Props) {
  const editing = !!counter;
  const holidayLocked = counter?.source === 'HOLIDAY';
  const zones = useMemo(allTimezones, []);
  const defaultZone = deviceTimezone();

  const [name, setName] = useState(counter?.name ?? '');
  const [description, setDescription] = useState(counter?.description ?? '');
  const [type, setType] = useState<CounterType>(counter?.type ?? 'RESETTABLE');
  const [timezoneId, setTimezoneId] = useState(counter?.timezoneId ?? defaultZone);
  const [startDate, setStartDate] = useState(counter?.startDate ?? todayIn(timezoneId));
  const [targetDate, setTargetDate] = useState(counter?.targetDate ?? '');
  const [color, setColor] = useState(counter?.color ?? COLORS[0]);
  const [favorite, setFavorite] = useState(counter?.favorite ?? false);
  const [errors, setErrors] = useState<string[]>([]);
  const [drafts, setDrafts] = useState<ReminderRule[]>([]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    try {
      if (counter) {
        await updateCounter(counter.id, {
          name,
          description,
          targetDate: counter.type === 'TARGET' && !holidayLocked ? targetDate : undefined,
          color,
          favorite,
        });
        await changeStartDate(counter.id, startDate);
        onDone(counter.id);
      } else {
        const created = await createCounter({
          name,
          description,
          type,
          startDate,
          targetDate: type === 'TARGET' ? targetDate : undefined,
          timezoneId,
          color,
          favorite,
        });
        const ok = await applyDraftReminders(created.id, drafts);
        onDone(created.id, ok ? undefined : r.postCreateFailed);
      }
    } catch (err) {
      if (err instanceof ValidationError) setErrors(err.codes.map(errorMessage));
      else throw err;
    }
  }

  return (
    <form className="panel" onSubmit={submit} noValidate>
      <h2>{editing ? t.editCounter : t.newCounter}</h2>

      <label>
        {t.fields.name}
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} autoFocus />
      </label>

      <label>
        {t.fields.description}
        <textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} rows={2} />
      </label>

      <label>
        {t.fields.type}
        <select value={type} onChange={(e) => setType(e.target.value as CounterType)} disabled={editing}>
          {(Object.keys(typeLabels) as CounterType[]).map((k) => (
            <option key={k} value={k}>
              {typeLabels[k]}
            </option>
          ))}
        </select>
      </label>

      <label>
        {t.fields.startDate}
        <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
      </label>

      {type === 'TARGET' && (
        <label>
          {t.fields.targetDate}
          <input
            type="date"
            value={targetDate}
            onChange={(e) => setTargetDate(e.target.value)}
            disabled={holidayLocked}
          />
          {holidayLocked && <small>{t.holidayDateLocked}</small>}
        </label>
      )}

      <label>
        {t.fields.timezone}
        <select value={timezoneId} onChange={(e) => setTimezoneId(e.target.value)} disabled={editing}>
          {(zones.includes(timezoneId) ? zones : [timezoneId, ...zones]).map((z) => (
            <option key={z}>{z}</option>
          ))}
        </select>
        <small>{editing ? t.timezoneLocked : t.timezoneCreateHint}</small>
      </label>

      <fieldset>
        <legend>{t.fields.color}</legend>
        <div className="swatches">
          {COLORS.map((c) => (
            <button
              type="button"
              key={c}
              className={c === color ? 'swatch selected' : 'swatch'}
              style={{ background: c }}
              aria-label={COLOR_NAMES[c] ?? c}
              aria-pressed={c === color}
              onClick={() => setColor(c)}
            />
          ))}
        </div>
      </fieldset>

      <label className="check">
        <input type="checkbox" checked={favorite} onChange={(e) => setFavorite(e.target.checked)} />
        {t.fields.favorite}
      </label>

      <RemindersEditor
        key={type}
        type={type}
        counter={counter}
        drafts={drafts}
        onDraftsChange={setDrafts}
        onSignUp={onSignUp}
      />

      {errors.length > 0 && (
        <ul className="errors" role="alert">
          {errors.map((m) => (
            <li key={m}>{m}</li>
          ))}
        </ul>
      )}

      <div className="actions">
        <button type="button" className="secondary" onClick={onCancel}>
          {t.cancel}
        </button>
        <button type="submit">{t.save}</button>
      </div>
    </form>
  );
}
