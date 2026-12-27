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

## Nguồn

- `apps/api/src/xuat-dieu-chinh/actions.ts`
- `packages/retail-kernel/src/xuat-dieu-chinh.ts`
- `packages/retail-kernel/src/de-nghi-chuyen.ts`
- `db/migrations/0258_kiot_xuat_dieu_chinh.sql`
- `apps/api/src/authz.ts`
- `packages/retail-kernel/src/bao-cao-ton.ts`
- `apps/api/src/ton-kho/chung-tu.ts`
- `apps/api/src/chuyen-kho/nap.ts`
