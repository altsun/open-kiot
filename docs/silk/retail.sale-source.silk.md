---
silk: bizcity_silk_thread@1
id: retail.sale-source
title: Nguồn bán và ghi chú của đơn
intent: Biết đơn đến từ đâu (gần shop, Zalo, sàn…) để lọc và báo cáo theo nguồn, và sửa được ghi chú của đơn đã bán mà không đụng tiền.
keywords: [nguồn bán, kênh bán hàng, ghi chú hoá đơn, bán online, sàn TMĐT]
version: 0.1.0
language: vi
repo: hoanganh8389/open-kiot
commit: 835e381040894cea2183ddc5006784287c8f12ef
updated: 2026-12-27
origin: retrospective
spec: proposed
implementation: partial
verification: none
acceptance: not-recorded
sharing: repo
contributors: [gh:H-Joyy]
---

<!-- sinh bằng silk.mjs new (việc L2-NB); trạng thái để mức thấp nhất, nâng khi có bằng chứng -->

# Silk — Nguồn bán và ghi chú của đơn

## Ý định

Biết đơn đến từ đâu (gần shop, Zalo, sàn…) để lọc và báo cáo theo nguồn, và sửa được ghi chú của đơn đã bán mà không đụng tiền.

## Quy tắc hiện hành

| ID | Quy tắc | Nguồn |
|---|---|---|
| R01 | Đơn không chọn nguồn là Gần shop, kể cả khi nguồn này đã ngừng dùng; chọn thì khớp mã trước rồi tên, không kể hoa thường | `packages/retail-kernel/src/sale-source.ts#matchSaleSource` |
| R02 | Nguồn lạ hoặc đã ngừng dùng thì không lập đơn; thu ngân chọn lại | `apps/api/src/ban-hang/nguon-ban.ts#sourceOfSale` |
| R03 | Đơn chụp mã và tên nguồn lúc bán; đổi tên hay ngừng nguồn không đổi đơn cũ | `apps/api/src/ban-hang/nguon-ban.ts#sourceOfSale` · `apps/api/src/ban-hang/ghi.ts#insertSale` |
| R04 | Nguồn không xoá, chỉ ngừng dùng; mã không đổi và không trùng, tên không trùng kể cả khác hoa thường | `apps/api/src/ban-hang/nguon-ban.ts#saveSource` |
| R05 | Sửa ghi chú sau khi bán không đổi tiền, không gửi lại Kế toán, và để lại vết ai sửa từ gì sang gì; chữ không đổi thì không ghi | `apps/api/src/ban-hang/nguon-ban.ts#setSaleNote` |

## Ghi công

- gh:H-Joyy — làm ra luật trong hoanganh8389/open-ketoan@e387cf7f4e566a2bada0737756187175f1f35705

## Lịch sử

- 2026-12-27: hồi cứu (origin retrospective) từ hoanganh8389/open-ketoan@e387cf7f4e566a2bada0737756187175f1f35705; không tính là bằng chứng native (UIU-05b).

## Nguồn

- `packages/retail-kernel/src/sale-source.ts`
- `apps/api/src/ban-hang/nguon-ban.ts`
- `apps/api/src/ban-hang/ghi.ts`
