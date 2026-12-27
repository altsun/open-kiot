---
silk: bizcity_silk_thread@1
id: retail.counter-item
title: Mặt hàng ở quầy: tìm, đơn vị bán, giá và thuế của dòng
intent: Người bán gõ hay quét thế nào cũng ra đúng mặt hàng đứng đầu, thấy đúng đơn vị và giá bán được, và dòng hàng tự biết có lên hoá đơn hay không.
keywords: [tim-hang, ma-vach, don-vi-tinh, hang-noi-bo, khai-thue, counter-item]
version: 0.3.0
language: vi
repo: hoanganh8389/open-kiot
commit: b6e91603dfbfc048a2e5ceb51a223f14035b5e98
updated: 2026-12-28
origin: retrospective
spec: proposed
implementation: partial
verification: none
acceptance: not-recorded
sharing: repo
related: [retail.bill-z, retail.line-money]
contributors: [gh:Thuy2k]
---

<!-- sinh bằng silk.mjs new (việc L4-DANH-MUC); trạng thái để mức thấp nhất, nâng khi có bằng chứng -->

# Silk — Mặt hàng ở quầy: tìm, đơn vị bán, giá và thuế của dòng

## Ý định

Người bán gõ hay quét thế nào cũng ra đúng mặt hàng đứng đầu, thấy đúng đơn vị và giá bán được, và dòng hàng tự biết có lên hoá đơn hay không.

## Quy tắc hiện hành

| ID | Quy tắc | Nguồn |
|---|---|---|
| R01 | Kết quả tìm xếp: trùng mã hoặc mã vạch, mã bắt đầu bằng chuỗi gõ, tên đủ mọi từ (tên bắt đầu bằng từ đầu đứng trước), rồi mã có chứa; không phân biệt dấu và hoa thường, mặc định tối đa 20 dòng | `apps/api/src/ban-hang/doc.ts#findItems` |
| R02 | Một mặt hàng có nhiều mã vạch, kể cả một ô ghi nhiều mã cách nhau bằng dấu gạch chéo: quét mã nào cũng khớp tuyệt đối, thiếu số thì không | `apps/api/src/ban-hang/doc.ts#findItems` |
| R03 | Đơn vị bán được gồm đơn vị gốc và các đơn vị đang dùng; chưa khai đơn vị nào thì chỉ có đơn vị gốc theo giá niêm yết | `apps/api/src/ban-hang/nap.ts#loadItemHeads` |
| R04 | Hàng nội bộ bán 0đ ở mọi đơn vị, bỏ qua giá đã khai | `apps/api/src/ban-hang/nap.ts#loadItemHeads` · `db/migrations/0262_kiot_hang_noi_bo.sql` |
| R05 | Dòng lên hoá đơn chỉ khi mặt hàng vừa gửi lên thuế vừa khai thuế; hàng nội bộ thì không | `apps/api/src/ban-hang/nap.ts#loadItemHeads` |
| R08 | Mặt hàng đánh dấu không được bán (vật tư, tài sản): tìm vẫn thấy kèm dấu; báo giá và chốt đơn chặn, kể cả khi là quà; luôn được xuất điều chỉnh dù ô cho xuất đang tắt | `packages/retail-kernel/src/quote.ts#quoteSale` · `apps/api/src/ban-hang/nap.ts#loadItemHeads` · `db/migrations/0247_kiot_hang_khong_ban.sql` |
| R09 | Tên đơn vị gửi lên so đúng từng chữ trước, rồi không phân biệt hoa thường và khoảng trắng hai đầu; đơn lưu tên của danh mục; tên lạ thì từ chối | `packages/retail-kernel/src/price-list.ts#findUnit` |

## Ghi công

- gh:Thuy2k — làm ra luật trong hoanganh8389/open-pos@104b3075

## Lịch sử

- 2026-12-27: hồi cứu (origin retrospective) từ hoanganh8389/open-pos@104b3075; không tính là bằng chứng native (UIU-05b).
- 2026-12-28: thêm R08, R09 (L3-QUET-MAY-CHU). R06, R07 là của bản 0.2.0 ở nhánh lane4/dvt-chinh, chưa vào main.

## Kiểm chứng

| Quy tắc | Vai | Tệp | Ca |
|---|---|---|---|
| R01 | positive | `apps/api/test/hang-o-quay.test.ts` | trùng mã, rồi mã bắt đầu bằng chuỗi gõ, rồi tên đủ mọi từ và tên bắt đầu bằng từ đầu đứng trước; không phân biệt hoa thường, dấu, thứ tự từ |
| R01 | positive | `apps/api/test/hang-o-quay.test.ts` | mặc định tối đa 20 dòng |
| R02 | positive | `apps/api/test/hang-o-quay.test.ts` | mặt hàng có nhiều mã vạch: quét mã nào cũng ra đúng hàng, kể cả khi một ô ghi hai mã cách nhau "/"; gõ thiếu số không phải là khớp |
| R03 | positive | `apps/api/test/hang-o-quay.test.ts` | ĐVT bán được gồm ĐVT gốc và các ĐVT đã khai kèm giá riêng; chưa khai ĐVT nào thì chỉ có ĐVT gốc theo giá niêm yết |
| R04 | positive | `apps/api/test/hang-o-quay.test.ts` | hàng nội bộ bán 0đ ở mọi ĐVT dù đã khai giá hay chưa, dòng không lên hoá đơn; bán chung với hàng thường được |
| R05 | negative | `apps/api/test/hang-o-quay.test.ts` | dòng lên hoá đơn chỉ khi vừa Gửi lên thuế vừa Khai thuế; bỏ một trong hai thì vẫn thu tiền nhưng không lên hoá đơn |
| R01 | positive | `apps/web/e2e/tim-hang.e2e.ts` | tìm bỏ dấu, theo từng từ, đúng thứ tự; mã vạch nào của mặt hàng cũng quét được; nội bộ 0đ ở mọi ĐVT; bỏ khai thuế thì không lên hoá đơn |
| R08 | negative | `apps/api/test/hang-o-quay.test.ts` | mã không được bán: vẫn tìm thấy kèm dấu; báo giá và chốt đơn đều chặn, kể cả là quà; tồn không đổi; vẫn xuất điều chỉnh được dù đã tắt ô cho xuất |
| R09 | positive | `apps/api/test/hang-o-quay.test.ts` | tên ĐVT gửi lên khác hoa thường hoặc thừa khoảng trắng vẫn ra đúng ĐVT, đơn lưu tên của danh mục; tên lạ thì báo |

## Nguồn

- `apps/api/src/ban-hang/doc.ts`
- `apps/api/src/ban-hang/nap.ts`
- `db/migrations/0262_kiot_hang_noi_bo.sql`
- `packages/retail-kernel/src/price-list.ts`
- `db/migrations/0247_kiot_hang_khong_ban.sql`
- Nguồn luật: `hoanganh8389/open-pos@104b3075:functions/class-tgs-pos-material-policy.php`, `hoanganh8389/open-pos@104b3075:react/packages/pos-core/src/units.ts`, `hoanganh8389/open-pos@104b3075:react/src/features/catalog/searchCatalog.ts`, `hoanganh8389/open-pos@104b3075:react/src/features/catalog/productUnits.ts`

## Khác hệ cũ

- OpenPOS tìm trên danh mục tải về máy; Kiot tìm ở máy chủ (ADR-0007: chưa bán khi mất kết nối máy chủ), nên giá và tồn trong gợi ý luôn là số hiện tại.
- Kiot còn tìm được khi chuỗi gõ nằm giữa mã hàng hoặc giữa mã vạch; các dòng đó đứng sau cùng.
- Quà của chương trình dùng mặt hàng không khai thuế: OpenPOS không xét ô Khai thuế khi cảnh báo quà còn gửi thuế; Kiot chỉ có một cờ cho dòng nên không cảnh báo.
- OpenPOS lấy dấu cấm bán từ HTsoft (loại hàng 5), cửa hàng con kế thừa cài đặt của cửa hàng mẹ; Kiot đánh dấu trên từng mặt hàng ở màn Thuế suất mặt hàng, dùng chung cho mọi chi nhánh.
