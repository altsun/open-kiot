---
silk: bizcity_silk_thread@1
id: retail.counter-landing
title: Đăng nhập vào thẳng máy bán
intent: Người đứng quầy mở máy là bán được ngay: đăng nhập xong ở máy bán, không lạc vào khung quản trị, không bị đẩy ra giữa ca.
keywords: [dang-nhap, dang-xuat, phien, khung-quan-tri, thu-ngan, may-ban]
version: 0.1.0
language: vi
repo: hoanganh8389/open-kiot
commit: a13f17351167b1818165f57d7539fb1ba2b4a7be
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
| R01 | Đăng nhập ở địa chỉ trống là vào máy bán; người không có quyền quản trị nào mở khung quản trị thì cũng về máy bán, người quản lý và người xem kế toán mở được; người không vào được thì không thấy menu Quản trị ở đầu trang; máy chủ vẫn chặn từng việc theo quyền | `apps/web/src/model/admin-access.ts#canUseAdmin` · `apps/web/src/controller/shell/admin-access.ts#useAdminAllowed` · `apps/web/src/view/AdminGate.tsx#AdminGate` |
| R02 | Đăng xuất ở máy bán thì về màn đăng nhập; tải lại hay bấm lùi vẫn ở đó | `apps/web/src/view/AuthGate.tsx#AuthGate` |
| R03 | Máy dùng mỗi ngày giữ phiên tới 30 ngày; bỏ máy quá 14 ngày thì phải đăng nhập lại | `apps/web/src/controller/useSession.ts` |
| R04 | Cửa hàng nào cũng có sẵn vai Thu ngân với đủ quyền bán, không có quyền cấu hình | `apps/api/src/authz.ts` |

## Ghi công

- gh:Thuy2k — làm ra luật trong hoanganh8389/open-pos@104b3075

## Kiểm chứng

| Quy tắc | Vai | Tệp | Ca |
|---|---|---|---|
| R01 | positive | `apps/web/e2e/vao-may-ban.e2e.ts` | thu ngân đăng nhập ở địa chỉ trống hay địa chỉ quản trị đều về máy bán; đang bán mà gõ địa chỉ quản trị cũng về |
| R01 | negative | `apps/web/test/admin-access.test.ts` | người chỉ có quyền bán thì không ở khung quản trị, kể cả khi xem được giá và mặt hàng; quản lý, người xem kế toán thì được |
| R01 | positive | `apps/web/e2e/vao-may-ban.e2e.ts` | quản lý đăng nhập cũng vào máy bán, và vẫn mở được khung quản trị |
| R01 | positive | `apps/web/e2e/khung.e2e.ts` | đầu trang: tên cửa hàng, thẻ nhân viên; menu mở / đóng, bấm ngoài, Esc trả con trỏ, không tràn mép |
| R02 | positive | `apps/web/e2e/vao-may-ban.e2e.ts` | đăng xuất ở máy bán thì về màn đăng nhập; tải lại hay bấm lùi vẫn ở đó, đăng nhập lại thì vào máy bán |
| R03 | positive | `apps/api/test/phien-ca-ban.test.ts` | mở máy mỗi ngày trong 29 ngày thì không phải đăng nhập lại; bỏ máy quá 14 ngày thì phải |
| R03 | negative | `apps/api/test/phien-ca-ban.test.ts` | mở máy mỗi ngày trong 29 ngày thì không phải đăng nhập lại; bỏ máy quá 14 ngày thì phải |
| R04 | positive | `apps/api/test/dang-nhap.test.ts` | đúng mật khẩu ⇒ vé; me trả đúng vai; quyền Kiot theo vai |

## Nguồn

- `apps/web/src/model/admin-access.ts`
- `apps/web/src/view/AdminGate.tsx`
- `apps/web/src/controller/shell/admin-access.ts`
- `apps/web/src/view/shell/AdminMenu.tsx`
- `apps/web/src/view/AuthGate.tsx`
- `apps/web/src/controller/useSession.ts`
- `apps/api/src/authz.ts`
- Nguồn luật: `hoanganh8389/open-pos@104b3075:includes/class-tgs-pos-login.php`, `hoanganh8389/open-pos@104b3075:include/class-tmdpos-init.php`

## Khác hệ cũ

- Open POS chuyển hướng từ wp-admin và wp-login; Kiot có một cửa đăng nhập và một khung quản trị riêng, luật áp vào khung đó.
- Open POS giữ phiên 60 ngày; Kiot theo lõi: tối đa 30 ngày, bỏ máy 14 ngày thì đăng nhập lại.
- Địa chỉ đang mở ở màn khác của máy bán (đơn hàng, ca) được giữ sau khi đăng nhập lại, không ép về màn bán.
