// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 01:51 PM Johnny Chu - Chu Hoàng Anh] L1-TRA — E2E hoàn hàng trên API + PostgreSQL thật: hoàn từng phần rồi hoàn nốt, quà trả theo, gửi lại không thành hai phiếu, quá hạn phải có lý do duyệt, danh sách phiếu.
import { expect, test, type Page } from '@playwright/test';
import { query } from './csdl';
import { HANG, client, dialog, itemId, open } from './mau';

const QL = 'quan-ly@vi-du.test';
const submit = (p: Page) => dialog(p).getByRole('button', { name: 'Xác nhận hoàn' });
const qty = (p: Page, name: string) => dialog(p).getByLabel(`Hoàn ${name}`);
const line = (p: Page, name: string) => p.getByTestId('return').locator('tbody tr').filter({ hasText: name });
const close = (p: Page) => dialog(p).getByRole('button', { name: 'Đóng' }).last().click();
const returnsOf = (saleNo: string) => query(`SELECT r.return_no, r.total::int AS total, r.refund_method AS by, r.reason, r.note, r.late, r.approval_note, q.code AS quay,
  (SELECT json_agg(json_build_array(l.unit_qty::float, l.gross::int, l.is_gift) ORDER BY l.id) FROM kiot_return_line l WHERE l.return_id = r.id) AS lines
  FROM kiot_return r JOIN kiot_sale s ON s.id = r.sale_id JOIN kiot_quay q ON q.id = r.quay_id WHERE s.sale_no = $1 ORDER BY r.id`, [saleNo]);

test('từ chi tiết đơn: thiếu số lượng, thiếu lý do thì báo; hoàn 1 rồi hoàn nốt đúng số còn lại, quà trả theo, hình thức và ghi chú vào phiếu', async ({ page, request }) => {
  const post = await client(request);
  const [khan, ta] = await Promise.all([HANG.khan, HANG.ta].map((x) => itemId(x.sku)));
  const sale = await post('/api/v1/kiot/ban-hang', { quay: 'TRAHANG', lines: [{ line_key: 'a', item_id: khan, unit: 'Gói', qty: '3', discount_gross: '5000', manual_reason: 'khách quen' },
    { line_key: 'q', item_id: ta, unit: 'Gói', qty: '1', is_gift: true, manual_reason: 'khách quen' }], payments: [{ method: 'TM', amount: '100000' }] });
  await open(page, 'TRAHANG', QL);
  await page.goto(`/#/don-hang/${encodeURIComponent(sale.sale_id!)}`);
  await dialog(page).getByRole('button', { name: 'Hoàn hàng' }).click();
  await expect(dialog(page)).toContainText(`Hoàn hàng đơn ${sale.sale_no}`);
  await expect(dialog(page)).toContainText('Khách lẻ · tổng đơn 100.000 · hạn đổi trả');
  await expect(dialog(page).getByLabel('Hoàn bằng')).toHaveValue('TM');
  await submit(page).click();
  await expect(dialog(page)).toContainText('Chọn số lượng cần hoàn.');
  await qty(page, HANG.khan.name).fill('1');
  await expect(page.getByTestId('return-refund')).toHaveText('33.333');
  await submit(page).click();
  await expect(dialog(page)).toContainText('Nhập lý do hoàn.');
  expect(await returnsOf(sale.sale_no!)).toEqual([]);
  await dialog(page).getByLabel('Lý do').fill('rách bao');
  await submit(page).click();
  await expect(page.getByTestId('return-total')).toHaveText('33.333');
  await close(page);

  await page.getByLabel('Mã đơn', { exact: true }).fill(sale.sale_no!.toLowerCase());
  await page.getByRole('button', { name: 'Hoàn / đổi' }).click();
  await expect(line(page, HANG.khan.name).locator('td').nth(2)).toHaveText('1');
  await qty(page, HANG.khan.name).fill('9');
  await qty(page, HANG.khan.name).blur();
  await expect(qty(page, HANG.khan.name)).toHaveValue('2');
  await expect(qty(page, HANG.ta.name)).toHaveValue('1');
  await expect(line(page, HANG.ta.name)).toContainText('quà trả theo');
  await expect(page.getByTestId('return-refund')).toHaveText('66.667');
  await dialog(page).getByLabel('Hoàn bằng').selectOption('CK');
  await dialog(page).getByLabel('Lý do').fill('không hợp');
  await dialog(page).getByLabel('Ghi chú').fill('chuyển lại trong ngày');
  await submit(page).click();
  await expect(page.getByTestId('return-total')).toHaveText('66.667');
  await close(page);
  expect(await returnsOf(sale.sale_no!)).toMatchObject([
    { total: 33333, by: 'TM', reason: 'rách bao', note: '', quay: 'TRAHANG', lines: [[1, 33333, false]] },
    { total: 66667, by: 'CK', reason: 'không hợp', note: 'chuyển lại trong ngày', lines: [[2, 66667, false], [1, 0, true]] },
  ]);
  await page.getByLabel('Mã đơn', { exact: true }).fill(sale.sale_no!);
  await page.keyboard.press('Enter');
  await expect(dialog(page)).toContainText('Đơn này đã hoàn hết hàng.');
  await expect(submit(page)).toBeDisabled();
});

test('phiếu hoàn đã ghi mà trả lời bị mất: bấm lại cùng khoá, vẫn một phiếu', async ({ page, request }) => {
  const post = await client(request);
  const sale = await post('/api/v1/kiot/ban-hang', { quay: 'TRAMAT', lines: [{ line_key: 'a', item_id: await itemId(HANG.khan.sku), unit: 'Gói', qty: '2' }], payments: [{ method: 'TM', amount: '70000' }] });
  let lost = 0;
  await page.route('**/api/v1/kiot/tra-hang', async (route) => {
    if (route.request().method() !== 'POST' || lost > 0) return route.continue();
    lost = (await route.fetch()).status();
    await route.abort('connectionreset');
  });
  await open(page, 'TRAMAT', QL);
  await page.goto(`/#/hoan-hang?don=${sale.sale_no}`);
  await qty(page, HANG.khan.name).fill('1');
  await dialog(page).getByLabel('Lý do').fill('mua nhầm');
  await submit(page).click();
  await expect(dialog(page)).toContainText('Mất kết nối');
  expect(lost).toBe(201);
  await submit(page).click();
  await expect(page.getByTestId('return-total')).toHaveText('35.000');
  expect(await returnsOf(sale.sale_no!)).toHaveLength(1);
});

test('quá hạn: quản lý phải ghi lý do duyệt; đơn huỷ không hoàn được; thu ngân không lập được phiếu hoàn', async ({ page, request }) => {
  const post = await client(request);
  const sell = async (payments: object[], rest = {}) => post('/api/v1/kiot/ban-hang', { quay: 'TRACHAM', lines: [{ line_key: 'a', item_id: await itemId(HANG.khan.sku), unit: 'Gói', qty: '1' }], payments, ...rest });
  const old = await sell([{ method: 'TM', amount: '35000' }]);
  await query(`UPDATE kiot_sale SET business_date = business_date - 10 WHERE sale_no = $1`, [old.sale_no]);
  const gone = await sell([{ method: 'QR', amount: '35000' }], { qr_wait: true });
  await post(`/api/v1/kiot/ban-hang/${encodeURIComponent(gone.sale_id!)}/huy`, {});

  await open(page, 'TRACHAM', QL);
  await page.goto(`/#/hoan-hang?don=${old.sale_no}`);
  await qty(page, HANG.khan.name).fill('1');
  await dialog(page).getByLabel('Lý do', { exact: true }).fill('hàng lỗi');
  await submit(page).click();
  await expect(dialog(page)).toContainText('Quá hạn đổi trả: ghi lý do duyệt.');
  await dialog(page).getByLabel('Quá hạn đổi trả, lý do duyệt').fill('chủ đồng ý');
  await submit(page).click();
  await expect(page.getByTestId('return-total')).toHaveText('35.000');
  expect(await returnsOf(old.sale_no!)).toMatchObject([{ late: true, approval_note: 'chủ đồng ý' }]);
  await close(page);
  await page.goto(`/#/hoan-hang?don=${gone.sale_no}`);
  await expect(dialog(page)).toContainText('Đơn đã huỷ, không hoàn hàng được.');
  await expect(submit(page)).toBeDisabled();
  await dialog(page).getByRole('button', { name: 'Huỷ' }).click();
  await page.goto('/#/hoan-hang?don=KHONG-CO');
  await expect(dialog(page)).toContainText('Không tìm thấy đơn này');
});
test('danh sách phiếu hoàn: lọc theo khoảng ngày, lọc cột, dòng cộng theo phiếu đang lọc, làm mới thấy phiếu vừa lập ở máy khác', async ({ page, request }) => {
  const post = await client(request);
  const id = await itemId(HANG.khan.sku);
  const back = async (n: string, reason: string, by: string) => {
    const s = await post('/api/v1/kiot/ban-hang', { quay: 'TRADS', lines: [{ line_key: 'a', item_id: id, unit: 'Gói', qty: '3' }], payments: [{ method: 'TM', amount: '105000' }] });
    return { ...(await post('/api/v1/kiot/tra-hang', { quay: 'TRADS', sale_no: s.sale_no, lines: [{ line_key: 'a', qty: n }], reason, refund_method: by })), sale: s.sale_no! };
  };
  const a = await back('1', 'lỗi chỉ', 'TM');
  await open(page, 'TRADS', 'lan@vi-du.test');
  await page.getByRole('link', { name: 'Hoàn hàng' }).click();
  const rows = page.locator('.ks-orders tbody tr');
  const col = (h: string) => page.locator('.bz-grid-filter input').nth(['STT', 'Mã hoàn', 'Đơn gốc', 'Quầy'].indexOf(h));
  await expect(rows.filter({ hasText: a.return_no! })).toContainText('lỗi chỉ');
  const b = await back('2', 'sai màu', 'CK');
  await expect(rows.filter({ hasText: b.return_no! })).toHaveCount(0);
  await page.getByRole('button', { name: 'Làm mới' }).click();
  await expect(rows.filter({ hasText: b.return_no! })).toContainText('Chuyển khoản');
  await expect(rows.filter({ hasText: b.return_no! })).toContainText(b.sale);
  await col('Quầy').fill('TRADS');
  await expect(rows).toHaveCount(2);
  await expect(page.getByTestId('returns-total')).toHaveText('105.000');
  await expect(page.locator('.ks-orders tfoot')).toContainText('2 phiếu');
  await expect(page.locator('.ks-orders tfoot td').nth(5)).toHaveText('2');
  await col('Mã hoàn').fill(b.return_no!);
  await expect(rows).toHaveCount(1);
  await expect(page.getByTestId('returns-total')).toHaveText('70.000');
  await col('Mã hoàn').fill('');
  const day = async (i: number, v: string) => { await page.locator('.ks-filters .bz-date input').nth(i).fill(v); await page.keyboard.press('Tab'); };
  const today = await page.locator('.ks-filters .bz-date input').nth(1).inputValue();
  await day(0, '15/01/2026');
  await expect(rows.filter({ hasText: a.return_no! })).toHaveCount(1);
  await day(1, '15/01/2026');
  await expect(page.locator('.ks-orders')).toContainText('Không có phiếu hoàn nào trong khoảng lọc.');
  await day(1, today);
  await expect(rows.filter({ hasText: b.return_no! })).toHaveCount(1);
  // thu ngân xem được phiếu nhưng không lập được
  await page.goto(`/#/hoan-hang?don=${a.sale}`);
  await expect(dialog(page)).toContainText('Tài khoản này không lập được phiếu hoàn, nhờ quản lý.');
  await expect(submit(page)).toBeDisabled();
});
test('từ lịch sử khách: đơn hoàn tất có Hoàn hàng, trả một phần rồi thì là Hoàn tiếp, trả hết hoặc đã huỷ thì không còn nút', async ({ page, request }) => {
  const post = await client(request);
  await post('/api/v1/catalog/partner', { code: 'KH-TRA', name: 'Chị Trả', phone: '0900000777', kind: 'customer' });
  const id = await itemId(HANG.khan.sku);
  const sell = (rest: object) => post('/api/v1/kiot/ban-hang', { quay: 'TRAKH', partner_code: 'KH-TRA', lines: [{ line_key: 'a', item_id: id, unit: 'Gói', qty: '2' }], ...rest });
  const sale = await sell({ payments: [{ method: 'TM', amount: '70000' }] });
  const gone = await sell({ payments: [{ method: 'QR', amount: '70000' }], qr_wait: true });
  await post(`/api/v1/kiot/ban-hang/${encodeURIComponent(gone.sale_id!)}/huy`, {});
  await open(page, 'TRAKH', QL);
  const history = async (no: string) => { await page.goto('/#/khach?ma=KH-TRA'); return page.getByRole('region', { name: 'Lịch sử đơn hàng · Chị Trả' }).locator('tbody tr').filter({ hasText: no }); };
  const back = async (button: string) => {
    await (await history(sale.sale_no!)).getByRole('button', { name: button, exact: true }).click();
    await qty(page, HANG.khan.name).fill('1');
    await dialog(page).getByLabel('Lý do').fill('đổi ý');
    await submit(page).click();
    await expect(page.getByTestId('return-total')).toHaveText('35.000');
    await close(page);
  };
  await expect(await history(gone.sale_no!)).toContainText('Đã huỷ');
  await expect((await history(gone.sale_no!)).getByRole('button')).toHaveCount(0);
  await back('Hoàn hàng');
  await back('Hoàn tiếp');
  await expect((await history(sale.sale_no!)).getByRole('button')).toHaveCount(0);
});

test('quà của chương trình: trả một phần hàng mua thì số quà phải trả theo tự điền theo tỉ lệ, máy chủ nhận đúng số đó', async ({ page, request }) => {
  const post = await client(request);
  const [ao, mu] = await Promise.all([HANG.ao, HANG.mu].map((x) => itemId(x.sku)));
  const km = await post('/api/v1/kiot/khuyen-mai', { code: 'TRAKM', name: 'Mua 2 tặng 1', kind: 'buy_get', active: true, allow_stack: false, rules: [{ type: 'buy_get', buy: [{ item_id: ao, qty: '2' }], gifts: [{ item_id: mu, qty: 1 }] }] });
  try {
    const lines = [{ line_key: 'a', item_id: ao, unit: 'Cái', qty: '4' }];
    const quote = (await post('/api/v1/kiot/ban-hang/bao-gia', { quay: 'TRAQUA', lines, promo: {} })) as unknown as { promo: { rows: { key: string }[] } };
    const sale = await post('/api/v1/kiot/ban-hang', { quay: 'TRAQUA', lines, payments: [{ method: 'TM', amount: '400000' }], promo: { selected: [quote.promo.rows[0]!.key] } });
    await open(page, 'TRAQUA', QL);
    await page.goto(`/#/hoan-hang?don=${sale.sale_no}`);
    await expect(line(page, HANG.mu.name)).toContainText('Quà');
    await qty(page, HANG.ao.name).fill('1');
    await expect(qty(page, HANG.mu.name)).toHaveValue('1');
    await qty(page, HANG.ao.name).fill('3');
    await expect(qty(page, HANG.mu.name)).toHaveValue('2');
    await qty(page, HANG.ao.name).fill('2');
    await expect(qty(page, HANG.mu.name)).toHaveValue('1');
    await dialog(page).getByLabel('Lý do').fill('chật');
    await submit(page).click();
    await expect(page.getByTestId('return-total')).toHaveText('200.000');
    expect(await returnsOf(sale.sale_no!)).toMatchObject([{ total: 200000, lines: [[2, 200000, false], [1, 0, true]] }]);
  } finally { await post(`/api/v1/kiot/khuyen-mai/${km.id}/luu-tru`, {}); }
});

test('gõ mã đơn rồi bấm "Hoàn / đổi" thì mở hộp hoàn của đúng đơn đó; mã không có thì báo, không mở nhầm', async ({ page, request }) => {
  const post = await client(request);
  const sale = await post('/api/v1/kiot/ban-hang', { quay: 'TRADS', lines: [{ line_key: 'a', item_id: await itemId(HANG.khan.sku), unit: 'Gói', qty: '1' }], payments: [{ method: 'TM', amount: '35000' }] });
  await open(page, 'TRADS', QL);
  await page.getByRole('link', { name: 'Hoàn hàng' }).click();
  const code = page.getByLabel('Mã đơn', { exact: true }), go = page.getByRole('button', { name: 'Hoàn / đổi' });
  await expect(go).toBeDisabled();
  await code.fill('HD-KHONG-CO');
  await go.click();
  await expect(dialog(page)).toContainText('HD-KHONG-CO');
  await expect(dialog(page).getByRole('alert')).toBeVisible();
  await expect(submit(page)).toHaveCount(0);
  await close(page);
  await code.fill(` ${sale.sale_no!.toLowerCase()} `);
  await go.click();
  await expect(dialog(page)).toContainText(`Hoàn hàng đơn ${sale.sale_no}`);
  await expect(line(page, HANG.khan.name)).toBeVisible();
  await expect(dialog(page).getByRole('button', { name: 'Đổi hàng' })).toBeVisible();
});
