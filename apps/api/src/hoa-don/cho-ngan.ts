// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 09:04 AM Johnny Chu - Chu Hoàng Anh] L3-THU-NGOAI-GD — lệnh chỉ đọc bên ngoài (PDF, tra mã số thuế): lời gọi chạy nền, người gọi chờ ngắn rồi trả lời "đang làm", lần hỏi sau đọc kết quả. Cùng cách với hỏi ngân hàng (qr/cong.ts, L2-QR-CHO), nên bên ngoài chậm không giữ giao dịch CSDL.
interface Job { /** Lúc có kết quả; null = đang gọi. */ at: number | null; got: Promise<unknown> }
const jobs = new Map<string, Job>();
/** Kết quả chưa ai đọc giữ bấy lâu rồi bỏ. */
const KEEP_MS = 60_000;

/** Chờ tối đa `ms`. Đang gọi cùng câu hỏi thì dùng chung, không gọi lần hai; đã đưa kết quả (hoặc lỗi) cho người hỏi thì lần sau gọi mới. */
export async function shortWait<T>(key: string, make: () => Promise<T>, ms: number): Promise<{ done: true; value: T } | { done: false }> {
  const now = Date.now();
  for (const [k, j] of jobs) if (j.at !== null && now - j.at >= KEEP_MS) jobs.delete(k);
  let j = jobs.get(key);
  if (!j) {
    const one: Job = { at: null, got: make() }, ended = () => { one.at = Date.now(); };
    one.got.then(ended, ended);
    jobs.set(key, (j = one));
  }
  const mine = j;
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<{ done: false }>((ok) => { timer = setTimeout(() => ok({ done: false }), ms); });
  const drop = () => { if (jobs.get(key) === mine) jobs.delete(key); };
  try {
    const r = await Promise.race([(mine.got as Promise<T>).then((value) => ({ done: true as const, value })), late]);
    if (r.done) drop();
    return r;
  } catch (e) { drop(); throw e; } finally { clearTimeout(timer); }
}
