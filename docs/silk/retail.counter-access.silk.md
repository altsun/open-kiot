---
silk: bizcity_silk_thread@1
id: retail.counter-access
title: Cấp và thu hồi quyền dùng máy bán ở quầy
intent: Chủ cửa hàng chọn được ai dùng máy bán ở quầy nào, đổi là có hiệu lực ngay, và không bao giờ lỡ tay khoá hết mọi người.
keywords: [người dùng quầy, phân quyền quầy, giới hạn quầy, counter-access]
version: 0.1.0
language: vi
repo: hoanganh8389/open-kiot
commit: fd546d520398f44b274e590d4f5712a3ebf240ef
updated: 2026-12-27
origin: retrospective
spec: proposed
implementation: partial
verification: none
acceptance: not-recorded
sharing: repo
related: [retail.counter-scope]
contributors: [gh:Thuy2k]
---

<!-- sinh bằng silk.mjs new (việc P5-NQ); trạng thái để mức thấp nhất, nâng khi có bằng chứng -->

# Silk — Cấp và thu hồi quyền dùng máy bán ở quầy

## Ý định

Chủ cửa hàng chọn được ai dùng máy bán ở quầy nào, đổi là có hiệu lực ngay, và không bao giờ lỡ tay khoá hết mọi người.

## Quy tắc hiện hành

| ID | Quy tắc | Nguồn |
|---|---|---|
| R01 | Danh sách và công tắc tách nhau: tắt giới hạn thì ai có quyền bán cũng dùng được quầy, danh sách đã chọn giữ lại để bật sau | `db/migrations/0242_kiot_quay_nguoi_tam_mo.sql` · `apps/api/src/cua-hang/nguoi-quay.ts#counterLimitAction` |
| R02 | Đang giới hạn thì chỉ người có tên dùng được, không ngoại lệ cho chủ cửa hàng; cấp và thu hồi có hiệu lực ở lần gọi kế tiếp | `apps/api/src/cua-hang/nguoi-quay.ts#counterUserSetAction` |
| R03 | Đang giới hạn thì danh sách không bao giờ rỗng: không bật khi chưa chọn ai, không thu hồi người cuối cùng, kể cả khi hai người cùng thao tác | `apps/api/src/cua-hang/nguoi-quay.ts#counterUserSetAction` · `apps/api/src/cua-hang/nguoi-quay.ts#counterLimitAction` |
| R04 | Màn cài đặt không phụ thuộc quầy mình đứng được, để người vừa tự khoá mình vẫn mở lại được | `apps/web/src/view/settings/CounterUsersSection.tsx#CounterUsersSection` · `apps/web/src/view/sale/CounterFrame.tsx#CounterFrame` |

## Ghi công

- gh:Thuy2k — làm ra luật trong hoanganh8389/open-pos@104b3075b3cc0cfc26b270f0952d457fd6124586

## Lịch sử

- 2026-12-27: hồi cứu (origin retrospective) từ hoanganh8389/open-pos@104b3075b3cc0cfc26b270f0952d457fd6124586; không tính là bằng chứng native (UIU-05b).

## Nguồn

- `db/migrations/0242_kiot_quay_nguoi_tam_mo.sql`
- `apps/api/src/cua-hang/nguoi-quay.ts`
- `apps/web/src/view/settings/CounterUsersSection.tsx`
- `apps/web/src/view/sale/CounterFrame.tsx`
