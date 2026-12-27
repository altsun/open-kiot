// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 05:00 PM Johnny Chu - Chu Hoàng Anh] L1-BILLZ — bill Z và quà gửi thuế ở màn Đã chốt đơn. Câu theo open-pos@104b3075:react/src/features/checkout/ResultDialog.tsx, core/giftTax.ts.
export const billZVi = {
  bz_title: 'Bill Z (hàng tặng, không khai thuế)', bz_lines: '{code} · {n} dòng',
  bz_gift_tax: 'Lưu ý: quà phải là mã quà không gửi thuế. Đang tặng mã có gửi thuế: {items}. Chọn mã quà của sản phẩm đó; hết quà thì nhờ quản lý lập phiếu chuyển đổi.',
  bz_head: 'Bill Z {code}', bz_head_hint: 'hàng tặng, không khai thuế', bz_move: 'Sang bill Z', bz_move_of: 'Sang bill Z: {name}',
  bz_ask: 'Bỏ gửi thuế sản phẩm này?', bz_ask_text: '{name} sẽ chuyển sang bill Z để xử lý nội bộ. Không chuyển ngược lại được ở quầy.', bz_yes: 'Chuyển sang bill Z', bz_moved: 'Đã chuyển {name} sang bill {code}',
  o_note: 'Ghi chú hoá đơn', o_promos: 'Chương trình khuyến mại của đơn', o_by_code: 'mã', o_gifts: '{n} quà', o_returned: 'Đã hoàn',
};
