import { api } from '../api/endpoints';
import { getLanguage, detectBrowserLanguage, isLanguage, setLanguage, type Language } from '../i18n';
import { getMeta, setMeta } from '../sync/meta';
import { getState } from '../sync/store';
import { renameHolidayCounters } from './holidayService';

/** RN030: persistência do idioma. Visitante: só local. Logado: o valor da conta vale; o local é cache offline. */

export const META_LANGUAGE = 'language';
/** Troca feita com conta e sem conexão: aplicada aqui, ainda não enviada à conta. */
export const META_LANGUAGE_PENDING = 'languagePending';

const isAuthed = () => getState().session.status === 'authenticated';

/** Na abertura: idioma salvo; sem escolha, o do navegador (não persiste, para continuar acompanhando o navegador). */
export async function initLanguage(): Promise<Language> {
  let lang: Language;
  try {
    const saved = await getMeta<string>(META_LANGUAGE);
    lang = isLanguage(saved) ? saved : detectBrowserLanguage();
  } catch {
    lang = detectBrowserLanguage();
  }
  setLanguage(lang);
  return lang;
}

async function applyLocal(lang: Language): Promise<void> {
  setLanguage(lang);
  await setMeta(META_LANGUAGE, lang);
  await renameHolidayCounters(lang);
}

/**
 * Escolha do usuário. Aplica na hora. Logado: envia à conta; sem conexão, fica pendente e é reenviado depois.
 * Devolve `false` quando o envio à conta ficou pendente (a UI avisa).
 */
export async function chooseLanguage(lang: Language): Promise<boolean> {
  await applyLocal(lang);
  if (!isAuthed()) return true;
  try {
    await api.setLanguage(lang);
    await setMeta(META_LANGUAGE_PENDING, undefined);
    return true;
  } catch {
    await setMeta(META_LANGUAGE_PENDING, true);
    return false;
  }
}

/**
 * Ao receber GET /users/me: o idioma da conta vale em todos os dispositivos.
 * Exceção: troca offline ainda pendente (mesma sessão) é enviada em vez de sobrescrita.
 * `discardPending`: entrada numa conta (login) descarta qualquer pendência anterior.
 */
export async function applyAccountLanguage(serverLanguage: unknown, opts: { discardPending?: boolean } = {}): Promise<void> {
  if (opts.discardPending) await setMeta(META_LANGUAGE_PENDING, undefined);
  if (await getMeta<boolean>(META_LANGUAGE_PENDING)) {
    try {
      await api.setLanguage(getLanguage());
      await setMeta(META_LANGUAGE_PENDING, undefined);
      return;
    } catch {
      return; // continua pendente; mantém o idioma local
    }
  }
  if (isLanguage(serverLanguage) && serverLanguage !== getLanguage()) await applyLocal(serverLanguage);
  else if (isLanguage(serverLanguage)) await setMeta(META_LANGUAGE, serverLanguage);
}

/** Cadastro: o idioma em uso vira o da conta (já enviado no POST /auth/register). */
export async function adoptLanguageForNewAccount(): Promise<void> {
  await setMeta(META_LANGUAGE, getLanguage());
  await setMeta(META_LANGUAGE_PENDING, undefined);
}
