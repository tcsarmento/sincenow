import { isLanguage, type Language } from '../i18n/languages';

/** Payload do Web Push: { title, body, url, tag }. Usado pelo service worker; sem dependências do DOM. */
export interface PushPayload {
  title: string;
  body: string;
  url: string;
  tag?: string;
  /** Idioma enviado pelo backend (RN030); ausente se não veio ou é desconhecido. */
  lang?: Language;
}

/** Só caminhos da própria origem; qualquer outra coisa abre a raiz. */
export function safeUrl(url: unknown, origin: string): string {
  if (typeof url !== 'string') return '/';
  try {
    const u = new URL(url, origin);
    return u.origin === origin ? u.pathname : '/';
  } catch {
    return '/';
  }
}

export function parsePayload(text: string | undefined, origin: string, fallbackTitle: string): PushPayload {
  let raw: Record<string, unknown> = {};
  try {
    const v = text ? JSON.parse(text) : {};
    if (v && typeof v === 'object') raw = v as Record<string, unknown>;
  } catch {
    /* payload inválido: mostra o aviso genérico */
  }
  const str = (v: unknown) => (typeof v === 'string' ? v : undefined);
  return {
    title: str(raw.title) || fallbackTitle,
    body: str(raw.body) ?? '',
    url: safeUrl(raw.url, origin),
    tag: str(raw.tag),
    lang: isLanguage(raw.lang) ? raw.lang : undefined,
  };
}

const COUNTER_PATH = /^\/counters\/([0-9a-fA-F-]{36})\/?$/;

/** Id do contador numa rota /counters/{id}, se for essa. */
export function counterIdFromPath(path: string): string | undefined {
  return COUNTER_PATH.exec(path)?.[1];
}

export function urlBase64ToBytes(b64: string): Uint8Array {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const bin = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
