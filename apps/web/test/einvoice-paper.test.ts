// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 08:51 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-GK — nút hoá đơn của phiếu trả theo trạng thái, danh sách email.
import { describe, expect, it } from 'vitest';
import { cleanEmails, returnTaxView } from '../src/model/einvoice/api';
import { saleT } from '../src/i18n/sale';

describe('P5-HDDT-GK mô hình', () => {
  it('nút của phiếu trả: chưa gửi, đang gửi, lỗi thì gửi lại, xong thì ghi số; không gửi được thì nói lý do', () => {
    const t = saleT('vi'), nut = (state: Parameters<typeof returnTaxView>[0]['state']) => t(`ei_rt.${returnTaxView({ state })}`, { no: 'GL1' });
    expect((['none', 'queued', 'issued', 'issue_error', 'cqt_error', 'done', 'waiting', 'no_original', 'not_required'] as const).map(nut)).toEqual(['Gửi hoá đơn điều chỉnh', 'Đang gửi hoá đơn điều chỉnh', 'Đang gửi hoá đơn điều chỉnh', 'Gửi lại hoá đơn điều chỉnh', 'Gửi lại hoá đơn điều chỉnh', 'Đã lên thuế · GL1', 'Chờ hoá đơn đơn gốc', 'Đơn gốc chưa xuất hoá đơn', 'Không cần điều chỉnh hoá đơn']);
  });
  it('email: bỏ trống, bỏ trùng, chỉ ra địa chỉ sai', () => {
    expect(cleanEmails([' a@b.vn', '', 'a@b.vn', 'c@d.vn'])).toEqual({ emails: ['a@b.vn', 'c@d.vn'], bad: [], problem: null });
    expect(cleanEmails(['', '  '])).toMatchObject({ problem: 'ei_mail_empty' });
    expect(cleanEmails(['a@b.vn', 'sai', 'x@y'])).toMatchObject({ bad: ['sai', 'x@y'], problem: 'ei_mail_bad' });
  });
});
