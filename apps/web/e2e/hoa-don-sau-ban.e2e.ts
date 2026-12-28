// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:59 PM Johnny Chu - Chu Hoàng Anh] L1-HOA-DON — E2E hoá đơn điện tử ngay sau thanh toán và ở chi tiết đơn, trên API + PostgreSQL thật. Nhà cung cấp hoá đơn là GIẢ LẬP.
import { expect, test, type Page } from '@playwright/test';
import { query, salesOf } from './csdl';
import { HANG, confirm, dialog, open, receipt, scan, spyPrint } from './mau';

const noi = (issuer: string) => query(`UPDATE tenants SET settings = jsonb_set(settings, '{kiot,einvoice_issuer}', to_jsonb($1::text)) WHERE code = 'e2e'`, [issuer]);
const hop = (p: Page) => p.getByTestId('einvoice');
const nut = (p: Page, name: string) => dialog(p).getByRole('button', { name, exact: true });
const vat = (p: Page) => p.getByTestId('receipt-einvoice');
const thu = async (p: Page) => { await p.keyboard.press('F7'); await expect(confirm(p)).toBeEnabled(); await p.keyboard.press('Enter'); };
test.beforeEach(() => noi('none')); // ca trước bị dừng giữa chừng thì ca này vẫn bắt đầu đúng
test.afterEach(() => noi('none'));

test('Kiot phát hành: thu tiền xong tự mở hộp hoá đơn; gửi thì in bill ngay và chạy ngầm; người mua sai thì tự mở lại để sửa; chi tiết đơn ghi đã lên thuế', async ({ page }) => {
  await noi('kiot');
  const printed = await spyPrint(page);
  await open(page, 'VATTU');
  await scan(page, HANG.ao.barcode);
  await thu(page);
  await expect(hop(page)).toHaveAttribute('data-state', 'none');
  await expect(receipt(page)).toHaveCount(0);
  await hop(page).getByLabel('Mã số thuế / căn cước').fill('0000000000');
  await hop(page).getByLabel('Tên người mua').fill('Công ty Mẫu');
  await hop(page).getByLabel('Địa chỉ').fill('1 phố Mẫu');
  // [2026-12-28 02:29 AM Johnny Chu - Chu Hoàng Anh] DP — giữ câu trả lời tới khi thấy màn kết quả: nhà cung cấp giả lập từ chối nhanh thì hộp hoá đơn mở lại trước khi kịp nhìn
  let tha = () => undefined as void;
  const cho = new Promise<void>((r) => { tha = r; });
  await page.route(HOI, async (r) => { await cho; await r.continue(); });
  await nut(page, 'Gửi thuế & in bill').click();
  await expect.poll(() => printed.length).toBe(1);
  await expect(receipt(page)).toBeVisible();
  tha();
  await expect(hop(page)).toBeVisible({ timeout: 15_000 }); // nhà cung cấp từ chối người mua
  await expect(hop(page)).toContainText('Thông tin người mua hoặc mã số thuế chưa đúng');
  await hop(page).getByLabel('Mã số thuế / căn cước').fill('0101243150');
  await nut(page, 'Gửi thuế').click();
  await expect(vat(page)).toContainText('Thành công · ', { timeout: 15_000 });
  await expect(vat(page)).toContainText('GIALAP');
  expect(printed).toHaveLength(1); // sửa rồi gửi lại không in lần nữa
  const [sale] = await salesOf('VATTU');
  await page.keyboard.press('Enter');
  await page.getByRole('link', { name: 'Đơn hàng' }).click();
  await page.getByText(String(sale!.sale_no), { exact: true }).click();
  await expect(dialog(page)).toContainText(/Đã lên thuế · .*GIALAP/);
  await dialog(page).getByRole('button', { name: 'Xem hoá đơn' }).click();
  await expect(hop(page)).toHaveAttribute('data-state', 'done');
  await page.keyboard.press('Escape'); // chỉ hộp trên cùng đóng
  await expect(hop(page)).toHaveCount(0);
  await expect(page.getByTestId('order-detail')).toBeVisible();
  await page.getByRole('button', { name: 'PDF hoá đơn', exact: true }).click(); // [2026-12-28 09:11 AM Johnny Chu - Chu Hoàng Anh] L3-HDDT-NOT
  await expect(dialog(page).locator('iframe')).toHaveAttribute('src', /^blob:/, { timeout: 15_000 });
  await expect(dialog(page).locator('iframe')).toHaveAttribute('title', /^hoa-don-GIALAP\d+\.pdf$/);
  await page.keyboard.press('Escape');
  await expect(dialog(page).locator('iframe')).toHaveCount(0);
});

const quaHop = async (p: Page) => { // thu tiền xong hộp hiện, chưa bán đơn mới được
  await scan(p, HANG.ao.barcode);
  await thu(p);
  await expect(nut(p, 'Gửi thuế & in bill')).toBeVisible();
};
const HOI = '**/api/v1/kiot/hoa-don/don/*', GUI = '**/phat-hanh';

test('không bỏ qua được hộp ngay sau thu tiền: Esc, bấm ra ngoài, giữ Enter; người mua sai thì ở lại; lúc sau mở lại bằng nút Hoá đơn VAT thì đóng được', async ({ page }) => {
  await noi('kiot');
  const printed = await spyPrint(page);
  await open(page, 'VATMO');
  await scan(page, HANG.ao.barcode);
  await page.keyboard.press('F7');
  await expect(confirm(page)).toBeEnabled();
  await page.keyboard.down('Enter');
  await hop(page).getByLabel('Tên người mua').focus();
  for (let i = 0; i < 3; i++) await page.keyboard.down('Enter'); // vẫn giữ phím Enter của hộp tiền
  await page.keyboard.up('Enter');
  await expect(hop(page)).toHaveAttribute('data-state', 'none');
  await page.keyboard.press('Escape');
  await page.mouse.click(5, 300);
  await expect(nut(page, 'Gửi thuế & in bill')).toBeVisible();
  await expect(nut(page, 'Đóng')).toBeDisabled();
  await hop(page).getByLabel('Tên người mua').fill('pp'); // phím P trong ô không được in bill
  await hop(page).getByLabel('Mã số thuế / căn cước').fill('0101243150');
  await nut(page, 'Gửi thuế & in bill').click();
  await expect(hop(page).getByRole('alert')).toContainText('phải');
  await expect(nut(page, 'In bill & đóng')).toHaveCount(0);
  expect(printed).toHaveLength(0);
  await hop(page).getByLabel('Mã số thuế / căn cước').fill('');
  await hop(page).getByLabel('Tên người mua').fill('Chị Mẫu');
  await page.waitForTimeout(500); // hộp bỏ qua Enter trong nửa giây đầu
  await page.keyboard.press('Enter');
  await expect(receipt(page)).toBeVisible();
  await expect.poll(() => printed.length).toBe(1);
  await expect(vat(page)).toContainText('Thành công · ', { timeout: 15_000 });
  await nut(page, 'Hoá đơn VAT').click();
  await expect(hop(page)).toHaveAttribute('data-state', 'done');
  await nut(page, 'Đóng').last().click();
  await expect(receipt(page)).toBeVisible();
  expect(printed).toHaveLength(1);
});

test('máy chủ lỗi 500, mất mạng hoặc treo quá 5 giây: thu ngân luôn có lối ra, bill in đúng một bản, màn kết quả nhắc gửi lại', async ({ page }) => {
  await noi('kiot');
  const printed = await spyPrint(page);
  await open(page, 'VATLOI');
  await page.route(HOI, (r) => r.fulfill({ status: 500, body: '{}' }));
  await scan(page, HANG.ao.barcode);
  await thu(page);
  await expect(nut(page, 'In bill & đóng')).toBeFocused(); // không đọc được hoá đơn
  await page.unroute(HOI);
  await nut(page, 'Thử lại').click();
  await expect(nut(page, 'Gửi thuế & in bill')).toBeVisible();
  await page.route(GUI, (r) => r.abort());
  await nut(page, 'Gửi thuế & in bill').click();
  await expect(dialog(page)).toContainText('Chưa gửi thuế được do lỗi kỹ thuật');
  await page.unroute(GUI);
  await page.route(GUI, () => undefined); // treo
  await nut(page, 'Gửi thuế & in bill').click();
  await expect(nut(page, 'Đang chờ máy chủ…')).toBeVisible();
  await nut(page, 'In bill & đóng').click({ timeout: 8_000 });
  await expect(receipt(page)).toBeVisible();
  const no = String((await salesOf('VATLOI'))[0]!.sale_no);
  await expect(receipt(page).getByRole('alert')).toContainText(`Đơn ${no}: chưa phát hành được hoá đơn do lỗi kỹ thuật.`);
  await expect(vat(page)).toContainText('Chưa gửi');
  await expect.poll(() => printed.length).toBe(1);
  expect(printed[0]!.text).toContain(no);
  await page.keyboard.press('Enter');
  await expect(receipt(page)).toHaveCount(0);
  // mạng chậm ngay từ lúc đọc hoá đơn: chờ trong hộp, quá 5 giây thì có lối ra
  await page.route(HOI, () => undefined);
  await scan(page, HANG.ao.barcode);
  await thu(page);
  await expect(nut(page, 'Đang chờ máy chủ…')).toBeVisible();
  await expect(receipt(page)).toHaveCount(0);
  await nut(page, 'In bill & đóng').click({ timeout: 8_000 });
  await expect(receipt(page)).toBeVisible();
  await expect.poll(() => printed.length).toBe(2);
});

test('máy chủ đã nhận lệnh gửi mà mất trả lời: bấm lại thì in bill và đóng, không gửi hai lần, không nhắc gửi lại', async ({ page }) => {
  await noi('kiot');
  const printed = await spyPrint(page);
  await open(page, 'VATNHAN');
  await quaHop(page);
  await page.route(GUI, async (r) => { await r.fetch(); await r.abort(); });
  await nut(page, 'Gửi thuế & in bill').click();
  await expect(nut(page, 'In bill & đóng')).toBeVisible();
  await page.unroute(GUI);
  await nut(page, 'Gửi thuế & in bill').click();
  await expect(nut(page, 'Gửi thuế & in bill')).toHaveCount(0);
  await nut(page, 'In bill & đóng').click(); // máy chủ báo đơn đang gửi
  await expect(receipt(page)).toBeVisible();
  await expect.poll(() => printed.length).toBe(1);
  await expect(vat(page)).toContainText('Thành công · ', { timeout: 15_000 });
  await expect(receipt(page).getByRole('alert')).toHaveCount(0);
  expect(await query(`SELECT count(*)::int AS n FROM kiot_einvoice e JOIN kiot_sale s ON s.id = e.sale_id JOIN kiot_quay q ON q.id = s.quay_id WHERE q.code = 'VATNHAN'`)).toEqual([{ n: 1 }]);
});

test('Kế toán phát hành thì vẫn hỏi người mua nhưng màn kết quả không có nút; chưa bật hoặc chưa đọc được nơi phát hành thì không hỏi gì, in bill bình thường', async ({ page }) => {
  await noi('accounting');
  const printed = await spyPrint(page);
  await open(page, 'VATMO');
  await scan(page, HANG.ao.barcode);
  await thu(page);
  await hop(page).getByLabel('Tên người mua').fill('Chị Mẫu');
  await nut(page, 'Lưu người mua & in bill').click();
  await expect(vat(page)).toContainText('Chờ kế toán');
  await expect(nut(page, 'Hoá đơn VAT')).toHaveCount(0);
  await expect.poll(() => printed.length).toBe(1);
  await page.keyboard.press('Enter');
  expect(await query(`SELECT e.state, e.buyer->>'name' AS ten FROM kiot_einvoice e JOIN kiot_sale s ON s.id = e.sale_id JOIN kiot_quay q ON q.id = s.quay_id WHERE q.code = 'VATMO' ORDER BY e.id DESC LIMIT 1`)).toEqual([{ state: 'accounting', ten: 'Chị Mẫu' }]);

  let hoi = 0;
  page.on('request', (r) => { if (/\/hoa-don\/don\//.test(r.url())) hoi++; });
  const thuong = async (soBill: number) => {
    await page.reload();
    await expect(page.getByRole('combobox', { name: 'Tìm sản phẩm' })).toBeFocused();
    await scan(page, HANG.ao.barcode);
    await thu(page);
    await expect(receipt(page)).toBeVisible();
    await expect(hop(page)).toHaveCount(0);
    await expect(vat(page)).toHaveCount(0);
    await page.keyboard.press('p');
    await expect.poll(() => printed.length).toBe(soBill);
    await page.keyboard.press('Enter');
  };
  await noi('none');
  await thuong(2);
  await noi('kiot');
  await page.route('**/api/v1/kiot/cai-dat/hoa-don', (r) => r.abort());
  await thuong(3);
  expect(hoi).toBe(0);
});
