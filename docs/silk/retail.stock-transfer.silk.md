---
silk: bizcity_silk_thread@1
id: retail.stock-transfer
title: Chuyển kho giữa kho và chi nhánh của cửa hàng
intent: Hàng rời kho này sang kho kia không bao giờ mất hay nhân đôi: kho gửi giảm khi xuất, kho nhận chỉ tăng theo số thực nhận, phần chưa nhận nhìn thấy được là đang trên đường.
keywords: [chuyen-kho, dieu-chuyen, nhan-hang, hang-di-duong, kho-qua, nhan-thieu, stock-transfer]
version: 0.1.0
language: vi
repo: hoanganh8389/open-kiot
commit: b3fc5c2f02f6237b84be181145dff600e2a7899e
updated: 2026-12-27
origin: retrospective
spec: proposed
implementation: partial
verification: none
acceptance: not-recorded
sharing: repo
related: [retail.counter-scope, retail.store-cutover]
contributors: [gh:Thuy2k, gh:H-Joyy]
---

<!-- sinh bằng silk.mjs new (việc L4-CHUYEN-KHO); trạng thái để mức thấp nhất, nâng khi có bằng chứng -->

# Silk — Chuyển kho giữa kho và chi nhánh của cửa hàng

## Ý định

Hàng rời kho này sang kho kia không bao giờ mất hay nhân đôi: kho gửi giảm khi xuất, kho nhận chỉ tăng theo số thực nhận, phần chưa nhận nhìn thấy được là đang trên đường.

## Quy tắc hiện hành

| ID | Quy tắc | Nguồn |
|---|---|---|
| R01 | Tổng tồn mọi kho cộng hàng đang trên đường không đổi qua mọi thứ tự xuất, nhận, bỏ nhận, từ chối, huỷ; số dư luôn bằng tổng chuyển động chỉ thêm | `apps/api/src/chuyen-kho/ghi.ts#dong` · `db/migrations/0252_kiot_chuyen_kho.sql` |
| R02 | Nhận theo số thực nhận từng dòng; dòng không gửi là nhận hết phần còn chờ; phần thiếu vẫn treo trên đường, phiếu ở trạng thái đang nhận; không nhận vượt số còn chờ | `packages/retail-kernel/src/chuyen-kho.ts#planReceipt` · `packages/retail-kernel/src/chuyen-kho.ts#statusOf` |
| R03 | Gửi lại cùng khoá không ghi thêm; nhiều người nhận cùng lúc chỉ một lệnh được; lệnh nhận sau khi đã đủ bị chặn | `apps/api/src/chuyen-kho/nap.ts#loadPhieu` · `apps/api/src/chuyen-kho/actions.ts#chuyenKhoNhanAction` |
| R04 | Bên gửi lập, xuất, huỷ; bên nhận nhận, bỏ nhận, từ chối; chi nhánh mỗi phía đọc từ phiếu, không từ lệnh; kho tổng không gắn quầy chỉ người không bị giới hạn chi nhánh được thao tác | `apps/api/src/chuyen-kho/nap.ts#assertSide` |
| R05 | Lập là xuất luôn; hai kho cùng chi nhánh thì nhận luôn; khác chi nhánh cần quyền duyệt xuất; nháp chưa đụng tồn, bên nhận chưa thấy, người lập và người sửa cuối không tự duyệt | `apps/api/src/chuyen-kho/actions.ts#chuyenKhoLapAction` · `packages/retail-kernel/src/chuyen-kho.ts#shipBlockedFor` |
| R06 | Bỏ nhận chỉ gỡ lần nhận cuối; từ chối chỉ khi chưa nhận lần nào; huỷ đảo mọi lần nhận rồi trả về kho gửi; hàng đã bán khỏi kho nhận thì không đảo được; phiếu đã đóng không mở lại | `packages/retail-kernel/src/chuyen-kho.ts#assertStep` · `apps/api/src/chuyen-kho/ghi.ts#boNhanCuoi` |
| R07 | Đầu nào còn để Open POS ghi thì Kiot không xuất, nhận hay huỷ; mỗi bước đổi tồn một sự kiện mang ledger post hoặc hold, không mang giá vốn hay bút toán | `apps/api/src/chuyen-kho/nap.ts#khoLedger` · `apps/api/src/chuyen-kho/actions.ts` |

## Ghi công

- gh:Thuy2k, gh:H-Joyy — làm ra luật trong hoanganh8389/open-pos@104b3075, hoanganh8389/open-ketoan@e387cf7f4

## Lịch sử

- 2026-12-27: hồi cứu (origin retrospective) từ hoanganh8389/open-pos@104b3075, hoanganh8389/open-ketoan@e387cf7f4; không tính là bằng chứng native (UIU-05b).

## Nguồn

- `apps/api/src/chuyen-kho/ghi.ts`
- `db/migrations/0252_kiot_chuyen_kho.sql`
- `packages/retail-kernel/src/chuyen-kho.ts`
- `apps/api/src/chuyen-kho/nap.ts`
- `apps/api/src/chuyen-kho/actions.ts`
