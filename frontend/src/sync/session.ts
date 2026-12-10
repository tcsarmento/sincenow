import { ApiError, NetworkError, onSessionExpired } from '../api/client';
import { api, type SessionUser } from '../api/endpoints';
import { db } from '../data/db';
import { META_SYNC_USER, getMeta, setMeta } from './meta';
import { rebuildQueueFromLocal } from './queue';
import { adoptLanguageForNewAccount, applyAccountLanguage } from '../data/languageService';
import { getLanguage } from '../i18n';
import { adoptAccountScope, discardHolidayCounters, refreshHolidays } from '../data/holidayService';
import { requestSync } from './engine';
import { getState, replaceSession, setState } from './store';

/**
 * Sessão e vínculo entre a conta e os dados locais.
 * - Os dados do IndexedDB nunca são apagados por logout nem por exclusão de conta (RN016).
 * - `syncUserId` (meta) é a conta dona do estado local sincronizado; sem ele, nada é enviado.
 */

const HINT_KEY = 'contador.session';

function readHint(): SessionUser | undefined {
  try {
    const raw = localStorage.getItem(HINT_KEY);
    return raw ? (JSON.parse(raw) as SessionUser) : undefined;
  } catch {
    return undefined;
  }
}

function writeHint(user?: SessionUser): void {
  try {
    if (user) localStorage.setItem(HINT_KEY, JSON.stringify(user));
    else localStorage.removeItem(HINT_KEY);
  } catch {
    /* armazenamento indisponível: segue sem a dica de sessão offline */
  }
}

function toGuest(): void {
  writeHint(undefined);
  replaceSession({ status: 'guest' });
  setState({ sync: { phase: 'idle', needsConsent: false, error: undefined } });
}

/** Chamado uma vez na abertura do app. */
export async function initSession(): Promise<void> {
  onSessionExpired(() => {
    if (getState().session.status === 'authenticated') toGuest();
  });

  const hint = readHint();
  if (!hint) return toGuest();
  try {
    const me = await api.me();
    await establish({ id: me.id, email: me.email, emailVerified: me.emailVerified }, 'resume', me.language);
  } catch (e) {
    if (e instanceof NetworkError) {
      // Sem internet: segue como a última conta conhecida; a sincronização espera a rede voltar.
      replaceSession({ status: 'authenticated', user: hint });
      setState({ sync: { phase: 'offline' } });
      await evaluateConsent(hint);
    } else {
      toGuest();
    }
  }
}

type EstablishKind = 'resume' | 'login' | 'register';

async function establish(user: SessionUser, kind: EstablishKind = 'resume', language?: unknown): Promise<void> {
  writeHint(user);
  replaceSession({ status: 'authenticated', user });
  // RN029: contadores de feriado de outro escopo (visitante) não migram; são recriados com o escopo da conta.
  await adoptAccountScope(user.id, { adoptLocal: kind === 'register', resetCache: kind === 'login' });
  // RN030: conta nova adota o idioma em uso; conta existente (login/retomada) vale o da conta.
  if (kind === 'register') await adoptLanguageForNewAccount();
  else await applyAccountLanguage(language, { discardPending: kind === 'login' }).catch(() => {});
  await evaluateConsent(user);
  void requestSync();
  void refreshHolidays();
}

/**
 * Decide se os dados locais podem ir para esta conta:
 * - mesma conta de antes: segue;
 * - outra conta: os dados locais viram "novos" (fila refeita) e dependem de consentimento;
 * - dispositivo sem dados: vincula direto e só recebe.
 */
async function evaluateConsent(user: SessionUser): Promise<void> {
  const linked = await getMeta<string>(META_SYNC_USER);
  if (linked === user.id) {
    setState({ sync: { needsConsent: false } });
    return;
  }
  if (linked) {
    // Conta diferente da anterior (que continua existindo): os dados locais entram como novos, com ids novos.
    await rebuildQueueFromLocal(new Date(), { reassignIds: true });
    await setMeta(META_SYNC_USER, undefined);
  }
  if ((await db.counters.count()) === 0) {
    await setMeta(META_SYNC_USER, user.id);
    setState({ sync: { needsConsent: false } });
  } else {
    setState({ sync: { needsConsent: true } });
  }
}

export async function acceptSyncConsent(): Promise<void> {
  const user = getState().session.user;
  if (!user) return;
  await setMeta(META_SYNC_USER, user.id);
  setState({ sync: { needsConsent: false } });
  await requestSync();
}

export async function login(email: string, password: string): Promise<void> {
  const user = await api.login(email, password);
  let language: unknown = (user as { language?: unknown }).language;
  if (language === undefined) language = await api.me().then((m) => m.language, () => undefined);
  await establish(user, 'login', language);
}

export async function register(email: string, password: string): Promise<void> {
  await establish(await api.register(email, password, getLanguage()), 'register');
}

/** Sai da conta e mantém os dados locais (PWA-014). */
export async function logout(): Promise<void> {
  try {
    await api.logout();
  } catch (e) {
    if (!(e instanceof NetworkError || e instanceof ApiError)) throw e;
  }
  toGuest();
}

/**
 * RN016: apaga a conta no servidor e mantém o IndexedDB. Os dados locais voltam a ser "novos"
 * (PENDING, versão 0) para poderem ser importados por outra conta; nada é enviado enquanto for visitante.
 * Se o servidor falhar, nada muda.
 */
export async function deleteAccount(): Promise<void> {
  await api.deleteAccount();
  await setMeta(META_SYNC_USER, undefined);
  await discardHolidayCounters(); // ids do escopo da conta apagada
  await rebuildQueueFromLocal(new Date());
  toGuest();
  void refreshHolidays();
}

/** Atualiza o usuário (ex.: depois de confirmar o e-mail) e sincroniza. */
export async function refreshUser(): Promise<void> {
  if (getState().session.status !== 'authenticated') return;
  try {
    const me = await api.me();
    const user = { id: me.id, email: me.email, emailVerified: me.emailVerified };
    await applyAccountLanguage(me.language).catch(() => {});
    writeHint(user);
    setState({ session: { user }, sync: { phase: 'idle' } });
    void requestSync();
  } catch {
    /* continua com o que já se sabe */
  }
}
