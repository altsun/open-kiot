---
silk: bizcity_silk_thread@1
id: retail.counter-landing
title: Đăng nhập vào thẳng máy bán
intent: Người đứng quầy mở máy là bán được ngay: đăng nhập xong ở máy bán, không lạc vào khung quản trị, không bị đẩy ra giữa ca.
keywords: [dang-nhap, dang-xuat, phien, khung-quan-tri, thu-ngan, may-ban]
version: 0.1.0
language: vi
repo: hoanganh8389/open-kiot
commit: 1ddcf0f44cca006431719b0f0832b90e4154fe25
updated: 2026-12-28
origin: native
spec: proposed
implementation: partial
verification: none
acceptance: not-recorded
sharing: repo
related: [retail.counter-scope]
contributors: [gh:Thuy2k]
---

<!-- sinh bằng silk.mjs new (việc L4-VAO-MAY-BAN); trạng thái để mức thấp nhất, nâng khi có bằng chứng -->

# Silk — Đăng nhập vào thẳng máy bán

## Ý định

Người đứng quầy mở máy là bán được ngay: đăng nhập xong ở máy bán, không lạc vào khung quản trị, không bị đẩy ra giữa ca.

## Quy tắc hiện hành

| ID | Quy tắc | Nguồn |
|---|---|---|
| R01 | Người không có quyền quản trị nào thì địa chỉ trống hay địa chỉ của khung quản trị đều về máy bán; người quản lý, người xem kế toán vẫn vào khung quản trị; máy chủ vẫn chặn từng việc theo quyền | `apps/web/src/model/admin-access.ts#canUseAdmin` · `apps/web/src/view/AdminGate.tsx#AdminGate` |
| R02 | Đăng xuất ở máy bán thì về màn đăng nhập; tải lại hay bấm lùi vẫn ở đó | `apps/web/src/view/AuthGate.tsx#AuthGate` |
| R03 | Máy dùng mỗi ngày giữ phiên tới 30 ngày; bỏ máy quá 14 ngày thì phải đăng nhập lại | `apps/web/src/controller/useSession.ts` |
| R04 | Cửa hàng nào cũng có sẵn vai Thu ngân với đủ quyền bán, không có quyền cấu hình | `apps/api/src/authz.ts` |

## Ghi công

- gh:Thuy2k — làm ra luật trong hoanganh8389/open-pos@104b3075

## Nguồn

- `apps/web/src/model/admin-access.ts`
- `apps/web/src/view/AdminGate.tsx`
- `apps/web/src/view/AuthGate.tsx`
- `apps/web/src/controller/useSession.ts`
- `apps/api/src/authz.ts`
