// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 04:01 PM Johnny Chu - Chu Hoàng Anh] L1-BAN2 — chữ của ghi chú tổng, nguồn bán, khối tổng tiền, tiếng Việt (gộp vào vùng kiot-sale; tiếng Anh ở extras-en.ts phải đủ khoá).
export const extrasVi = {
  source: 'Nguồn bán',
  note_total: 'Ghi chú tổng',
  note_big: 'Ghi chú tổng (mở rộng)',
  note_ph: 'Ghi chú hoá đơn…',
  note_expand: 'Mở rộng',
  note_expand_title: 'Mở rộng để nhập ghi chú dài',
  note_desc: 'Ghi chú của hoá đơn, in trên bill và gửi kèm đơn.',
  note_count: '{n}/{max} ký tự',
  note_done: 'Xong',
  ship_pays: 'Tiền ship khách trả', ship_hint: 'Thu hộ bên giao, không vào tổng đơn và hoá đơn. Shop trả ship thì để trống.', ship_outside: 'Tiền ship thu hộ (ngoài tổng)',
  ship_no_qr: 'Có tiền ship khách trả: thu bằng Tiền mặt hoặc Đa hình thức (QR chờ tiền không thu được ship).', ship_short: 'Tiền ship phải thu ngay bằng tiền mặt, chuyển khoản hoặc thẻ: còn thiếu {amount}',
  sum_goods: 'Tiền hàng',
  sum_discount: 'Chiết khấu',
  sum_tax: 'Trong đó thuế',
  sum_fold: 'Thu gọn',
  sum_unfold: 'Xem đủ',
  sum_items: '{n} mã hàng',
  repriced: 'Đã cập nhật giá mới cho {n} mã trong giỏ: {skus}',
  focus_on: 'Toàn cảnh', focus_off: 'Thoát toàn cảnh', focus_hint: 'Toàn cảnh: thu gọn phần đầu và giữ khu vực thanh toán',
  send_unsure: 'Chưa nhận được trả lời của máy chủ. Bấm Gửi lại: không ghi hai lần.', send_again: 'Gửi lại',
  send_expired: 'Lần gửi trước chưa rõ kết quả và đã quá lâu để gửi lại. Xem lại danh sách rồi hãy ghi lần mới.',
  ot_vat: 'Hoá đơn VAT', ot_tech_fail: 'Đơn {no}: chưa phát hành được hoá đơn do lỗi kỹ thuật. Gửi lại ở màn Gửi thuế hoặc màn Đơn hàng.', ot_send: 'Hoá đơn điện tử', ot_retry: 'Gửi lại hoá đơn', ot_cqt: 'Gửi lại CQT · {no}', ot_done: 'Đã lên thuế · {no}', ot_pdf: 'PDF hoá đơn', ot_pdf_title: 'Hoá đơn {no}',
  source_gone: 'Nguồn bán "{name}" đã ngừng dùng. Hoá đơn chuyển sang "{to}", xem lại tổng tiền.',
  line_no_price: '0 · chưa khai giá', line_no_price_hint: 'ĐVT này chưa khai giá trong bảng giá, chưa bán được', line_no_tax: 'chưa khai', line_no_tax_hint: 'Mã hàng này chưa khai thuế suất trong danh mục, không ra đơn được', untaxed_n: 'Có {n} mã chưa khai thuế, chưa bán được.',
  blocked_min_total: 'Tổng đơn phải từ {min}đ.',
  not_for_sale: 'Không được bán', add_not_for_sale: '{name} được quy định không được bán, chỉ dùng xuất điều chỉnh.', 'err.ITEM_NOT_FOR_SALE': '{line} được quy định không được bán', 'err.ITEM_NOT_FOR_SALE.hint': 'Mặt hàng chỉ dùng xuất điều chỉnh. Bỏ dòng này rồi thanh toán lại.',
  lot_scan: '{name}: {lot}', lot_no: 'Lô {no}', lot_no_exp: 'không khai hạn', lot_left: 'HSD {date} (còn {n} ngày)', lot_today: 'HSD {date} (hết hạn hôm nay)', lot_expired: 'HSD {date} (đã quá hạn {n} ngày)', lot_qty: 'tồn lô {qty}', lot_none: 'lô không còn tồn ở kho này',
  // [2026-12-28 10:47 AM Johnny Chu - Chu Hoàng Anh] L2-HIEU-UNG
  fx_on: 'Hiệu ứng: Bật', fx_off: 'Hiệu ứng: Tắt', fx_off_hint: 'Tắt hiệu ứng động. Máy này nhớ lựa chọn.', fx_on_hint: 'Bật hiệu ứng động của giao diện (tuyết rơi, trống đồng xoay…).',
} as const;
