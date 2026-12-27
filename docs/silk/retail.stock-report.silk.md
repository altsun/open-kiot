---
silk: bizcity_silk_thread@1
id: retail.stock-report
title: Báo cáo tồn, sổ kho và thẻ kho
intent: Mọi con số tồn trên báo cáo đọc từ đúng một sổ chuyển động của Kiot: tồn đầu cộng các cột trong kỳ luôn bằng tồn cuối, thẻ kho luỹ kế tới đúng số dư, người xem chỉ thấy kho thuộc phạm vi của mình.
keywords: [bao-cao-ton, so-kho, the-kho, ton-dau, ton-cuoi, phat-sinh, stock-ledger]
version: 0.1.0
language: vi
repo: hoanganh8389/open-kiot
commit: f84f2b5de548d46864d95bc9a1f6c87be981d462
updated: 2026-12-27
origin: retrospective
spec: proposed
implementation: partial
verification: none
acceptance: not-recorded
sharing: repo
related: [retail.stock-transfer, retail.counter-scope]
contributors: [gh:Thuy2k, gh:H-Joyy]
---

<!-- sinh bằng silk.mjs new (việc L4-TON); trạng thái để mức thấp nhất, nâng khi có bằng chứng -->

# Silk — Báo cáo tồn, sổ kho và thẻ kho

## Ý định

Mọi con số tồn trên báo cáo đọc từ đúng một sổ chuyển động của Kiot: tồn đầu cộng các cột trong kỳ luôn bằng tồn cuối, thẻ kho luỹ kế tới đúng số dư, người xem chỉ thấy kho thuộc phạm vi của mình.

## Quy tắc hiện hành

| ID | Quy tắc | Nguồn |
|---|---|---|
| R01 | Tồn đầu cộng các cột trong kỳ bằng tồn cuối; huỷ đơn, hoàn xuất và bỏ nhận trừ ngược đúng cột đã ghi, lý do lạ vào cột Khác chứ không mất | `packages/retail-kernel/src/bao-cao-ton.ts#ledgerLine` |
| R02 | Thẻ kho liệt kê từng chuyển động cũ tới mới, luỹ kế từ tồn đầu tới đúng số dư; mở được chứng từ gốc của dòng khi chứng từ đó đã ghi vào kho đang xem | `packages/retail-kernel/src/bao-cao-ton.ts#runningStock` · `apps/api/src/ton-kho/chung-tu.ts#chungTuAction` |
| R03 | Ngày của chuyển động tính theo giờ Việt Nam; kỳ bỏ trống là hôm nay; từ ngày sau đến ngày thì báo lỗi, không tự đảo | `apps/api/src/ton-kho/nap.ts#tongTheoKy` · `apps/api/src/ton-kho/bao-cao.ts` |
| R04 | Báo cáo tồn có mọi mã còn tồn khác 0 hoặc đang trên đường tới kho, kể cả mã đã ngừng dùng; phần đang đi là số xuất trừ số đã nhận còn hiệu lực | `apps/api/src/ton-kho/nap.ts#tonHienTai` |
| R05 | Tồn đọc theo ĐVT tỉ lệ lớn nhất kèm phần lẻ theo ĐVT nhỏ nhất, số âm giữ dấu; số lượng không qua số thực | `packages/retail-kernel/src/bao-cao-ton.ts#saleQty` · `packages/retail-kernel/src/bao-cao-ton.ts#stockUnitOf` |
| R06 | Phạm vi là các kho có quầy của chi nhánh, tách dòng theo kho; kho tổng không gắn quầy chỉ người không bị giới hạn chi nhánh xem được; báo cáo không mang giá vốn | `apps/api/src/ton-kho/nap.ts#phamVi` |
| R07 | Hàng có ghi trong kỳ mà các cột bù trừ về 0 vẫn nằm trong danh sách kiểm đặc biệt | `packages/retail-kernel/src/bao-cao-ton.ts#movedSummary` · `apps/api/src/ton-kho/bao-cao.ts#phatSinhAction` |

## Ghi công

- gh:Thuy2k, gh:H-Joyy — làm ra luật trong hoanganh8389/open-pos@104b3075

## Lịch sử

- 2026-12-27: hồi cứu (origin retrospective) từ hoanganh8389/open-pos@104b3075; không tính là bằng chứng native (UIU-05b).

## Nguồn

- `packages/retail-kernel/src/bao-cao-ton.ts`
- `apps/api/src/ton-kho/chung-tu.ts`
- `apps/api/src/ton-kho/nap.ts`
- `apps/api/src/ton-kho/bao-cao.ts`
