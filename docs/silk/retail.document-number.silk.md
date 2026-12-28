---
silk: bizcity_silk_thread@1
id: retail.document-number
title: Mã phiếu bán, phiếu trả theo cửa hàng
intent: Cửa hàng chuyển phần mềm mà mã phiếu vẫn chạy tiếp, nhìn mã biết cửa hàng nào; mã không trùng, không thủng dù nhiều quầy bán cùng lúc.
keywords: [mã phiếu, số phiếu, đánh số, nối tiếp số cũ, document-number]
version: 0.1.0
language: vi
repo: hoanganh8389/open-kiot
commit: 08a290d6728d1af44a8b81394142c5a6df36b242
updated: 2026-12-27
origin: retrospective
spec: proposed
implementation: partial
verification: none
acceptance: not-recorded
sharing: repo
related: [retail.sale-return, retail.bill-z, retail.store-cutover]
contributors: [gh:Thuy2k]
---

<!-- sinh bằng silk.mjs new (việc P5-MP); trạng thái để mức thấp nhất, nâng khi có bằng chứng -->

# Silk — Mã phiếu bán, phiếu trả theo cửa hàng

## Ý định

Cửa hàng chuyển phần mềm mà mã phiếu vẫn chạy tiếp, nhìn mã biết cửa hàng nào; mã không trùng, không thủng dù nhiều quầy bán cùng lúc.

## Quy tắc hiện hành

| ID | Quy tắc | Nguồn |
|---|---|---|
| R01 | Mã phiếu bán là mã cửa hàng tối đa 5 ký tự, 2 chữ dải và 5 số; mã riêng dùng dải BT…ZZ, nối tiếp phần mềm cũ dùng AA…BS, hết 99999 thì sang chữ kế, hết dải thì báo | `packages/retail-kernel/src/ma-phieu.ts#saleCode` · `packages/retail-kernel/src/ma-phieu.ts#shopCode` |
| R02 | Mã phiếu trả là mã cửa hàng, dấu chấm, chữ B hoặc A theo kiểu và số chạy liền, không chia dải; phiếu trả của bill Z dùng chung dãy | `packages/retail-kernel/src/ma-phieu.ts#returnCode` |
| R03 | Chi nhánh chưa chọn kiểu thì số phiếu giữ nguyên như trước (HD-năm-số, TH-năm-số) | `apps/api/src/ma-phieu/cap-so.ts#nextSaleNo` · `apps/api/src/ma-phieu/cap-so.ts#nextReturnNo` |
| R04 | Số cấp trong đúng giao dịch lập phiếu: hai đơn cùng lúc không trùng, đơn hỏng không tốn số, gửi lại cùng khoá không lấy số mới | `apps/api/src/ma-phieu/cap-so.ts#nextSaleNo` |
| R05 | Nối tiếp phần mềm cũ thì chạy từ số người quản trị đặt cộng 1; không đặt thấp hơn số sổ đã có; mỗi kiểu nhớ số riêng nên đổi qua lại vẫn chạy tiếp | `apps/api/src/ma-phieu/actions.ts` · `db/migrations/0238_kiot_ma_phieu.sql` |
| R06 | Mỗi mã cửa hàng chỉ thuộc một chi nhánh; chỉ người có quyền sửa cấu hình mới đổi được | `apps/api/src/ma-phieu/actions.ts` |
| R07 | Mã phiếu là mã người dùng thấy ở mọi nơi: bill Z thêm chữ Z, Kế toán nhận đúng mã đó, tìm đơn theo mã đó | `apps/api/src/ma-phieu/cap-so.ts#nextSaleNo` · `packages/retail-kernel/src/bill-z.ts#billZCode` |

## Ghi công

- gh:Thuy2k — làm ra luật trong hoanganh8389/open-pos@104b3075b3cc0cfc26b270f0952d457fd6124586

## Lịch sử

- 2026-12-27: hồi cứu (origin retrospective) từ hoanganh8389/open-pos@104b3075b3cc0cfc26b270f0952d457fd6124586; không tính là bằng chứng native (UIU-05b).

## Nguồn

- `packages/retail-kernel/src/ma-phieu.ts`
- `apps/api/src/ma-phieu/cap-so.ts`
- `apps/api/src/ma-phieu/actions.ts`
- `db/migrations/0238_kiot_ma_phieu.sql`
- `packages/retail-kernel/src/bill-z.ts`
- Nguồn luật: `hoanganh8389/open-pos@104b3075:docs/ma-phieu-hai-che-do.md:7` (dạng mã), `hoanganh8389/open-pos@104b3075:docs/ma-phieu-hai-che-do.md:42` (số kế thừa), `hoanganh8389/open-pos@104b3075:docs/ma-phieu-hai-che-do.md:75` (chốt số)

## Khác hệ cũ

- OpenPOS mặc định dùng mã riêng cho cửa hàng chưa khai. Kiot mặc định giữ số theo năm đang chạy; cửa hàng nào muốn mã OpenPOS thì chọn.
- OpenPOS hiện số tham khảo trên tab hoá đơn rồi mới chốt lúc lưu. Kiot chỉ cấp số lúc lưu nên tab không hiện số, và không có việc trả lại số khi lưu lỗi: giao dịch hỏng thì số tự lùi.
- Chưa có: dải số giữ sẵn trên máy cho lúc mất mạng, mã phiếu 12 ký tự của bản rất cũ.

## Kiểm chứng

| Quy tắc | Vai | Tệp | Ca |
|---|---|---|---|
| R01 | positive | `packages/retail-kernel/test/ma-phieu.test.ts` | mã phiếu bán hai kiểu, tràn 99999 sang dải chữ kế, hết dải thì báo |
| R01 | positive | `packages/retail-kernel/test/ma-phieu.test.ts` | mã cửa hàng: tối đa 5 ký tự, giữ số 0 đứng đầu, để trống thì CNTES |
| R02 | positive | `packages/retail-kernel/test/ma-phieu.test.ts` | mã phiếu trả: A hoặc B theo kiểu, không chia dải |
| R03 | positive | `apps/api/test/ma-phieu.test.ts` | chưa chọn gì thì giữ số thường; chọn mã riêng thì bán từ 10000, trả từ 00001; tắt đi bật lại chạy tiếp |
| R04 | positive | `apps/api/test/ma-phieu.test.ts` | hai mươi đơn cùng lúc, có đơn hỏng xen giữa: không trùng, không thủng; đơn hỏng không tốn số |
| R04 | positive | `apps/api/test/ma-phieu.test.ts` | gửi lại cùng khoá: đúng một đơn, không tốn số mới |
| R05 | positive | `apps/api/test/ma-phieu.test.ts` | nối tiếp phần mềm cũ: chạy từ số đã đặt, tràn dải thì sang chữ kế; không cho đặt thấp hơn số đã có; đổi hàng cũng theo dãy |
| R05 | positive | `apps/web/e2e/thiet-lap.e2e.ts` | mã phiếu: chủ đổi kiểu cho chi nhánh, đơn kế tiếp ra mã mới; số thấp hơn sổ thì báo; trả về kiểu theo năm |
| R06 | negative | `apps/api/test/ma-phieu.test.ts` | mã cửa hàng không dùng chung giữa hai chi nhánh; thu ngân không đổi được; chi nhánh lạ thì báo |
| R06 | negative | `apps/web/e2e/thiet-lap.e2e.ts` | quản lý xem được mà không đổi được |
| R07 | positive | `apps/api/test/ma-phieu.test.ts` | bill Z là mã phiếu thêm Z; Kế toán nhận đúng mã phiếu bán và phiếu trả; tìm đơn theo mã mới |
