// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 04:24 PM Johnny Chu - Chu Hoàng Anh] P4-3HT — sổ tiền của Kế toán giả: ai đang giữ mã khoản thu, tiền nằm ở hình thức nào.
//   Chép luật từ open-ketoan@11cc2b1e0:packages/kernel/src/modules/intake/collection.ts:57-98. Không chép: khoá đồng thời, chế độ nghiêm khi thiếu mã.
export interface MoneyDoc { docKey: string; docType: string; branchCode: string; methodCode?: string; direction?: 'in' | 'out'; collectionId?: string; totals: { total: number }; lines?: { invoiceDocKey?: string }[]; payments?: { methodCode: string; amount: number; collectionId?: string }[] }
interface Collection { id: string; direction: 'in' | 'out'; method: string; amount: number }
interface Holder extends Collection { doc: MoneyDoc }

const collectionsOf = (d: MoneyDoc): Collection[] => {
  if (d.docType === 'customer_payment') return d.collectionId ? [{ id: d.collectionId, direction: d.direction ?? 'in', method: d.methodCode!, amount: d.totals.total }] : [];
  if (d.docType !== 'sale' && d.docType !== 'sale_return') return [];
  return (d.payments ?? []).filter((p) => p.collectionId && p.amount !== 0 && p.methodCode !== 'CONGNO').map((p) => ({ id: p.collectionId!, direction: d.docType === 'sale' ? 'in' : 'out', method: p.methodCode, amount: Math.abs(p.amount) }));
};

export class FakeMoneyLedger {
  private holders = new Map<string, Holder>();
  private posted = new Map<string, { doc: MoneyDoc; skipped: Set<string> }>();
  constructor(private readonly isLive: (docKey: string) => boolean) {}

  /** Định khoản: '' = ghi được; mã IN-BIZ = giữ chờ, không đổi gì trong sổ. */
  post(d: MoneyDoc): '' | 'IN-BIZ-008' | 'IN-BIZ-009' {
    const next = new Map([...this.holders].filter(([, h]) => h.doc.docKey !== d.docKey)), skipped = new Set<string>(); // nhả mã cũ của chính chứng từ (collection.ts:77)
    const mine = collectionsOf(d);
    if (new Set(mine.map((c) => c.direction + c.id)).size !== mine.length) return 'IN-BIZ-009';
    for (const c of mine) {
      const key = `${c.direction}|${c.id}`, h = next.get(key);
      if (!h || !this.isLive(h.doc.docKey)) { next.set(key, { ...c, doc: d }); continue; }
      if (h.doc.branchCode !== d.branchCode || h.method !== c.method || h.amount !== c.amount) return 'IN-BIZ-009';
      if (d.docType === 'customer_payment') return 'IN-BIZ-008';
      const keys = (h.doc.lines ?? []).map((l) => l.invoiceDocKey).filter(Boolean);
      if (h.doc.docType !== 'customer_payment' || (keys.length > 0 && !keys.includes(d.docKey))) return 'IN-BIZ-009';
      skipped.add(c.id);
    }
    this.holders = next;
    this.posted.set(d.docKey, { doc: d, skipped });
    return '';
  }

  /** Tiền thu theo hình thức của các chứng từ còn bút toán. */
  received(only?: readonly string[]): Record<string, number> {
    const out: Record<string, number> = {};
    for (const [key, { doc, skipped }] of this.posted) {
      if (!this.isLive(key) || (only && !only.some((o) => key.startsWith(o)))) continue;
      const sign = doc.docType === 'sale_return' || doc.direction === 'out' ? -1 : 1;
      const lines = doc.docType === 'customer_payment' ? [{ methodCode: doc.methodCode!, amount: doc.totals.total }] : (doc.payments ?? []).filter((p) => !p.collectionId || !skipped.has(p.collectionId));
      for (const p of lines) if (p.methodCode !== 'CONGNO') out[p.methodCode] = (out[p.methodCode] ?? 0) + sign * Math.abs(p.amount);
    }
    return out;
  }
  clear(): void { this.holders.clear(); this.posted.clear(); }
}
