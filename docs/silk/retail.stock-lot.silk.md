---
silk: bizcity_silk_thread@1
id: retail.stock-lot
title: Lô và hạn dùng của hàng tồn trong Kiot
intent: Mỗi chuyển động kho biết lấy từ lô nào, hàng gần hết hạn ra trước, hàng quay lại về đúng lô đã đi, và cửa hàng không quản lô thì không thấy gì khác.
keywords: [lo-hang, han-dung, fefo, ton-theo-lo, dem-theo-lo, stock-lot]
version: 0.1.0
language: vi
repo: hoanganh8389/open-kiot
commit: c79bf2f78d17177e0eaa823071f604baabb5ff29
updated: 2026-12-27
origin: retrospective
spec: proposed
implementation: partial
verification: none
acceptance: not-recorded
sharing: repo
related: [retail.stock-transfer, retail.store-cutover]
contributors: [gh:Thuy2k, gh:H-Joyy]
---

<!-- sinh bằng silk.mjs new (việc L4-LO-1); trạng thái để mức thấp nhất, nâng khi có bằng chứng -->

# Silk — Lô và hạn dùng của hàng tồn trong Kiot

## Ý định

Mỗi chuyển động kho biết lấy từ lô nào, hàng gần hết hạn ra trước, hàng quay lại về đúng lô đã đi, và cửa hàng không quản lô thì không thấy gì khác.

## Quy tắc hiện hành

| ID | Quy tắc | Nguồn |
|---|---|---|
| R01 | Phần không lô bằng tồn trừ tổng các lô, không lưu riêng; mặt hàng chưa từng có lô thì bán, trả, đếm, huỷ không ghi dòng lô nào | `packages/retail-kernel/src/chon-lo.ts#noLotQty` · `apps/api/src/ton-kho/lo.ts#phanLo` · `db/migrations/0260_kiot_lo_hang.sql` |
| R02 | Mọi nơi ghi chuyển động kho gọi cùng một hàm phân lô trong cùng giao dịch; không lô nào âm, phần lô không quá chuyển động, chỉ thêm; nhiều người bán cùng lúc không lấy trùng lô | `apps/api/src/ton-kho/lo.ts#phanLo` · `db/migrations/0260_kiot_lo_hang.sql` |
| R03 | Bán lấy hạn gần trước, cùng hạn thì lô vào trước, lô không hạn sau cùng rồi mới tới phần không lô; bỏ lô hết hạn trước ngày bán; chuyển kho và xuất điều chỉnh vẫn lấy lô quá hạn | `packages/retail-kernel/src/chon-lo.ts#pickLots` |
| R04 | Hàng quay lại về đúng lô đã đi: huỷ đơn, khách trả, huỷ phiếu xuất điều chỉnh; lô xuất trước trả trước, không quá phần của lô | `packages/retail-kernel/src/chon-lo.ts#fillLots` · `apps/api/src/ton-kho/lo.ts#phanLo` |
| R05 | Đếm tồn có thể ghi theo lô: từng lô đúng bằng số đếm, lô không khai về 0, tổng lô không quá số đếm; chỉ đếm tổng mà hụt thì trừ lô hạn gần trước | `packages/retail-kernel/src/chon-lo.ts#checkLotCount` · `apps/api/src/ton-kho/lo.ts#demLo` |
| R06 | Khi Open POS còn ghi tồn của cửa hàng, đếm theo lô chỉ nhận lần đếm đầu kỳ của mặt hàng chưa có chuyển động ở kho đó | `apps/api/src/ton-kho/lo.ts#kiemGhiLo` |
| R07 | Xem tồn từng lô theo kho, hạn gần trước, có số ngày còn lại và phần không lô; chỉ kho thuộc phạm vi chi nhánh của mình | `apps/api/src/ton-kho/lo-doc.ts` |

## Ghi công

- gh:Thuy2k, gh:H-Joyy — làm ra luật trong hoanganh8389/open-ketoan@e387cf7f4

## Lịch sử

- 2026-12-27: hồi cứu (origin retrospective) từ hoanganh8389/open-ketoan@e387cf7f4; không tính là bằng chứng native (UIU-05b).

## Nguồn

- `packages/retail-kernel/src/chon-lo.ts`
- `apps/api/src/ton-kho/lo.ts`
- `db/migrations/0260_kiot_lo_hang.sql`
- `apps/api/src/ton-kho/lo-doc.ts`
