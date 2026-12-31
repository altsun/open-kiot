// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2027-01-01 12:22 AM Johnny Chu - Chu Hoàng Anh] L1-GIAO-DIEN-2 — MỘT chỗ khai màu, chữ, bo góc của máy bán theo mockup kiểu OpenPOS đã duyệt: đè giá trị biến của ui-kit, không đổi tên. Nạp SAU kiểu của lõi, TRƯỚC themeCss / accentCss để giao diện theo mùa và màu riêng của cửa hàng vẫn ăn.
import { TOKENS_CSS } from '@bizcity/web-shell/ui-kit-tokens';
import { UI_KIT_CSS } from '@bizcity/web-shell/ui-kit-css';

/** Biến --ks-*: tính từ màu chính nên đổi theo giao diện của cửa hàng, không có mã màu xanh cố định. */
export const KIOT_CSS = `:root{
--background:#dbe8f6;--card:#ffffff;--popover:#ffffff;--muted:#ebf2fb;--accent:#ebf2fb;
--border:#c3d1e2;--input:#9bb9da;--border-strong:#9bb9da;
--foreground:#1b2b3d;--muted-foreground:#51647a;--subtle-foreground:#5f7186;
--primary:#1f5fc4;--primary-hover:#14508f;--primary-soft:#ebf2fb;--primary-foreground:#ffffff;
--success:#12794a;--success-soft:#dcf3e6;--warning:#8a4b08;--warning-soft:#fdf0d5;--destructive:#b42318;--destructive-soft:#fbe3e1;--info:#14508f;
--overlay:rgba(18,40,66,.46);--shadow:0 14px 34px rgba(20,50,90,.24);
--font-sans:Manrope,"Segoe UI",system-ui,Roboto,sans-serif;
--fs-xs:12px;--fs-sm:13px;--fs-md:14px;--fs-lg:15px;--fs-xl:18px;--fs-2xl:22px;
--radius:8px;--radius-sm:4px;--radius-lg:8px;--control:36px;--control-sm:34px;
--ks-frame:color-mix(in srgb,var(--primary) 44%,var(--card));
--ks-line:color-mix(in srgb,var(--primary) 18%,var(--card));
--ks-head:color-mix(in srgb,var(--primary) 10%,var(--card));
--ks-tab:color-mix(in srgb,var(--primary) 18%,var(--card));
--ks-th:color-mix(in srgb,var(--primary) 21%,var(--card));
--ks-th-text:color-mix(in srgb,var(--primary-hover) 78%,#000);
--ks-pay:#13804e;--ks-pay-hover:#0f6a40}
@media (max-width:640px){:root{--control:44px;--control-sm:42px}}`;

/** Kiểu nền của mọi trang: lõi trước, máy bán đè sau. */
export const BASE_CSS = TOKENS_CSS + UI_KIT_CSS + KIOT_CSS;
