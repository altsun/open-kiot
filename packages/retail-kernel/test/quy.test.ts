// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// [2026-12-27 11:06 AM Johnny Chu - Chu Hoàng Anh] L4-QUY — vector sổ quỹ két (open-pos@104b3075 class-tgs-pos-cash-fund-service.php add_entry:299, balance_before:718, daily_book:790, fund_status:874; react/src/features/quy/quy.ts:42).
// [2026-12-27 11:20 AM Johnny Chu - Chu Hoàng Anh] L4-QUY — bỏ ca "chưa mở sổ" (open-pos chốt ngày mở sổ ngay lần xem đầu) và ca quá 366 ngày (open-pos không giới hạn); thêm phiếu chuyển tiền, khoảng xem, đối chiếu ngẫu nhiên với daily_book.
import { describe, expect, it } from 'vitest';
import { cashBook, checkFundEntry, fundRange, fundStatus, FundRuleError, FUND_ENTRY_TYPES } from '../src/index.js';
import { checkCashTransfer, defaultTransferNote, transferShift } from '../src/quy.js';

const code = (f: () => unknown) => { try { f(); } catch (e) { return e instanceof FundRuleError ? e.code : String(e); } return 'NONE'; };

describe('L4-QUY ghi tay vào sổ quỹ', () => {
  it('năm loại khoản đúng chiều của open-pos', () => {
    expect(Object.fromEntries(Object.entries(FUND_ENTRY_TYPES).map(([k, v]) => [k, v.direction])))
      .toEqual({ company_float: 'in', opening_cash: 'in', other_in: 'in', bank_deposit: 'out', other_out: 'out' });
  });
  it('số tiền > 0, chia hết 1.000, không ngày tương lai, loại phải có trong danh mục', () => {
    const ok = { type: 'other_in', amount: '1500000', date: '2026-12-20', today: '2026-12-27' };
    expect(checkFundEntry(ok)).toBe('1500000');
    expect(code(() => checkFundEntry({ ...ok, amount: '0' }))).toBe('AMOUNT_INVALID');
    expect(code(() => checkFundEntry({ ...ok, amount: '1500500' }))).toBe('AMOUNT_STEP');
    expect(code(() => checkFundEntry({ ...ok, amount: '1.5' }))).toBe('AMOUNT_INVALID');
    expect(code(() => checkFundEntry({ ...ok, date: '2026-12-28' }))).toBe('FUTURE_DATE');
    expect(code(() => checkFundEntry({ ...ok, type: 'luong' }))).toBe('ENTRY_TYPE_INVALID');
  });
});

describe('L4-QUY sổ theo ngày', () => {
  const base = {
    openDate: '2026-12-20',
    manual: [
      { date: '2026-12-01', type: 'company_float' as const, amount: '2000000' }, // trước ngày mở sổ: vẫn tính
      { date: '2026-12-21', type: 'bank_deposit' as const, amount: '1000000' },
      { date: '2026-12-22', type: 'other_out' as const, amount: '200000' },
    ],
    sales: { '2026-12-19': '9000000', '2026-12-20': '500000', '2026-12-22': '300000' }, // 19/12 trước mở sổ: bỏ
    refunds: { '2026-12-22': '100000' },
    vouchers: {},
  };
  it('tồn đầu = ghi tay từ đầu + tự động từ ngày mở sổ; từng ngày đầu → phát sinh → cuối; bỏ ngày trống; mới nhất trước', () => {
    const b = cashBook({ ...base, from: '2026-12-20', to: '2026-12-23' });
    expect(b.opening).toBe('2000000');
    expect(b.closing).toBe('1500000');
    expect(b.rows).toEqual([
      { date: '2026-12-22', opening: '1500000', cash_sale: '300000', manual_in: '0', cash_refund: '100000', deposit: '0', manual_out: '200000', closing: '1500000' },
      { date: '2026-12-21', opening: '2500000', cash_sale: '0', manual_in: '0', cash_refund: '0', deposit: '1000000', manual_out: '0', closing: '1500000' },
      { date: '2026-12-20', opening: '2000000', cash_sale: '500000', manual_in: '0', cash_refund: '0', deposit: '0', manual_out: '0', closing: '2500000' },
    ]);
  });
  it('xem khoảng sau: tồn đầu gồm mọi phát sinh trước đó, khớp tồn cuối của khoảng trước', () => {
    expect(cashBook({ ...base, from: '2026-12-23', to: '2026-12-23' })).toEqual({ opening: '1500000', closing: '1500000', rows: [] });
  });
  it('phiếu chuyển tiền rút két vào cột nộp ngân hàng, cùng cột với khoản nộp ghi tay; phiếu trước ngày mở sổ bỏ', () => {
    const b = cashBook({ ...base, vouchers: { '2026-12-19': '700000', '2026-12-21': '300000' }, from: '2026-12-21', to: '2026-12-21' });
    expect(b.rows).toEqual([{ date: '2026-12-21', opening: '2500000', cash_sale: '0', manual_in: '0', cash_refund: '0', deposit: '1300000', manual_out: '0', closing: '1200000' }]);
  });
  it('khoảng xem (get_state:925): rỗng ⇒ 30 ngày tới hôm nay; quá hôm nay ⇒ hôm nay; ngược ⇒ kéo "từ" về "đến"; dài hơn một năm vẫn xem', () => {
    const t = '2026-12-27';
    expect(fundRange(undefined, undefined, t)).toEqual({ from: '2026-11-28', to: t });
    expect(fundRange('2026-12-01', '2027-01-05', t)).toEqual({ from: '2026-12-01', to: t });
    expect(fundRange('2026-12-23', '2026-12-20', t)).toEqual({ from: '2026-12-20', to: '2026-12-20' });
    expect(cashBook({ ...base, from: '2024-01-01', to: '2026-12-23' }).closing).toBe('1500000');
    expect(code(() => fundRange('2026-02-30', undefined, t))).toBe('DATE_INVALID');
    expect(code(() => cashBook({ ...base, from: '2026-12-23', to: '2026-12-20' }))).toBe('RANGE_INVALID');
  });

  // Chép thuật toán open-pos (balance_before:718, daily_book:790) làm bản đối chứng, chạy trên số nguyên đồng.
  it('200 sổ ngẫu nhiên: từng dòng và tồn đầu khớp daily_book / balance_before của open-pos', () => {
    let seed = 20261227;
    const rnd = (n: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
    const ngay = (i: number) => new Date(Date.UTC(2026, 11, 1) + i * 86_400_000).toISOString().slice(0, 10);
    const types = Object.keys(FUND_ENTRY_TYPES) as (keyof typeof FUND_ENTRY_TYPES)[];
    const daily = () => Object.fromEntries(Array.from({ length: rnd(6) }, () => [ngay(rnd(20)), String((1 + rnd(900)) * 1000)]));
    for (let n = 0; n < 200; n++) {
      const manual = Array.from({ length: rnd(8) }, () => ({ date: ngay(rnd(20)), type: types[rnd(5)]!, amount: String((1 + rnd(900)) * 1000) }));
      const [sales, refunds, vouchers] = [daily(), daily(), daily()];
      const openDate = ngay(rnd(20)), f = rnd(20), t = f + rnd(20 - f), from = ngay(f), to = ngay(t);
      const auto = (m: Record<string, string>, tu: string, den: string) => Object.entries(m).filter(([d]) => d >= tu && d <= den).reduce((s, [, v]) => s + Number(v), 0);
      const tay = (tu: string, den: string, ok: (e: (typeof manual)[number]) => boolean) => manual.filter((e) => e.date >= tu && e.date <= den && ok(e)).reduce((s, e) => s + Number(e.amount), 0);
      const vao = (e: { type: keyof typeof FUND_ENTRY_TYPES }) => FUND_ENTRY_TYPES[e.type].direction === 'in';
      const truoc = f === 0 ? '2026-11-30' : ngay(f - 1);
      let bal = tay('2000-01-01', truoc, vao) - tay('2000-01-01', truoc, (e) => !vao(e));
      if (truoc >= openDate) bal += auto(sales, openDate, truoc) - auto(refunds, openDate, truoc) - auto(vouchers, openDate, truoc);
      const opening = bal, tu = from > openDate ? from : openDate, rows = [];
      for (let i = f; i <= t; i++) {
        const d = ngay(i), so = (m: Record<string, string>) => (d >= tu ? auto(m, d, d) : 0), start = bal;
        const x = { sale: so(sales), inn: tay(d, d, vao), refund: so(refunds), dep: so(vouchers) + tay(d, d, (e) => e.type === 'bank_deposit'), out: tay(d, d, (e) => e.type === 'other_out') };
        bal = start + x.sale + x.inn - x.refund - x.dep - x.out;
        if (x.sale + x.inn + x.refund + x.dep + x.out > 0) {
          rows.push({ date: d, opening: String(start), cash_sale: String(x.sale), manual_in: String(x.inn), cash_refund: String(x.refund), deposit: String(x.dep), manual_out: String(x.out), closing: String(bal) });
        }
      }
      expect(cashBook({ from, to, openDate, manual, sales, refunds, vouchers })).toEqual({ opening: String(opening), closing: String(bal), rows: rows.reverse() });
    }
  });
});

describe('L4-QUY tình trạng quỹ', () => {
  const s = { alertAmount: '20000000', alertDays: 3, lastDeposit: '2026-12-25', today: '2026-12-27' };
  it('âm ⇒ negative; ≥ mốc tiền ⇒ too_much; ≥ số ngày chưa nộp ⇒ stale; còn lại good', () => {
    expect(fundStatus({ ...s, balance: '-1000' }).code).toBe('negative');
    expect(fundStatus({ ...s, balance: '20000000' }).code).toBe('too_much');
    expect(fundStatus({ ...s, balance: '100000', lastDeposit: '2026-12-24' })).toEqual({ code: 'stale', days: 3, tone: 'warning', label: 'Đã 3 ngày chưa nộp ngân hàng',
      note: 'Lần nộp gần nhất: 24/12/2026. Nên đi nộp để tiền không dồn trong két.' });
    expect(fundStatus({ ...s, balance: '100000' }).code).toBe('good');
    expect(fundStatus({ ...s, balance: '100000', lastDeposit: null }).code).toBe('good');
  });
});

// [2026-12-27 11:40 AM Johnny Chu - Chu Hoàng Anh] L4-CHUYEN-TIEN — nguồn: open-pos@104b3075 react/src/features/quy/{quy.ts:108,116; ketoanQuy.ts:52,176}
describe('phiếu chuyển tiền', () => {
  it('tiền mặt nhận từ chi nhánh khác vào cột thu tay, chỉ từ ngày mở sổ', () => {
    const b = cashBook({ from: '2026-12-01', to: '2026-12-05', openDate: '2026-12-02', manual: [], sales: {}, refunds: {}, vouchers: { '2026-12-03': '40' }, received: { '2026-12-01': '7', '2026-12-03': '100' } });
    expect(b.rows).toEqual([{ date: '2026-12-03', opening: '0', cash_sale: '0', manual_in: '100', cash_refund: '0', deposit: '40', manual_out: '0', closing: '60' }]);
  });
  it('ca theo giờ: trước 14h ca 1, từ 14h ca 2; diễn giải mặc định', () => {
    expect([0, 13, 14, 23].map(transferShift)).toEqual(['Ca 1', 'Ca 1', 'Ca 2', 'Ca 2']);
    expect(defaultTransferNote({ code: 'CN1', name: 'Cửa hàng Một' }, '2026-12-07')).toBe('CN1 Cửa hàng Một nộp tiền doanh số ngày 07/12/2026');
  });
  it('phải có hai chi nhánh khác nhau, số tiền nguyên > 0, không áp bước 1.000', () => {
    const bad = (t: Partial<{ from: string; to: string; amount: string }>) => { try { return checkCashTransfer({ from: 'A', to: 'B', amount: '1', ...t }); } catch (e) { return (e as { code: string }).code; } };
    expect([bad({ from: '' }), bad({ to: '' }), bad({ to: 'a' }), bad({ amount: '0' }), bad({ amount: '-5' }), bad({ amount: '1.5' }), bad({ amount: '' })])
      .toEqual(['FROM_REQUIRED', 'TO_REQUIRED', 'SAME_BRANCH', 'AMOUNT_INVALID', 'AMOUNT_INVALID', 'AMOUNT_INVALID', 'AMOUNT_INVALID']);
    expect(checkCashTransfer({ from: 'A', to: 'B', amount: '000500500' })).toBe('500500');
  });
});
