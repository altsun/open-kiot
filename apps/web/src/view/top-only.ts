// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:11 PM Johnny Chu - Chu Hoàng Anh] L1-BILLZ-DON — VIEW hộp có hộp con: mọi hộp của bộ khung cùng nghe phím Esc trên cửa sổ, nên một lần bấm đóng cả hai. Bọc onClose để chỉ hộp trên cùng đóng.
export const topOnly = (onClose: () => void) => () => {
  if (document.querySelectorAll('[role="dialog"], [role="alertdialog"]').length < 2) onClose();
};
