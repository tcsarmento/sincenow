import { useCallback, useEffect, useState } from 'react';
import { api, type PushDevice } from '../api/endpoints';
import {
  deviceLabel,
  enablePush,
  listDevices,
  permission,
  pushSupport,
  removeDevice,
  thisDeviceId,
} from '../push/push';
import { useI18n } from '../i18n';

const offline = () => navigator.onLine === false;

/** Notificações da conta: ativar neste aparelho, lista de aparelhos e texto genérico. Só para conta verificada. */
export function PushSettings() {
  const { p, r, reminderErrorMessage, formatShortDate } = useI18n();
  const support = pushSupport();
  const [devices, setDevices] = useState<PushDevice[]>([]);
  const [generic, setGeneric] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [, bump] = useState(0);

  const load = useCallback(async () => {
    try {
      const [d, me] = await Promise.all([listDevices(), api.me()]);
      setDevices(d);
      setGeneric(!!me.genericPushText);
    } catch (e) {
      setError(offline() ? p.offline : reminderErrorMessage(e));
    }
  }, [p.offline, reminderErrorMessage]);
  useEffect(() => {
    void load();
  }, [load]);

  async function run(action: () => Promise<void>) {
    setError('');
    if (offline()) return setError(p.offline);
    setBusy(true);
    try {
      await action();
    } catch (e) {
      setError(reminderErrorMessage(e));
    } finally {
      setBusy(false);
      bump((n) => n + 1);
    }
  }

  const mine = thisDeviceId();
  const enabledHere = !!mine && devices.some((d) => d.id === mine);

  return (
    <section aria-labelledby="push-title" className="push-settings">
      <h3 id="push-title">{p.title}</h3>

      {support === 'ios-needs-install' && <p className="muted">{p.iosInstall}</p>}
      {support === 'unsupported' && <p className="muted">{p.unsupported}</p>}

      {support === 'supported' &&
        (enabledHere ? (
          <>
            <p role="status">{p.enabledHere}</p>
            <button className="secondary" disabled={busy} onClick={() => run(async () => {
              await removeDevice(mine!);
              await load();
            })}>
              {p.disable}
            </button>
          </>
        ) : (
          <>
            {permission() === 'denied' && <p className="muted">{p.denied}</p>}
            <button
              disabled={busy}
              onClick={() =>
                run(async () => {
                  // Chamado direto do toque: a permissão só é pedida aqui.
                  if ((await enablePush()) === 'denied') setError(p.denied);
                  await load();
                })
              }
            >
              {p.enable}
            </button>
          </>
        ))}

      <h4>{p.devices}</h4>
      {devices.length === 0 ? (
        <p className="muted">{p.noDevices}</p>
      ) : (
        <ul className="rules">
          {devices.map((d) => {
            const name = deviceLabel(d.userAgent, p.unknownDevice);
            return (
              <li key={d.id}>
                <span>
                  {name}
                  {d.id === mine && ` (${p.thisDevice})`}
                  <small className="muted"> · {p.since(formatShortDate(d.createdAt))}</small>
                </span>
                <button
                  className="secondary danger-text"
                  disabled={busy}
                  aria-label={p.removeDevice(name)}
                  onClick={() => run(async () => {
                    await removeDevice(d.id);
                    await load();
                  })}
                >
                  {r.remove}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <label className="check">
        <input
          type="checkbox"
          checked={generic}
          disabled={busy}
          onChange={(e) => {
            const v = e.target.checked;
            void run(async () => {
              await api.setGenericPushText(v);
              setGeneric(v);
            });
          }}
        />
        {p.genericText}
      </label>
      <small className="muted">{p.genericHint}</small>

      {error && (
        <p className="errors" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
