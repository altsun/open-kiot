// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 10:21 PM Johnny Chu - Chu Hoàng Anh] L1-MAT-MANG-1 — hàng đợi bền trên IndexedDB, mỗi việc một bản ghi, số thứ tự do trình duyệt cấp trong giao dịch.
// @bizcity-core-candidate hàng đợi gửi bù trên máy khách; lõi 0.9.17 chưa có
//   Không giữ cả hàng đợi trong một giá trị: hai cửa sổ cùng ghi thì bản ghi sau đè mất đơn của cửa sổ kia.
export interface Queued<T> { seq: number; key: string; scope: string; item: T }
export interface OutboxStore<T> {
  /** Khoá đã có thì không thêm bản thứ hai; trả false. Chỉ xong khi dữ liệu đã nằm trên đĩa. */
  add(scope: string, key: string, item: T): Promise<boolean>;
  /** Các phạm vi còn việc, có tên bắt đầu bằng `prefix` (không rỗng). */
  scopes(prefix: string): Promise<string[]>;
  /** Theo thứ tự thêm vào. */
  list(scope: string): Promise<Queued<T>[]>;
  get(seq: number): Promise<Queued<T> | undefined>;
  update(seq: number, f: (item: T) => T): Promise<void>;
  remove(seq: number): Promise<void>;
}

export function openOutboxStore<T>(dbName: string, idb: IDBFactory = indexedDB): OutboxStore<T> {
  type Row = Queued<T>;
  let opened: Promise<IDBDatabase> | null = null;
  const open = () => (opened ??= new Promise<IDBDatabase>((resolve, reject) => {
    const r = idb.open(dbName, 1);
    r.onupgradeneeded = () => {
      const s = r.result.createObjectStore('viec', { keyPath: 'seq', autoIncrement: true });
      s.createIndex('khoa', ['scope', 'key'], { unique: true });
      s.createIndex('scope', 'scope');
    };
    r.onsuccess = () => { r.result.onclose = () => { opened = null; }; resolve(r.result); };
    r.onerror = () => { opened = null; reject(r.error); };
  }));
  async function run<R>(mode: IDBTransactionMode, work: (s: IDBObjectStore, done: (v: R) => void) => void): Promise<R> {
    const db = await open();
    return new Promise<R>((resolve, reject) => {
      // strict: hệ điều hành đã ghi xuống đĩa mới báo xong, máy mất điện ngay sau đó vẫn còn đơn
      const tx = db.transaction('viec', mode, mode === 'readwrite' ? { durability: 'strict' } : undefined);
      let value: R;
      tx.oncomplete = () => resolve(value);
      tx.onabort = tx.onerror = () => reject(tx.error);
      work(tx.objectStore('viec'), (v) => { value = v; });
    });
  }
  return {
    add: (scope, key, item) => run<boolean>('readwrite', (s, done) => {
      const had = s.index('khoa').getKey([scope, key]);
      had.onsuccess = () => { done(had.result === undefined); if (had.result === undefined) s.add({ scope, key, item }); };
    }),
    scopes: (prefix) => run<string[]>('readonly', (s, done) => {
      const out: string[] = [], r = s.index('scope').openKeyCursor(IDBKeyRange.bound(prefix, `${prefix}\uffff`), 'nextunique');
      r.onsuccess = () => { const c = r.result; if (!c) return done(out); out.push(String(c.key)); c.continue(); };
    }),
    list: (scope) => run<Row[]>('readonly', (s, done) => { const r = s.index('scope').getAll(scope); r.onsuccess = () => done((r.result as Row[]).sort((a, b) => a.seq - b.seq)); }),
    get: (seq) => run<Row | undefined>('readonly', (s, done) => { const r = s.get(seq); r.onsuccess = () => done(r.result as Row | undefined); }),
    update: (seq, f) => run<void>('readwrite', (s, done) => { done(undefined); const r = s.get(seq); r.onsuccess = () => { const row = r.result as Row | undefined; if (row) s.put({ ...row, item: f(row.item) }); }; }),
    remove: (seq) => run<void>('readwrite', (s, done) => { done(undefined); s.delete(seq); }),
  };
}
