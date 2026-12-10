import { api, type PushDevice } from '../api/endpoints';
import { urlBase64ToBytes } from './payload';

/** Id (do servidor) da assinatura deste aparelho. Não é segredo; serve só para marcar "este aparelho". */
const KEY = 'sn.pushDeviceId';

export type PushSupport = 'supported' | 'ios-needs-install' | 'unsupported';

const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
const isStandalone = () =>
  matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

export function pushSupport(): PushSupport {
  if (isIos() && !isStandalone()) return 'ios-needs-install';
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
    ? 'supported'
    : 'unsupported';
}

export const permission = (): NotificationPermission | 'unsupported' =>
  'Notification' in window ? Notification.permission : 'unsupported';

export const thisDeviceId = (): string | null => {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
};
const remember = (id: string | null) => {
  try {
    if (id) localStorage.setItem(KEY, id);
    else localStorage.removeItem(KEY);
  } catch {
    /* sem armazenamento: o aparelho aparece só na lista */
  }
};

async function currentSubscription(): Promise<PushSubscription | null> {
  const reg = await navigator.serviceWorker.ready;
  return reg.pushManager.getSubscription();
}

export type EnableResult = 'ok' | 'denied';

/** Deve ser chamado direto de um toque do usuário (a permissão não pode ser pedida sozinha). */
export async function enablePush(): Promise<EnableResult> {
  const result = await Notification.requestPermission();
  if (result !== 'granted') return 'denied';
  const { publicKey } = await api.vapidPublicKey();
  const reg = await navigator.serviceWorker.ready;
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToBytes(publicKey) as BufferSource,
    }));
  const json = sub.toJSON();
  const device = await api.registerPush({
    endpoint: sub.endpoint,
    keys: { p256dh: json.keys?.p256dh ?? '', auth: json.keys?.auth ?? '' },
  });
  remember(device.id);
  return 'ok';
}

/** Remove o aparelho no servidor; se for este aparelho, cancela também a assinatura local. */
export async function removeDevice(id: string): Promise<void> {
  await api.deletePushDevice(id);
  if (id === thisDeviceId()) {
    remember(null);
    try {
      await (await currentSubscription())?.unsubscribe();
    } catch {
      /* já cancelada */
    }
  }
}

export async function listDevices(): Promise<PushDevice[]> {
  const devices = await api.listPushDevices();
  const mine = thisDeviceId();
  if (mine && !devices.some((d) => d.id === mine)) remember(null); // removido em outro lugar
  return devices;
}

/** Nome legível do aparelho a partir do User-Agent. */
export function deviceLabel(ua?: string, unknown = 'Aparelho'): string {
  if (!ua) return unknown;
  const os = /iphone|ipad|ipod/i.test(ua)
    ? 'iPhone/iPad'
    : /android/i.test(ua)
      ? 'Android'
      : /windows/i.test(ua)
        ? 'Windows'
        : /mac os/i.test(ua)
          ? 'Mac'
          : /linux/i.test(ua)
            ? 'Linux'
            : unknown;
  const browser = /edg\//i.test(ua)
    ? 'Edge'
    : /firefox/i.test(ua)
      ? 'Firefox'
      : /chrome|crios/i.test(ua)
        ? 'Chrome'
        : /safari/i.test(ua)
          ? 'Safari'
          : '';
  return browser ? `${os} · ${browser}` : os;
}
