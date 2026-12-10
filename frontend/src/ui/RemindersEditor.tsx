import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/endpoints';
import {
  DEFAULT_TIME,
  MAX_RULES,
  MILESTONE_PRESETS,
  isMuted,
  isValidTime,
  kindsFor,
  parsePositiveInt,
  presetRules,
  sortRules,
  toRequestBody,
  validateRule,
  type PresetName,
  type ReminderKind,
  type ReminderRule,
} from '../domain/reminders';
import type { Counter, CounterType } from '../domain/types';
import { useI18n } from '../i18n';
import { useAppState } from '../sync/store';

interface Props {
  type: CounterType;
  /** Contador já existente e sincronizado: edita direto no servidor. Ausente: edita rascunhos. */
  counter?: Pick<Counter, 'id' | 'syncStatus'>;
  drafts?: ReminderRule[];
  onDraftsChange?: (rules: ReminderRule[]) => void;
  onSignUp?: () => void;
}

const offline = () => typeof navigator !== 'undefined' && navigator.onLine === false;

export function RemindersEditor({ type, counter, drafts = [], onDraftsChange, onSignUp }: Props) {
  const { r } = useI18n();
  const { session } = useAppState();
  const verified = session.status === 'authenticated' && !!session.user?.emailVerified;

  if (session.status === 'guest') {
    return (
      <fieldset className="reminders">
        <legend>{r.title}</legend>
        <p className="muted">{r.guestInvite}</p>
        {onSignUp && (
          <button type="button" className="secondary" onClick={onSignUp}>
            {r.guestCta}
          </button>
        )}
      </fieldset>
    );
  }
  if (session.status !== 'authenticated') return null;
  if (!verified)
    return (
      <fieldset className="reminders">
        <legend>{r.title}</legend>
        <p className="muted">{r.verifyFirst}</p>
      </fieldset>
    );
  if (counter && counter.syncStatus !== 'SYNCED')
    return (
      <fieldset className="reminders">
        <legend>{r.title}</legend>
        <p className="muted">{r.notSynced}</p>
      </fieldset>
    );
  return <Editor type={type} counterId={counter?.id} drafts={drafts} onDraftsChange={onDraftsChange} />;
}

function Editor({
  type,
  counterId,
  drafts,
  onDraftsChange,
}: {
  type: CounterType;
  counterId?: string;
  drafts: ReminderRule[];
  onDraftsChange?: (rules: ReminderRule[]) => void;
}) {
  const { r, reminderErrorMessage, ruleLabel } = useI18n();
  const serverMode = !!counterId;
  const [serverRules, setServerRules] = useState<ReminderRule[]>([]);
  const [loading, setLoading] = useState(serverMode);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [timeInput, setTimeInput] = useState(DEFAULT_TIME);
  const rules = sortRules(serverMode ? serverRules : drafts);
  const time = isValidTime(timeInput) ? timeInput : (rules[0]?.timeOfDay ?? DEFAULT_TIME);
  const muted = isMuted(rules);
  const kinds = kindsFor(type);
  const [kind, setKind] = useState<ReminderKind>(kinds[0]);
  const [valueText, setValueText] = useState('');
  const [anniv, setAnniv] = useState('1');

  const load = useCallback(async () => {
    if (!counterId) return;
    setLoading(true);
    setError('');
    try {
      const list = await api.listReminders(counterId);
      setServerRules(list);
      if (list[0]) setTimeInput(list[0].timeOfDay);
    } catch (e) {
      setError(offline() ? r.offline : reminderErrorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [counterId, r.offline, reminderErrorMessage]);
  useEffect(() => {
    void load();
  }, [load]);

  /** Executa uma alteração no servidor, com erro claro se estiver offline. */
  async function run(action: () => Promise<void>) {
    setError('');
    setMessage('');
    if (serverMode && offline()) return setError(r.offline);
    setBusy(true);
    try {
      await action();
    } catch (e) {
      setError(offline() ? r.offline : reminderErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const setRules = (next: ReminderRule[]) => (serverMode ? setServerRules(next) : onDraftsChange?.(next));

  async function addMany(toAdd: ReminderRule[]) {
    if (!serverMode) return setRules([...rules, ...toAdd]);
    const created: ReminderRule[] = [];
    try {
      for (const rule of toAdd) created.push(await api.createReminder(counterId!, toRequestBody(rule)));
    } finally {
      setServerRules([...rules, ...created]);
    }
  }

  function add(rule: Pick<ReminderRule, 'kind' | 'value'>) {
    const full: ReminderRule = { ...rule, timeOfDay: time, enabled: !muted };
    const errs = validateRule(type, full, rules);
    if (errs.length) return setError(errs.map((c) => r.invalid[c]).join(' '));
    void run(() => addMany([full]));
  }

  function preset(name: PresetName) {
    const { toAdd, skipped } = presetRules(type, name, rules, time, !muted);
    if (toAdd.length === 0) return setError(skipped ? r.limitReached : r.presetNothing);
    void run(async () => {
      await addMany(toAdd);
      setMessage(r.presetAdded(toAdd.length) + (skipped ? ' ' + r.presetSkipped(skipped) : ''));
    });
  }

  function remove(rule: ReminderRule) {
    void run(async () => {
      if (serverMode && rule.id) await api.deleteReminder(counterId!, rule.id);
      setRules(rules.filter((x) => x !== rule));
    });
  }

  /** Horário e silenciar valem para o contador todo: alteram todas as regras. */
  function patchAll(patch: Partial<Pick<ReminderRule, 'timeOfDay' | 'enabled'>>) {
    void run(async () => {
      if (serverMode) {
        const updated: ReminderRule[] = [];
        try {
          for (const rule of rules) updated.push({ ...rule, ...(await api.patchReminder(counterId!, rule.id!, patch)) });
        } finally {
          // mantém o que já foi salvo mesmo se uma chamada falhar
          setServerRules([...updated, ...rules.slice(updated.length)]);
        }
      } else {
        setRules(rules.map((x) => ({ ...x, ...patch })));
      }
    });
  }

  function commitTime(value: string) {
    setTimeInput(value);
    if (isValidTime(value) && value !== rules[0]?.timeOfDay && rules.length > 0) patchAll({ timeOfDay: value });
  }

  function submitValue(k: ReminderKind, v: number | undefined) {
    add({ kind: k, value: v });
    setValueText('');
  }

  const full = rules.length >= MAX_RULES;
  const valueNeeded = kind === 'DAYS_BEFORE' || kind === 'FINAL_COUNTDOWN';

  return (
    <fieldset className="reminders" aria-busy={loading || busy}>
      <legend>{r.title}</legend>
      <p className="muted">{serverMode ? r.intro : `${r.intro} ${r.draftHint}`}</p>

      {loading ? (
        <p role="status">{r.loading}</p>
      ) : (
        <>
          <p className="muted" id="rem-count">
            {rules.length}/{MAX_RULES} · {r.limit(MAX_RULES)}
          </p>

          {rules.length === 0 ? (
            <p className="muted">{r.none}</p>
          ) : (
            <ul className="rules">
              {rules.map((rule, i) => (
                <li key={rule.id ?? `${rule.kind}-${rule.value}-${i}`}>
                  <span>{ruleLabel(rule)}</span>
                  <button
                    type="button"
                    className="secondary danger-text"
                    disabled={busy}
                    aria-label={r.removeFor(ruleLabel(rule))}
                    onClick={() => remove(rule)}
                  >
                    {r.remove}
                  </button>
                </li>
              ))}
            </ul>
          )}

          <label>
            {r.timeLabel}
            <input type="time" value={timeInput} disabled={busy} onChange={(e) => commitTime(e.target.value)} />
            <small>{r.timeHint}</small>
          </label>

          {rules.length > 0 && (
            <>
              <label className="check">
                <input type="checkbox" checked={!muted} disabled={busy} onChange={(e) => patchAll({ enabled: e.target.checked })} />
                {r.active}
              </label>
              {muted && <small className="muted">{r.mutedNote}</small>}
            </>
          )}

          <div className="actions presets" role="group" aria-label={r.presets}>
            <button type="button" className="secondary" disabled={busy || full} onClick={() => preset('BASIC')}>
              {r.basic}
            </button>
            <button type="button" className="secondary" disabled={busy || full} onClick={() => preset('INTENSE')}>
              {r.intense}
            </button>
          </div>

          <div className="add-rule">
            <label>
              {r.addKind}
              <select
                value={kind}
                disabled={busy || full}
                onChange={(e) => {
                  setKind(e.target.value as ReminderKind);
                  setValueText('');
                }}
              >
                {kinds.map((k) => (
                  <option key={k} value={k}>
                    {r.kinds[k]}
                  </option>
                ))}
              </select>
            </label>

            {valueNeeded && (
              <label>
                {kind === 'DAYS_BEFORE' ? r.daysBefore : r.finalDays}
                <input
                  inputMode="numeric"
                  value={valueText}
                  disabled={busy || full}
                  onChange={(e) => setValueText(e.target.value.replace(/\D/g, ''))}
                />
              </label>
            )}

            {kind === 'MILESTONE' && (
              <>
                <div className="actions" role="group" aria-label={r.milestonePick}>
                  {MILESTONE_PRESETS.map((n) => (
                    <button
                      key={n}
                      type="button"
                      className="secondary"
                      disabled={busy || full}
                      onClick={() => submitValue('MILESTONE', n)}
                    >
                      {r.milestoneButton(n)}
                    </button>
                  ))}
                </div>
                <label>
                  {r.milestoneCustom}
                  <input
                    inputMode="numeric"
                    value={valueText}
                    disabled={busy || full}
                    onChange={(e) => setValueText(e.target.value.replace(/\D/g, ''))}
                  />
                </label>
              </>
            )}

            {kind === 'ANNIVERSARY' && (
              <label>
                {r.anniversaryPick}
                <select value={anniv} disabled={busy || full} onChange={(e) => setAnniv(e.target.value)}>
                  <option value="1">{r.anniversaryMonthly}</option>
                  <option value="12">{r.anniversaryYearly}</option>
                </select>
              </label>
            )}

            <button
              type="button"
              disabled={busy || full}
              onClick={() =>
                submitValue(kind, kind === 'ON_TARGET' ? undefined : kind === 'ANNIVERSARY' ? Number(anniv) : parsePositiveInt(valueText))
              }
            >
              {r.add}
            </button>
          </div>
          {full && <small className="muted">{r.limitReached}</small>}
        </>
      )}

      {message && <p role="status">{message}</p>}
      {error && (
        <p className="errors" role="alert">
          {error}
        </p>
      )}
    </fieldset>
  );
}
