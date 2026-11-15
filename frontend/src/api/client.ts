/** Cliente HTTP da API. Sessão em cookies HttpOnly; nenhum token passa por JavaScript. */

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    public readonly codes: string[] = [],
    public readonly details?: unknown,
  ) {
    super(code);
    this.name = 'ApiError';
  }
}

/** Sem rede ou servidor inalcançável. */
export class NetworkError extends Error {
  constructor() {
    super('NETWORK');
    this.name = 'NetworkError';
  }
}

type FetchFn = typeof fetch;
let fetchImpl: FetchFn = (...args) => globalThis.fetch(...args);
let baseUrl: string = import.meta.env?.VITE_API_URL ?? '';
/** Passa de um servidor "dormindo" (hospedagem gratuita acorda em ~1 min), mas não deixa a requisição pendurada. */
const REQUEST_TIMEOUT_MS = 90_000;

/** Para testes: troca o fetch e a URL base. */
export function configureApi(opts: { fetch?: FetchFn; baseUrl?: string }): void {
  if (opts.fetch) fetchImpl = opts.fetch;
  if (opts.baseUrl !== undefined) baseUrl = opts.baseUrl;
}

const sessionExpiredListeners = new Set<() => void>();
export function onSessionExpired(listener: () => void): () => void {
  sessionExpiredListeners.add(listener);
  return () => sessionExpiredListeners.delete(listener);
}

interface Options {
  headers?: Record<string, string>;
  /** Tenta renovar a sessão e repetir uma vez quando a API responde 401. */
  retryAuth?: boolean;
}

async function raw(method: string, path: string, body: unknown, headers: Record<string, string>): Promise<Response> {
  try {
    return await fetchImpl(`${baseUrl}/api/v1${path}`, {
      method,
      credentials: 'include',
      headers: {
        'X-Requested-With': 'contador',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch {
    throw new NetworkError();
  }
}

let refreshing: Promise<boolean> | null = null;

/** Uma renovação por vez, mesmo com várias requisições recebendo 401 juntas. */
function refreshSession(): Promise<boolean> {
  refreshing ??= raw('POST', '/auth/refresh', undefined, {})
    .then((r) => r.ok)
    .catch(() => false)
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

export async function request<T>(method: string, path: string, body?: unknown, opts: Options = {}): Promise<T> {
  const { headers = {}, retryAuth = true } = opts;
  let res = await raw(method, path, body, headers);

  if (res.status === 401 && retryAuth && !path.startsWith('/auth/')) {
    if (await refreshSession()) {
      res = await raw(method, path, body, headers);
    } else {
      sessionExpiredListeners.forEach((l) => l());
    }
  }

  if (!res.ok) {
    let payload: { code?: string; codes?: string[]; details?: unknown } = {};
    try {
      payload = await res.json();
    } catch {
      /* corpo vazio ou não-JSON */
    }
    throw new ApiError(res.status, payload.code ?? 'HTTP_' + res.status, payload.codes ?? [], payload.details);
  }
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}
