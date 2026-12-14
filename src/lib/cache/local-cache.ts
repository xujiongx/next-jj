"use client";

import { get, set, del, keys } from "idb-keyval";

const PREFIX = "jj-admin:v1:";

export async function localCacheGet<T>(key: string): Promise<T | undefined> {
  try {
    return await get<T>(`${PREFIX}${key}`);
  } catch {
    return undefined;
  }
}

export async function localCacheSet<T>(
  key: string,
  value: T,
): Promise<void> {
  try {
    await set(`${PREFIX}${key}`, value);
  } catch {
    /* quota / private mode */
  }
}

export async function localCacheRemove(key: string): Promise<void> {
  try {
    await del(`${PREFIX}${key}`);
  } catch {
    /* ignore */
  }
}

export async function localCacheClearNamespace(): Promise<void> {
  try {
    const all = await keys();
    await Promise.all(
      all
        .filter((k) => String(k).startsWith(PREFIX))
        .map((k) => del(k)),
    );
  } catch {
    /* ignore */
  }
}