/// Service worker (injectManifest): cache offline do app + Web Push de lembretes.
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { DICTIONARIES } from './i18n/dictionaries';
import { notificationLanguage } from './i18n/savedLanguage';
import { parsePayload } from './push/payload';

// Tipos mínimos do escopo do worker (o projeto compila com a lib DOM, não WebWorker).
interface WorkerClient {
  url: string;
  focus(): Promise<unknown>;
  postMessage(m: unknown): void;
}
interface Ev extends Event {
  waitUntil(p: Promise<unknown>): void;
}
interface PushEv extends Ev {
  data: { text(): string } | null;
}
interface ClickEv extends Ev {
  notification: { close(): void; data?: { url?: string } };
}
const sw = self as unknown as {
  location: Location;
  skipWaiting(): Promise<void>;
  clients: {
    claim(): Promise<void>;
    matchAll(o: object): Promise<WorkerClient[]>;
    openWindow(url: string): Promise<unknown>;
  };
  registration: { showNotification(t: string, o: object): Promise<void> };
  addEventListener(type: string, l: (e: never) => void): void;
};

cleanupOutdatedCaches();
precacheAndRoute((self as unknown as { __WB_MANIFEST: { url: string; revision: string | null }[] }).__WB_MANIFEST);
registerRoute(new NavigationRoute(createHandlerBoundToURL('index.html'), { denylist: [/^\/api\//] }));

sw.addEventListener('install', () => void sw.skipWaiting());
sw.addEventListener('activate', ((e: Ev) => e.waitUntil(sw.clients.claim())) as (e: never) => void);

sw.addEventListener('push', ((e: PushEv) => {
  const text = e.data?.text();
  e.waitUntil(
    (async () => {
      const p = parsePayload(text, sw.location.origin, '');
      // RN030: `lang` do payload; sem ele, o idioma salvo no app; por último `en`.
      const lang = await notificationLanguage(p.lang);
      await sw.registration.showNotification(p.title || DICTIONARIES[lang].p.fallbackTitle, {
        body: p.body,
        tag: p.tag,
        icon: '/icon-192.png',
        badge: '/icon-192.png',
        lang,
        data: { url: p.url },
      });
    })(),
  );
}) as (e: never) => void);

sw.addEventListener('notificationclick', ((e: ClickEv) => {
  e.notification.close();
  const url = parsePayload(JSON.stringify({ url: e.notification.data?.url }), sw.location.origin, '').url;
  e.waitUntil(
    (async () => {
      const open = await sw.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const client = open.find((c) => new URL(c.url).origin === sw.location.origin);
      if (client) {
        client.postMessage({ type: 'navigate', url });
        await client.focus();
      } else {
        await sw.clients.openWindow(url);
      }
    })(),
  );
}) as (e: never) => void);
