// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 08:36 PM Johnny Chu - Chu Hoàng Anh] L1-IN-BILL — lệnh in bill sống độc lập với hộp kết quả: đóng hộp, đổi màn vẫn in đúng đơn đã bấm; đang chờ in thì bấm nữa không in thêm; in hỏng thì giữ lại để báo và in lại.
import type { BillModel } from '../../model/print/bill';

export interface PrintJob { id: string; no: string; make: () => Promise<BillModel[]>; /** Sau khi in được. */ done?: () => void }

export function printJobs(print: (bill: BillModel[]) => void | Promise<void>) {
  const running = new Set<string>(), on = new Set<() => void>();
  let failed: readonly PrintJob[] = [];
  const put = (next: readonly PrintJob[]) => { failed = next; on.forEach((f) => f()); };
  const drop = (id: string) => { if (failed.some((j) => j.id === id)) put(failed.filter((j) => j.id !== id)); };
  return {
    async run(job: PrintJob): Promise<void> {
      if (running.has(job.id)) return;
      running.add(job.id);
      try { await print(await job.make()); drop(job.id); job.done?.(); } catch { put([...failed.filter((j) => j.id !== job.id), job]); } finally { running.delete(job.id); }
    },
    drop,
    failed: () => failed,
    subscribe(f: () => void) { on.add(f); return () => { on.delete(f); }; },
  };
}
