// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 08:28 PM Johnny Chu - Chu Hoàng Anh] L1-TRA-CUU — luật gõ và câu báo của màn Tra cứu lịch sử toàn quốc (open-pos@104b3075:react/src/features/customers/lookup.test.ts).
import { describe, expect, it } from 'vitest';
import { saleT } from '../src/i18n/sale';
import { notFound, parseLookup } from '../src/model/customers/lookup';

const t = saleT('vi');
const said = (raw: string) => { const q = parseLookup(raw), s = q.kind === 'invalid' ? q.said : notFound(q); return t(s.key, { q: s.q ?? '' }); };

describe('L1-TRA-CUU câu tra', () => {
  it('số thì bỏ dấu ngăn và +84, cần ít nhất 3 số; tên không dấu cần ít nhất 3 chữ, không kể khoảng trắng', () => {
    expect(parseLookup(' 9255 ')).toEqual({ kind: 'phone', q: '9255' });
    expect(parseLookup('+84 977.889-255')).toEqual({ kind: 'phone', q: '0977889255' });
    expect(parseLookup('  Thuỷ Tiên ')).toEqual({ kind: 'name', q: 'Thuỷ Tiên' });
    expect(parseLookup('bé ú')).toEqual({ kind: 'name', q: 'bé ú' });
    expect(said('')).toBe('Nhập số điện thoại hoặc tên khách rồi bấm Tra cứu.');
    expect(said('12')).toBe('Gõ ít nhất 3 số của SĐT.');
    expect(said('é  ú')).toBe('Tên khách gõ tối thiểu 3 ký tự.');
  });
  it('không có khách: câu báo theo SĐT đủ số, một phần số, hoặc tên', () => {
    expect(said('0977 889 255')).toBe('Không có khách nào dùng SĐT 0977889255.');
    expect(said('9255')).toBe('Không có khách nào có SĐT chứa 9255.');
    expect(said('Thuỷ Tiên')).toBe('Không có khách nào tên khớp "Thuỷ Tiên".');
  });
});
