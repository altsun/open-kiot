---
silk: bizcity_silk_thread@1
id: retail.stock-issue
title: Phiếu xuất điều chỉnh của cửa hàng
intent: Hàng rời kho mà không phải bán (dùng nội bộ, tặng, hỏng, mất) luôn có phiếu, có lý do và trừ tồn ngay một lần; lập nhầm thì huỷ để cộng lại, không ai sửa hay xoá được phiếu đã trừ tồn.
keywords: [xuat-dieu-chinh, xuat-su-dung, huy-hang-hong, xuat-tang, ly-do-xuat, stock-issue]
version: 0.1.0
language: vi
repo: hoanganh8389/open-kiot
commit: 151e4f469262ef125865fd0de5c864118d5ab724
updated: 2026-12-27
origin: retrospective
spec: proposed
implementation: partial
verification: none
acceptance: not-recorded
sharing: repo
related: [retail.stock-report, retail.counter-scope, retail.store-cutover]
contributors: [gh:Thuy2k, gh:H-Joyy]
---

<!-- sinh bằng silk.mjs new (việc L4-XUAT-DC); trạng thái để mức thấp nhất, nâng khi có bằng chứng -->

# Silk — Phiếu xuất điều chỉnh của cửa hàng

## Ý định

Hàng rời kho mà không phải bán (dùng nội bộ, tặng, hỏng, mất) luôn có phiếu, có lý do và trừ tồn ngay một lần; lập nhầm thì huỷ để cộng lại, không ai sửa hay xoá được phiếu đã trừ tồn.

## Quy tắc hiện hành

| ID | Quy tắc | Nguồn |
|---|---|---|
| R01 | Lập phiếu là trừ tồn ngay theo ĐVT nhỏ nhất, tỉ lệ ĐVT đọc từ danh mục chứ không từ người gọi; dòng số lượng 0 bỏ qua, phiếu không còn dòng nào thì không lập; gửi lại cùng khoá không trừ hai lần | `apps/api/src/xuat-dieu-chinh/actions.ts#xuatDcLapAction` · `packages/retail-kernel/src/xuat-dieu-chinh.ts#toBaseQty` |
| R02 | Không xuất quá tồn: cộng mọi dòng cùng mã rồi mới so với tồn kho xuất, một mã thiếu thì chặn cả phiếu; chặn cả khi cửa hàng cho bán âm | `apps/api/src/xuat-dieu-chinh/actions.ts#xuatDcLapAction` · `packages/retail-kernel/src/de-nghi-chuyen.ts#overStock` |
| R03 | Lý do thuộc danh sách cố định của OpenPOS, mã giữ nguyên, mặc định XSD1; tên lý do lưu theo phiếu lúc lập | `packages/retail-kernel/src/xuat-dieu-chinh.ts#EXPORT_REASONS` · `db/migrations/0258_kiot_xuat_dieu_chinh.sql` |
| R04 | Phiếu đã trừ tồn chỉ huỷ được, một lần, phải có lý do; huỷ cộng lại đúng số đã trừ; cơ sở dữ liệu chặn sửa, xoá, mở lại | `apps/api/src/xuat-dieu-chinh/actions.ts#xuatDcHuyAction` · `db/migrations/0258_kiot_xuat_dieu_chinh.sql#kiot_xuat_dc_khoa` |
| R05 | Thu ngân xem và lập cho kho của chi nhánh mình, huỷ là việc của quản lý; kho chi nhánh khác và kho tổng không gắn quầy thì không xuất bằng phiếu này | `apps/api/src/authz.ts#KIOT_PERMISSIONS` · `apps/api/src/xuat-dieu-chinh/actions.ts#xuatDcLapAction` |
| R06 | Sổ kho ghi phiếu vào cột Xuất ĐC, tách khỏi chênh lệch kiểm kê; huỷ trừ lại đúng cột đó; từ thẻ kho mở được phiếu gốc | `packages/retail-kernel/src/bao-cao-ton.ts#ledgerLine` · `apps/api/src/ton-kho/chung-tu.ts#chungTuAction` |
| R07 | Cửa hàng đang để Open POS ghi thì Kiot không lập, không huỷ; mỗi bước một sự kiện mang lý do và ledger post hoặc hold, không mang giá vốn hay bút toán | `apps/api/src/chuyen-kho/nap.ts#khoLedger` · `apps/api/src/xuat-dieu-chinh/actions.ts` |

## Ghi công

- gh:Thuy2k, gh:H-Joyy — làm ra luật trong hoanganh8389/open-pos@104b3075, hoanganh8389/open-ketoan@e387cf7f4

## Lịch sử

- 2026-12-27: hồi cứu (origin retrospective) từ hoanganh8389/open-pos@104b3075, hoanganh8389/open-ketoan@e387cf7f4; không tính là bằng chứng native (UIU-05b).

## Kiểm chứng

| Quy tắc | Vai | Tệp | Ca |
|---|---|---|---|
| R01 | positive | `apps/api/test/xuat-dieu-chinh.test.ts` | lập: trừ tồn ngay theo ĐVT nhỏ nhất, lý do mặc định XSD1, dòng số 0 bỏ qua; gửi lại cùng khoá không trừ hai lần; một sự kiện mang lý do, không số tiền |
| R01 | positive | `packages/retail-kernel/test/xuat-dieu-chinh.test.ts` | quy về ĐVT nhỏ nhất: tỉ lệ từ danh mục; ĐVT lạ, số 0, lẻ quá 4 số ⇒ báo chứ không làm tròn |
| R01 | negative | `apps/api/test/xuat-dieu-chinh.test.ts` | phiếu sai: không dòng hợp lệ, trùng khoá dòng, ĐVT lạ, lẻ quá 4 số khi quy đổi, lý do lạ, kho chi nhánh khác, kho tổng ⇒ 400, không ghi gì |
| R02 | negative | `apps/api/test/xuat-dieu-chinh.test.ts` | vượt tồn chặn cả phiếu: cộng mọi dòng cùng mã, quy từ ĐVT lớn; chặn cả khi cửa hàng cho bán âm; sáu người cùng xuất không âm |
| R03 | positive | `packages/retail-kernel/test/xuat-dieu-chinh.test.ts` | đủ 19 lý do của OpenPOS, đúng thứ tự, mã giữ nguyên hoa thường và dấu chấm |
| R03 | positive | `apps/api/test/xuat-dieu-chinh.test.ts` | bối cảnh: mã xem trước, tên cửa hàng, kho bán của chi nhánh, đủ lý do bắt đầu từ XSD1 |
| R04 | positive | `apps/api/test/xuat-dieu-chinh.test.ts` | huỷ: cộng lại đúng số đã trừ, một lần; phải có lý do; CSDL không cho sửa, xoá, mở lại phiếu |
| R05 | negative | `apps/api/test/xuat-dieu-chinh.test.ts` | quyền và phạm vi: không quyền 403; chi nhánh khác không lập, không xem, không huỷ; thu ngân không huỷ; cửa hàng khác không thấy |
| R06 | positive | `apps/api/test/xuat-dieu-chinh.test.ts` | sổ kho, thẻ kho: phiếu ở cột Xuất ĐC, có số phiếu, mở được phiếu gốc; huỷ thì cột về 0 |
| R06 | positive | `packages/retail-kernel/test/xuat-dieu-chinh.test.ts` | sổ kho: phiếu vào cột Xuất ĐC, huỷ phiếu trừ lại đúng cột đó, không lẫn với kiểm kê |
| R07 | negative | `apps/api/test/xuat-dieu-chinh.test.ts` | Open POS đang ghi (ADR-0010) ⇒ không lập, không huỷ được, tồn không đổi |
| R07 | positive | `apps/api/test/xuat-dieu-chinh.test.ts` | lập: trừ tồn ngay theo ĐVT nhỏ nhất, lý do mặc định XSD1, dòng số 0 bỏ qua; gửi lại cùng khoá không trừ hai lần; một sự kiện mang lý do, không số tiền |

## Nguồn

- `apps/api/src/xuat-dieu-chinh/actions.ts`
- `packages/retail-kernel/src/xuat-dieu-chinh.ts`
- `packages/retail-kernel/src/de-nghi-chuyen.ts`
- `db/migrations/0258_kiot_xuat_dieu_chinh.sql`
- `apps/api/src/authz.ts`
- `packages/retail-kernel/src/bao-cao-ton.ts`
- `apps/api/src/ton-kho/chung-tu.ts`
- `apps/api/src/chuyen-kho/nap.ts`
- Nguồn luật: `hoanganh8389/open-pos@104b3075:functions/ajax/class-tgs-pos-ajax-adjustment-export.php` (lý do, quy ĐVT, chặn vượt tồn, danh sách), `hoanganh8389/open-ketoan@e387cf7f4:modules/xuat-dieu-chinh/api/domain/phieu.ts` (cộng theo mã), `hoanganh8389/open-ketoan@e387cf7f4:modules/xuat-dieu-chinh/api/service.ts` (huỷ có lý do)

## Khác hệ cũ

- OpenPOS so tồn từng dòng nên hai dòng cùng mã có thể xuất quá tồn; Kiot cộng theo mã như Kế toán.
- OpenPOS bản PHP chỉ cho xuất mã loại vật tư theo cột của HTsoft. Đường React nối Kế toán không còn chốt này; Kiot cũng chưa có loại hàng, nên mọi mặt hàng đang dùng đều xuất được.
- OpenPOS không có nút huỷ; Kế toán có. Kiot có huỷ, dành cho quản lý.
- Lý do lạ: OpenPOS lặng lẽ đổi về lý do đầu danh sách; Kiot báo lỗi.
- Kế toán không nhận XKK và các lý do chưa có mục đích xuất (vd XDC, CPMAR) cho phiếu 0 đồng. Kiot vẫn nhận đủ danh sách của OpenPOS và gửi mã lý do trong sự kiện; chưa nối Kế toán thật.
- Chưa có: lưu nháp, phiếu có giá, lô và hạn dùng.
