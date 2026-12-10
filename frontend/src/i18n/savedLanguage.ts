import { isLanguage, type Language } from './languages';

/**
 * Lê o idioma salvo (store `meta`, chave `language`) direto do IndexedDB, sem Dexie nem React:
 * usado pelo service worker. Qualquer falha devolve `undefined`.
 */
export function readSavedLanguage(factory: IDBFactory = indexedDB, dbName = 'contador'): Promise<Language | undefined> {
  return new Promise((resolve) => {
    try {
      const open = factory.open(dbName);
      open.onerror = () => resolve(undefined);
      open.onsuccess = () => {
        const idb = open.result;
        try {
          if (!idb.objectStoreNames.contains('meta')) return resolve(undefined);
          const get = idb.transaction('meta', 'readonly').objectStore('meta').get('language');
          get.onsuccess = () => resolve(isLanguage(get.result?.value) ? get.result.value : undefined);
          get.onerror = () => resolve(undefined);
        } catch {
          resolve(undefined);
        } finally {
          idb.close();
        }
      };
    } catch {
      resolve(undefined);
    }
  });
}

/** Idioma da notificação: o do payload; senão o salvo; senão `en`. */
export async function notificationLanguage(
  fromPayload: Language | undefined,
  read: () => Promise<Language | undefined> = readSavedLanguage,
): Promise<Language> {
  return fromPayload ?? (await read()) ?? 'en';
}
