// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:54 AM Johnny Chu - Chu Hoàng Anh] L1-BILL — VIEW xem trước bill: cùng HTML + CSS với bản in nên xem thế nào in ra thế đó. Chữ đã thoát ký tự ở renderBill.
import type { BillModel } from '../../model/print/bill';
import { BILL_CSS, renderBill } from '../../model/print/bill-html';

export function BillPreview({ bill }: { bill: BillModel }) {
  return (
    <div className="ks-bill" data-testid="bill-preview">
      <style>{BILL_CSS}</style>
      <div dangerouslySetInnerHTML={{ __html: renderBill(bill) }} />
    </div>
  );
}
