import { db } from '../data/db';

export const META_SYNC_USER = 'syncUserId';
export const META_SESSION_HINT = 'sessionHint';

export async function getMeta<T>(key: string): Promise<T | undefined> {
  return (await db.meta.get(key))?.value as T | undefined;
}

export async function setMeta(key: string, value: unknown): Promise<void> {
  if (value === undefined) await db.meta.delete(key);
  else await db.meta.put({ key, value });
}
