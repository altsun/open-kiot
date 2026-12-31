// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-31 10:33 PM Johnny Chu - Chu Hoàng Anh] P-OFF-DUYET-MAN — CONTROLLER: người chỉ duyệt đơn, không bán (vai kiot_ke_toan) mở máy bán thì vào thẳng màn duyệt, không dừng ở bước chọn quầy. Chỉ đưa đi một lần sau khi đăng nhập; tự bấm mục khác thì ở lại màn đó.
import { useEffect } from 'react';
import type { KeyedCall } from '../../model/http';
import { REVIEW_HASH, reviewOnly } from '../../model/offline-review/api';
import { isHomeHash, isSaleHash } from '../../model/route';
import { saleApi, type Identity } from '../../model/sale/api';

const atSale = () => isHomeHash(location.hash) || isSaleHash(location.hash);
export function useReviewLanding(call: KeyedCall, known?: Identity): void {
  useEffect(() => {
    if (!atSale()) return;
    let off = false;
    Promise.resolve(known ?? saleApi(call).me()).then((i) => { if (!off && atSale() && reviewOnly(i.permissions)) location.replace(REVIEW_HASH); }, () => { /* nuot-loi: màn bán tự báo lỗi đọc người đăng nhập */ });
    return () => { off = true; };
  }, [call, known]);
}
