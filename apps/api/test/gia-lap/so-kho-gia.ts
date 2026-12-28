// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 06:42 PM Johnny Chu - Chu Hoàng Anh] L4-TON-Z — sổ kho của Kế toán GIẢ, tính từ chính chứng từ Kiot đã gửi tới: tồn tổng và phần Z của từng mã. Đối chứng độc lập với cách tính của Kiot.
//   Khuôn trả lời và cách tách: open-ketoan@e387cf7f4:modules/pos/api/actions/stock-get.ts:21, domain/stock.ts:22-25; dòng ở extra.zLines là hàng không hoá đơn.
import type { FakeKetoan } from './ke-toan-gia.js';

interface Doc { docType: string; direction?: string; lines?: { lineKey: string; sku: string; qty: number; warehouseCode?: string }[]; extra?: { zLines?: string[] } }
export class SoKhoGia {
  /** Tồn có sẵn ở Kế toán (mua vào, đầu kỳ), không do Kiot gửi. */
  readonly dau = new Map<string, { tong: number; z: number }>();
  /** Kho quà khai ở Kế toán; trống = chưa khai. */
  khoQua = '';
  hoi = 0;
  constructor(private readonly fake: FakeKetoan) { fake.stock = (q) => { this.hoi++; return this.tra(q); }; }
  /** Thêm hàng ở Kế toán; z = phần không hoá đơn. */
  nhap(sku: string, tong: number, z = 0, kho = ''): void { const k = `${kho}|${sku}`, x = this.dau.get(k) ?? { tong: 0, z: 0 }; this.dau.set(k, { tong: x.tong + tong, z: x.z + z }); }
  ton(sku: string, kho = ''): { total: number; z: number; available: number } {
    let { tong, z } = this.dau.get(`${kho}|${sku}`) ?? { tong: 0, z: 0 };
    for (const [key, row] of this.fake.docs) {
      if (row.status !== 'posted' && !row.cancelRequested) continue;
      const doc = JSON.parse([...this.fake.bodies.get(`${key}@${row.version}`)!].at(-1)!) as Doc, dau = doc.docType === 'sale' || (doc.docType === 'stock_adjustment' && doc.direction === 'decrease') ? -1 : 1;
      if (!['sale', 'sale_return', 'stock_adjustment'].includes(doc.docType)) continue;
      for (const l of doc.lines ?? []) {
        if (l.sku !== sku || (this.khoQua !== '' && l.warehouseCode === this.khoQua) !== (kho !== '')) continue;
        tong += dau * l.qty; if (doc.extra?.zLines?.includes(l.lineKey)) z += dau * l.qty;
      }
    }
    const r = (n: number) => Math.round(n * 1e4) / 1e4, zz = Math.max(r(z), 0);
    return { total: r(tong), z: zz, available: r(tong - zz) };
  }
  private tra(q: URLSearchParams): Record<string, unknown>[] {
    const kho = q.get('scope') === 'gift' ? this.khoQua : '';
    return (q.get('skus') ?? '').split(',').filter(Boolean).map((sku) => ({ sku, held: 0, ...this.ton(sku, kho) }));
  }
}
