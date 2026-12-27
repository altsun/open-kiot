// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// @bizcity-core-candidate kho khoá–giá trị nhỏ trên IndexedDB (đọc, ghi, xoá theo khoá); lõi 0.9.15 chưa có (tim-loi "indexeddb": 0 kết quả)
// [2026-12-27 11:10 AM Johnny Chu - Chu Hoàng Anh] P3-2 — chỉ hứa xong khi giao dịch IndexedDB đã hoàn tất (oncomplete), để "ghi xong rồi mới gửi" là thật.
export interface LocalStore { get(key: string): Promise<unknown>; set(key: string, value: unknown): Promise<void>; delete(key: string): Promise<void> }

export function openLocalStore(dbName: string, storeName: string, idb: IDBFactory = indexedDB): LocalStore {
  let opened: Promise<IDBDatabase> | null = null;
  const open = () => (opened ??= new Promise<IDBDatabase>((resolve, reject) => {
    const r = idb.open(dbName, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore(storeName); };
    r.onsuccess = () => { r.result.onclose = () => { opened = null; }; resolve(r.result); };
    r.onerror = () => { opened = null; reject(r.error); };
  }));
  async function run<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const db = await open();
    return new Promise<T>((resolve, reject) => {
      const tx = db.transaction(storeName, mode);
      const req = f(tx.objectStore(storeName));
      tx.oncomplete = () => resolve(req.result);
      tx.onabort = tx.onerror = () => reject(tx.error ?? req.error);
    });
  }
  return {
    get: (k) => run('readonly', (s) => s.get(k)),
    set: async (k, v) => { await run('readwrite', (s) => s.put(v, k)); },
    delete: async (k) => { await run('readwrite', (s) => s.delete(k)); },
  };
}
