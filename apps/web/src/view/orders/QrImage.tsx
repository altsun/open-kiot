// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 10:14 PM Johnny Chu - Chu Hoàng Anh] L2-QR-GD — VIEW mã VietQR của đơn: vẽ ma trận bằng SVG ngay trên máy, không gọi dịch vụ ngoài. Nền luôn trắng, viền bốn ô để máy quét đọc được cả ở giao diện tối.
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { qrMatrix } from '@open-kiot/retail-kernel';
import type { QrCode } from '../../model/orders/api';

export function QrImage({ code, t }: { code: QrCode; t: ShellT }) {
  const m = qrMatrix(code.payload), n = m.length + 8, d = m.flatMap((row, y) => row.flatMap((on, x) => (on ? [`M${x + 4} ${y + 4}h1v1h-1z`] : []))).join('');
  return (
    <figure className="ks-qr-image">
      <svg viewBox={`0 0 ${n} ${n}`} width="260" height="260" role="img" aria-label={t('qr_image', { no: code.sale_no })} data-payload={code.payload} shapeRendering="crispEdges"><rect width={n} height={n} fill="#fff" /><path d={d} fill="#000" /></svg>
      <figcaption>{code.account.bank_name} · <b data-testid="qr-account">{code.account.account_number}</b><br />{code.account.account_holder}</figcaption>
    </figure>
  );
}
