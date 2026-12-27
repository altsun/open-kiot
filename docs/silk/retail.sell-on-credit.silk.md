---
silk: bizcity_silk_thread@1
id: retail.sell-on-credit
title: Thu tiền và bán ghi nợ tại quầy
intent: Mỗi đơn ghi rõ đã thu bao nhiêu và khách còn nợ bao nhiêu; chỉ ghi nợ khi cửa hàng cho phép và biết ai nợ; mỗi khoản thu có một mã cố định để Kế toán không ghi tiền hai lần. Số dư và thu nợ thuộc Kế toán.
keywords: [ghi nợ, bán nợ, công nợ, đã thu, còn nợ, mã khoản thu, collectionId, sell on credit, POS]
version: 0.1.0
language: vi
repo: hoanganh8389/open-kiot
commit: 490de433dd6a21ff2d0e2a2583c51e28e99c0bcf
updated: 2026-12-27
origin: retrospective
spec: proposed
implementation: partial
verification: none
acceptance: not-recorded
sharing: repo
related: [retail.shift-cash, retail.line-money]
contributors: [gh:H-Joyy]
---

<!-- sinh bằng silk.mjs new (việc L2-NO); trạng thái để mức thấp nhất, nâng khi có bằng chứng -->

# Silk — Thu tiền và bán ghi nợ tại quầy

## Ý định

Mỗi đơn ghi rõ đã thu bao nhiêu và khách còn nợ bao nhiêu; chỉ ghi nợ khi cửa hàng cho phép và biết ai nợ; mỗi khoản thu có một mã cố định để Kế toán không ghi tiền hai lần. Số dư và thu nợ thuộc Kế toán.

## Quy tắc hiện hành

| ID | Quy tắc | Nguồn |
|---|---|---|
| R01 | Đã thu + còn nợ = tổng đơn; nợ không vượt tổng; có nợ thì không có tiền thối; ghi nợ không phải một hình thức thu; mỗi hình thức một dòng | `packages/retail-kernel/src/quote.ts#settlePayments` · `db/migrations/0210_kiot_ban_no.sql` |
| R02 | Cửa hàng bật mới bán ghi nợ được, mặc định tắt (DEBT_OFF); đã bật thì người có quyền bán là đủ, không cần quyền riêng | `apps/api/src/ban-hang/khach-va-quyen.ts#buyerOf` · `apps/api/src/actions/cai-dat-ban.ts#saleRuleSetAction` |
| R03 | Đơn có nợ phải biết ai nợ: đủ tên và SĐT, khách lẻ nhập tên + SĐT thì mã khách là SĐT, mã khách phải có trong danh mục khách | `packages/retail-kernel/src/quote.ts#resolveBuyer` |
| R04 | Mỗi khoản thu của đơn có mã do Kiot cấp, duy nhất theo doanh nghiệp, không đổi qua các version chứng từ; dòng thu chỉ thêm, không sửa | `apps/api/src/ban-hang/ghi.ts#collectionIds` · `db/migrations/0209_kiot_ma_khoan_thu.sql` |

## Ghi công

- gh:H-Joyy — làm ra luật trong hoanganh8389/open-ketoan@c9513eb9dae48f766b0a032d4a9c14f342322d81

## Lịch sử

- 2026-12-27: hồi cứu (origin retrospective) từ hoanganh8389/open-ketoan@c9513eb9dae48f766b0a032d4a9c14f342322d81; không tính là bằng chứng native (UIU-05b).

## Nguồn

- `packages/retail-kernel/src/quote.ts`
- `db/migrations/0210_kiot_ban_no.sql`
- `apps/api/src/ban-hang/khach-va-quyen.ts`
- `apps/api/src/actions/cai-dat-ban.ts`
- `apps/api/src/ban-hang/ghi.ts`
- `db/migrations/0209_kiot_ma_khoan_thu.sql`
