---
silk: bizcity_silk_thread@1
id: retail.invoiced-stock
title: Tồn có hoá đơn và phần Z ở quầy
intent: Quầy chỉ bán hàng có hoá đơn đầu vào, thấy ngay còn bao nhiêu bán được và bao nhiêu chỉ dùng làm quà bill Z, kể cả khi Kế toán chưa ghi kịp đơn vừa bán.
keywords: [ton-hoa-don, ton-z, bill-z, chan-ban, invoiced-stock]
version: 0.1.0
language: vi
repo: hoanganh8389/open-kiot
commit: 6325a35d595a5ffe32fd91662168d2e0a5ce2b44
updated: 2026-12-28
origin: native
spec: proposed
implementation: partial
verification: none
acceptance: not-recorded
sharing: repo
related: [retail.bill-z, retail.gift-stock]
contributors: [gh:Thuy2k]
---

<!-- sinh bằng silk.mjs new (việc L4-TON-Z); trạng thái để mức thấp nhất, nâng khi có bằng chứng -->

# Silk — Tồn có hoá đơn và phần Z ở quầy

## Ý định

Quầy chỉ bán hàng có hoá đơn đầu vào, thấy ngay còn bao nhiêu bán được và bao nhiêu chỉ dùng làm quà bill Z, kể cả khi Kế toán chưa ghi kịp đơn vừa bán.

## Quy tắc hiện hành

| ID | Quy tắc | Nguồn |
|---|---|---|
| R01 | Công tắc theo chi nhánh, mặc định tắt: tắt thì không hỏi Kế toán, không hiện phần Z, không chặn; chỉ người sửa được cấu hình bật tắt | `apps/api/src/ton-hoa-don/actions.ts#invoicedStockRuleSetAction` · `db/migrations/0292_kiot_ton_hoa_don.sql` |
| R02 | Tồn có hoá đơn bằng tồn tổng trừ phần không hoá đơn, phần không hoá đơn âm thì tính 0; dòng lên hoá đơn vượt số này thì không ra đơn và không ghi gì, các dòng cùng mã cộng lại | `apps/api/src/ton-hoa-don/chan.ts#chanQuaHoaDon` · `apps/api/src/ton-hoa-don/so.ts#tonHoaDon` |
| R03 | Quà bill Z chỉ kiểm theo tồn tổng và dùng phần không hoá đơn trước; quà lên hoá đơn vẫn chỉ lấy phần có hoá đơn của kho quà | `apps/api/src/ton-hoa-don/chan.ts#chanQuaHoaDon` |
| R04 | Đơn, phiếu trả, phiếu huỷ ở Kiot tính vào số ngay, đúng một lần, dù Kế toán đã ghi hay chưa; phiếu chưa rõ Kế toán ghi chưa thì mặt hàng của nó giữ số lần trước | `apps/api/src/ton-hoa-don/ghi-so.ts#ghiSo` · `apps/api/src/ton-hoa-don/so.ts#tonHoaDon` |
| R05 | Kiểm ở máy chủ khi đang giữ khoá tồn: nhiều quầy bán cùng lúc không vượt phần có hoá đơn | `apps/api/src/kho-qua/tru.ts#truDon` · `apps/api/src/ton-hoa-don/chan.ts#chanQuaHoaDon` |
| R06 | Số cũ hơn 15 phút, chưa nối Kế toán, chưa lấy được số, hoặc chi nhánh không bán từ đúng một kho riêng thì không hiện và không chặn; lý do nằm ở mục cài đặt | `apps/api/src/ton-hoa-don/so.ts#HAN_PHUT` · `apps/api/src/ton-hoa-don/keo.ts#keoTonHoaDon` · `apps/web/src/model/settings/invoiced-rule.ts#ruleState` |
| R07 | Cột tồn của dòng bán ghi phần có hoá đơn, cạnh nó là phần không hoá đơn dạng (+6 Z), quy về đơn vị đang bán và làm tròn xuống; vượt thì tô đỏ trước khi thu tiền | `apps/web/src/model/sale/invoiced-stock.ts#sellableInvoiced` · `apps/web/src/model/sale/invoiced-stock.ts#zUnits` · `apps/web/src/view/sale/LinesTable.tsx` |

## Ghi công

- gh:Thuy2k — làm ra luật trong hoanganh8389/open-pos@104b3075

## Kiểm chứng

| Quy tắc | Vai | Tệp | Ca |
|---|---|---|---|
| R01 | negative | `apps/api/test/ton-hoa-don.test.ts` | mặc định tắt: không hỏi Kế toán, không hiện, bán như trước; chỉ người sửa được cấu hình mới bật |
| R01 | positive | `apps/web/e2e/ton-z.e2e.ts` | tồn 10 có 6 không hoá đơn: tắt thì hiện 10; bật thì hiện 4 (+6 Z), bán 6 bị chặn kèm lý do, giảm còn 4 thì bán được |
| R02 | positive | `apps/api/test/ton-hoa-don.test.ts` | tồn 10 có 6 không hoá đơn: hiện 4 (+6), bán 6 bị chặn và không ghi gì, bán 4 thì được; hết phần có hoá đơn thì không bán tiếp dù kho còn hàng |
| R02 | negative | `apps/api/test/ton-hoa-don.test.ts` | tồn 10 có 6 không hoá đơn: hiện 4 (+6), bán 6 bị chặn và không ghi gì, bán 4 thì được; hết phần có hoá đơn thì không bán tiếp dù kho còn hàng |
| R02 | negative | `apps/web/e2e/ton-z.e2e.ts` | tồn 10 có 6 không hoá đơn: tắt thì hiện 10; bật thì hiện 4 (+6 Z), bán 6 bị chặn kèm lý do, giảm còn 4 thì bán được |
| R03 | positive | `apps/api/test/ton-hoa-don.test.ts` | quà bill Z lấy từ tồn tổng, dùng phần không hoá đơn trước; không còn phần đó thì ăn vào hàng có hoá đơn |
| R03 | negative | `apps/api/test/ton-hoa-don.test.ts` | kho quà riêng: quà lên hoá đơn cũng chỉ lấy phần có hoá đơn của kho quà; Kế toán chưa khai kho quà thì không lấy nhầm số kho bán |
| R04 | positive | `apps/api/test/ton-hoa-don.test.ts` | không trừ hai lần: đơn chưa gửi, đã gửi, Kế toán đang giữ chờ duyệt, gửi mất trả lời; hỏi lại lúc nào cũng ra một số |
| R04 | negative | `apps/api/test/ton-hoa-don.test.ts` | Kế toán ghi đơn đúng lúc đang hỏi, hoặc đơn vừa bán chưa vào hàng đợi: không chắc thì giữ số cũ, số vẫn đúng |
| R04 | positive | `apps/api/test/ton-hoa-don.test.ts` | khách trả, đơn chờ chuyển khoản, huỷ đơn: phần có hoá đơn đổi đúng, trước và sau khi hỏi lại |
| R04 | negative | `apps/api/test/ton-hoa-don.test.ts` | đơn đã ghi sổ rồi huỷ ở quầy: Kế toán chưa huỷ xong thì giữ số cũ, không lấy nhầm số còn thiếu hàng của đơn đó |
| R04 | positive | `apps/api/test/ton-hoa-don-ngau-nhien.test.ts` | 120 bước ngẫu nhiên: số có hoá đơn và phần Z ở quầy luôn đúng, đơn được nhận hay bị chặn đúng luật |
| R05 | negative | `apps/api/test/ton-hoa-don.test.ts` | hai quầy bán cùng lúc phần có hoá đơn còn lại: tổng bán ra không quá, kể cả khi vòng hỏi Kế toán chạy xen vào |
| R06 | negative | `apps/api/test/ton-hoa-don.test.ts` | số quá 15 phút, Kế toán từ chối hoặc tắt máy, khoá thiếu quyền: không hiện, không chặn; nêu lý do ở cài đặt; có số lại thì chặn lại |
| R06 | negative | `apps/api/test/ton-hoa-don.test.ts` | chi nhánh bán từ hai kho: không đoán kho của Kế toán, nêu lý do và vẫn bán |
| R06 | positive | `apps/web/test/invoiced-stock.test.ts` | mục cài đặt nói đúng tình trạng của chi nhánh |
| R07 | positive | `apps/web/test/invoiced-stock.test.ts` | tồn của dòng bán là phần có hoá đơn, âm thì 0; nhiều hơn tồn quầy thì theo tồn quầy; chưa có số thì như cũ |
| R07 | positive | `apps/web/test/invoiced-stock.test.ts` | phần Z quy về ĐVT của dòng, làm tròn xuống; hết hoặc âm thì 0 |
| R07 | positive | `apps/web/e2e/ton-z.e2e.ts` | tồn 10 có 6 không hoá đơn: tắt thì hiện 10; bật thì hiện 4 (+6 Z), bán 6 bị chặn kèm lý do, giảm còn 4 thì bán được |

## Nguồn

- `apps/api/src/ton-hoa-don/actions.ts`
- `db/migrations/0292_kiot_ton_hoa_don.sql`
- `apps/api/src/ton-hoa-don/chan.ts`
- `apps/api/src/ton-hoa-don/so.ts`
- `apps/api/src/ton-hoa-don/ghi-so.ts`
- `apps/api/src/kho-qua/tru.ts`
- `apps/api/src/ton-hoa-don/keo.ts`
- `apps/web/src/model/settings/invoiced-rule.ts`
- `apps/web/src/model/sale/invoiced-stock.ts`
- `apps/web/src/view/sale/LinesTable.tsx`
- Nguồn luật: `hoanganh8389/open-ketoan@e387cf7f4:modules/pos/api/domain/stock.ts`, `hoanganh8389/open-ketoan@e387cf7f4:modules/pos/api/domain/order-service.ts`, `hoanganh8389/open-ketoan@e387cf7f4:modules/pos/api/actions/stock-get.ts`, `hoanganh8389/open-pos@104b3075:react/src/features/cart/stockZ.ts`, `hoanganh8389/open-pos@104b3075:react/src/features/sale/legacy/LegacyCartTable.tsx`

## Khác hệ cũ

- Open POS nối Kế toán là chặn luôn; Kiot có công tắc theo chi nhánh, mặc định tắt.
- Open POS hỏi tồn Kế toán đúng lúc bán, Kế toán tắt máy thì không bán được; Kiot lấy số 4 phút một lần, tự cộng trừ phần chưa ghi, quá 15 phút thì thôi chặn và bán tiếp.
- Khách trả hàng Z sau khi phần Z ở Kế toán đã âm thì số có hoá đơn thấp hơn thật tới lần lấy số kế tiếp: có thể chặn nhầm, không bán lố.
- Mặt hàng có phiếu bị Kế toán từ chối hẳn thì không có số mới cho tới khi phiếu được xử lý; quá 15 phút thì mặt hàng đó không bị chặn.
- Chưa làm: ô tìm hàng chưa hiện phần Z (LegacyProductSearch.tsx:148); chương trình khuyến mại ép quà xuất hoá đơn của Kế toán (NT-BH-127) và miễn kiểm cho hàng dịch vụ (NT-BH-035) chưa có ở Kiot.
