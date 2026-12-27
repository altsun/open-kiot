---
silk: bizcity_silk_thread@1
id: retail.stock-lot
title: Lô và hạn dùng của hàng tồn trong Kiot
intent: Mỗi chuyển động kho biết lấy từ lô nào, hàng gần hết hạn ra trước, hàng quay lại về đúng lô đã đi, và cửa hàng không quản lô thì không thấy gì khác.
keywords: [lo-hang, han-dung, fefo, ton-theo-lo, dem-theo-lo, stock-lot]
version: 0.1.0
language: vi
repo: hoanganh8389/open-kiot
commit: 83ecbcab1876ba94bebfa451273aca6cb48f0a00
updated: 2026-12-27
origin: retrospective
spec: proposed
implementation: partial
verification: none
acceptance: not-recorded
sharing: repo
extends: [hoanganh8389/open-ketoan:inventory.fefo-picking]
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

## Kiểm chứng

| Quy tắc | Vai | Tệp | Ca |
|---|---|---|---|
| R01 | negative | `apps/api/test/lo-hang.test.ts` | mặt hàng chưa từng có lô: đếm, bán, trả, huỷ không sinh dòng lô nào, không có trong tồn theo lô |
| R01 | positive | `packages/retail-kernel/test/chon-lo.test.ts` | phần không lô = tồn − các lô; âm khi bán quá phần lô còn hạn |
| R02 | positive | `apps/api/test/lo-hang.test.ts` | mọi nơi ghi kiot_stock_move đều gọi phanLo; chỉ một tệp ghi kiot_lot_move |
| R02 | positive | `apps/api/test/lo-hang.test.ts` | tám thu ngân bán cùng lúc: không lô nào bị lấy quá, mỗi đơn đủ lô, tổng khớp |
| R02 | negative | `apps/api/test/lo-hang.test.ts` | CSDL chặn: lô âm, phần lô ngược chiều hoặc quá chuyển động, dòng lô không gắn chuyển động, sửa, xoá |
| R03 | positive | `apps/api/test/lo-hang.test.ts` | bán: hạn gần trước, qua nhiều lô; hết hạn hôm nay vẫn bán, hết hạn hôm qua thì bỏ; lô không hạn sau cùng rồi tới phần không lô |
| R03 | positive | `apps/api/test/lo-hang.test.ts` | xuất điều chỉnh lấy cả lô quá hạn trước; huỷ phiếu thì về đúng lô |
| R03 | positive | `packages/retail-kernel/test/chon-lo.test.ts` | ví dụ của sợi FEFO: ngày 14/12 cần 8; bán bỏ lô quá hạn, chuyển kho vẫn lấy |
| R03 | positive | `packages/retail-kernel/test/chon-lo.test.ts` | hết hạn đúng ngày bán vẫn lấy; cùng hạn thì lô vào trước, rồi lô khai trước; số lẻ cộng đúng |
| R04 | positive | `apps/api/test/lo-hang.test.ts` | trả hàng: về đúng lô đã bán, lô xuất trước trả trước, nhiều lần trả không quá phần của lô; phần bán không lô thì trả về không lô |
| R04 | positive | `apps/api/test/lo-hang.test.ts` | huỷ đơn chờ chuyển khoản: trả đúng các lô của đơn, kể cả khi lô khác đã đổi; đổi hàng: hàng trả về lô cũ rồi đơn mới lấy hạn gần trước |
| R04 | positive | `apps/api/test/lo-hang.test.ts` | hai dòng cùng mã trong một đơn lấy nối tiếp nhau; dòng nào trả về lô của dòng đó |
| R05 | positive | `apps/api/test/lo-hang.test.ts` | đếm theo lô: từng lô đúng số đếm, phần không khai là không lô; đếm lại thì lô vắng về 0, tổng tồn không đổi cũng ghi được; đếm tổng bị hụt thì trừ lô hạn gần trước |
| R05 | negative | `apps/api/test/lo-hang.test.ts` | đếm theo lô sai: không số không hạn, trùng lô, tổng lô vượt số đếm, ngày không có thật ⇒ 400, tồn không đổi |
| R06 | negative | `apps/api/test/lo-hang.test.ts` | Open POS đang ghi (ADR-0010): đếm theo lô chỉ nhận lần đầu kỳ của mặt hàng; đếm tổng như cũ |
| R07 | positive | `apps/api/test/lo-hang.test.ts` | tồn theo lô: hạn gần trước, có số ngày còn lại; tìm theo mã, tên; chi nhánh khác 403, cửa hàng khác không thấy; ký tự % không phải ký tự đại diện |

## Nguồn

- `packages/retail-kernel/src/chon-lo.ts`
- `apps/api/src/ton-kho/lo.ts`
- `db/migrations/0260_kiot_lo_hang.sql`
- `apps/api/src/ton-kho/lo-doc.ts`
- Nguồn luật: `hoanganh8389/open-ketoan@e387cf7f4:packages/kernel/src/modules/inventory/lot.service.ts`
- Quyết định: `docs/adr/ADR-0012-lo-va-han-dung.md`

## Dùng lại

Thứ tự chọn lô lấy từ `hoanganh8389/open-ketoan:inventory.fefo-picking@0.3.1` (R01, R02, R05); R03 ở trên là phần áp dụng cho Kiot.

## Khác hệ cũ

- OpenPOS PHP quản mỗi đơn vị hàng một mã định danh và thu ngân quét từng mã; Kiot theo Kế toán: số lô, hạn dùng, số lượng, máy chủ tự chọn.
- Kế toán giữ sổ lô chính thức; Kiot chỉ giữ phân lô vận hành, chưa gửi lô sang Kế toán.
- Kế toán xếp lô có số không hạn chung với phần không lô theo ngày nhập; Kiot lấy lô có số trước.
- Khi hàng đã nhận bị bán mất rồi mới bỏ nhận, Kiot lấy lô khác đang có thay vì chặn; tổng tồn vẫn do chính sách tồn âm quyết định.
- Chưa có: nhập ảnh tồn lô lúc cắt chuyển, chọn lô trên phiếu, khuyến mại theo lô.
