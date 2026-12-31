// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-01 10:40 PM Johnny Chu - Chu Hoàng Anh] P1-3 — quyền + vai của Kiot khai qua sổ của lõi (registerModulePermissions / registerRoles), không tự dựng bảng quyền.
//   Khuôn quyền `kiot:<chức-năng>-<động-từ>` (BIZCITY-USERS-ROLES). Quyền rủi ro cao (sửa giá, huỷ đơn, trả hàng, gửi lại kế toán…) không cấp cho khoá API (lõi chặn).
//   Thu ngân chỉ bán và mở / đóng ca; sửa giá, giảm tay, huỷ, trả hàng thuộc quản lý cửa hàng (KB-QUYEN-01, G25).
import { registerModulePermissions, type ModulePermissionDef } from '@bizcity/platform/core/auth';
import { registerRoles } from '@bizcity/platform/core/roles';
import { setupCatalog } from './catalog.js';

export const KIOT_MODULE = 'kiot';

export const KIOT_PERMISSIONS: readonly ModulePermissionDef[] = [
  { key: 'kiot:ban-hang-xem', label: 'Xem đơn bán', risk: 'low' },
  { key: 'kiot:ban-hang-lap', label: 'Bán hàng, thu tiền tại quầy', risk: 'low' },
  { key: 'kiot:gia-sua', label: 'Sửa giá bán tại quầy', risk: 'high' },
  { key: 'kiot:chiet-khau-sua', label: 'Sửa chiết khấu (giảm giá tay) trên đơn', risk: 'high' },
  { key: 'kiot:don-huy', label: 'Huỷ đơn đang chờ tiền chuyển khoản', risk: 'high' },
  // [2026-12-27 12:00 PM Johnny Chu - Chu Hoàng Anh] L2-HUY — ngân hàng báo có: chỉ khoá máy của cổng thanh toán, không vai nào của cửa hàng có (ở module pos ai bán được cũng khai được "ngân hàng báo có")
  { key: 'kiot:qr-bao-co', label: 'Báo tiền chuyển khoản đã về (khoá máy của cổng thanh toán)', risk: 'low' },
  // [2026-12-27 11:12 PM Johnny Chu - Chu Hoàng Anh] L2-ONLINE — đơn online: cửa hàng xử lý; người điều phối chia đơn; bot chỉ dùng khoá máy, không vai nào của cửa hàng có
  { key: 'kiot:don-online', label: 'Xem, lập, xử lý đơn online của cửa hàng', risk: 'low' },
  { key: 'kiot:don-online-chia', label: 'Chia đơn online cho cửa hàng, bật tự chia', risk: 'low' },
  { key: 'kiot:don-online-bot', label: 'Gửi, sửa, huỷ đơn online và hỏi cập nhật (khoá máy của bot bán hàng)', risk: 'low' },
  { key: 'kiot:tra-hang-lap', label: 'Nhận trả / đổi hàng, hoàn tiền', risk: 'high' },
  // [2026-12-27 10:37 AM Johnny Chu - Chu Hoàng Anh] POS-TR — duyệt trả quá hạn (OpenPOS: kế toán trưởng / bộ phận kinh doanh duyệt, POS-RULE-116)
  { key: 'kiot:tra-hang-duyet', label: 'Duyệt trả hàng quá hạn, trả đơn của cửa hàng khác', risk: 'high' },
  // [2026-12-28 12:11 AM Johnny Chu - Chu Hoàng Anh] L2-TRA-DUYET — như open-pos và open-ketoan: máy bán không trả đơn đã lên hoá đơn có mã số thuế, kế toán làm kèm hoá đơn điều chỉnh; không vai cửa hàng nào có sẵn
  { key: 'kiot:tra-hang-hoa-don', label: 'Trả / đổi hàng của đơn đã lên hoá đơn có mã số thuế (kế toán)', risk: 'high' },
  // [2026-12-27 11:07 AM Johnny Chu - Chu Hoàng Anh] L4-QUY — sổ quỹ két (Lane 4): như open-pos, người dùng POS (thu ngân) xem, ghi, xoá khoản tay, cài đặt sổ
  { key: 'kiot:quy-xem', label: 'Xem sổ quỹ két', risk: 'low' },
  { key: 'kiot:quy-ghi', label: 'Ghi / xoá khoản tay, cài đặt sổ quỹ két', risk: 'low' },
  // [2026-12-27 11:38 AM Johnny Chu - Chu Hoàng Anh] L4-CHUYEN-TIEN — danh mục và xác nhận đã nhận tiền do Kế toán gửi; chỉ khoá máy, không vai nào của cửa hàng có
  { key: 'kiot:quy-ke-toan', label: 'Nhận danh mục chuyển tiền và xác nhận nhận tiền từ Open Kế toán (khoá máy liên thông)', risk: 'low' },
  // [2026-12-27 11:50 AM Johnny Chu - Chu Hoàng Anh] L4-CHUYEN-KHO — như vé máy bán open-pos (react-shell.php:573,593): xem, lập, nhận / từ chối; duyệt xuất và huỷ thuộc quản lý
  { key: 'kiot:chuyen-kho-xem', label: 'Xem phiếu chuyển kho', risk: 'low' },
  { key: 'kiot:chuyen-kho-lap', label: 'Lập, sửa nháp phiếu chuyển kho; chuyển giữa hai kho cùng chi nhánh', risk: 'low' },
  { key: 'kiot:chuyen-kho-nhan', label: 'Nhận, bỏ nhận, từ chối hàng chuyển đến', risk: 'low' },
  { key: 'kiot:chuyen-kho-duyet', label: 'Duyệt xuất phiếu chuyển kho sang chi nhánh khác', risk: 'high' },
  { key: 'kiot:chuyen-kho-huy', label: 'Huỷ phiếu chuyển kho', risk: 'high' },
  // [2026-12-27 12:44 PM Johnny Chu - Chu Hoàng Anh] L4-DINH-MUC — chi nhánh đăng ký, quản lý toàn cửa hàng duyệt
  { key: 'kiot:ton-max-xem', label: 'Xem định mức tồn, phiếu đăng ký định mức', risk: 'low' },
  { key: 'kiot:ton-max-lap', label: 'Lập, sửa, gửi, huỷ nháp phiếu đăng ký định mức tồn', risk: 'low' },
  { key: 'kiot:chuyen-kho-chenh-lech', label: 'Lập biên bản chênh lệch cho phần chuyển kho chưa về', risk: 'high' },
  { key: 'kiot:de-nghi-chuyen-xem', label: 'Xem đề nghị điều chuyển', risk: 'low' },
  { key: 'kiot:de-nghi-chuyen-lap', label: 'Lập, sửa, huỷ đề nghị điều chuyển của chi nhánh', risk: 'low' },
  { key: 'kiot:de-nghi-chuyen-duyet', label: 'Duyệt, từ chối đề nghị điều chuyển và lập phiếu chuyển kho nháp', risk: 'high' },
  { key: 'kiot:xuat-dc-xem', label: 'Xem phiếu xuất điều chỉnh', risk: 'low' },
  { key: 'kiot:xuat-dc-lap', label: 'Lập phiếu xuất điều chỉnh, trừ tồn kho của chi nhánh', risk: 'low' },
  { key: 'kiot:xuat-dc-huy', label: 'Huỷ phiếu xuất điều chỉnh, cộng lại tồn', risk: 'high' },
  { key: 'kiot:ke-kiem-sua', label: 'Sắp xếp kệ kiểm kho của chi nhánh', risk: 'low' },
  { key: 'kiot:ton-max-duyet', label: 'Duyệt, huỷ phiếu đăng ký và ghi định mức tồn', risk: 'high' },
  // [2026-12-27 05:19 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-MC — như vé máy bán open-pos: ai bán được thì xem, phát hành, gửi lại được
  { key: 'kiot:hoa-don-xem', label: 'Xem hoá đơn điện tử, danh sách gửi thuế', risk: 'low' },
  { key: 'kiot:hoa-don-lap', label: 'Phát hành, gửi lại hoá đơn điện tử của đơn bán', risk: 'low' },
  { key: 'kiot:hoa-don-sua', label: 'Tự ghi số hoá đơn, nhập hoá đơn thay thế, sửa ngày hoá đơn', risk: 'high' },
  // [2026-12-28 11:05 PM Johnny Chu - Chu Hoàng Anh] P-OFF-MAY-CHU — đơn lập lúc mất mạng lệch số hoặc thiếu tồn: quản lý xem rồi mới sang Kế toán
  { key: 'kiot:mat-mang-duyet', label: 'Duyệt đơn bán lúc mất mạng bị lệch', risk: 'high' },
  { key: 'kiot:ca-mo', label: 'Mở ca, khai tiền đầu ca', risk: 'low' },
  { key: 'kiot:ca-khoa', label: 'Đóng ca, đếm tiền', risk: 'low' },
  { key: 'kiot:danh-muc-sua', label: 'Sửa danh mục hàng, bảng giá của cửa hàng', risk: 'high' },
  // [2026-12-15 02:13 PM Johnny Chu - Chu Hoàng Anh] P3-1c — nhập tồn đầu kỳ / kiểm kê: đổi số tồn ⇒ rủi ro cao, chỉ quản lý
  // [2026-12-27 12:28 PM Johnny Chu - Chu Hoàng Anh] L4-TON — báo cáo tồn, sổ kho, thẻ kho: số lượng và giá bán, không giá vốn; thu ngân xem được như vé open-pos
  { key: 'kiot:ton-kho-xem', label: 'Xem báo cáo tồn, sổ kho, thẻ kho', risk: 'low' },
  { key: 'kiot:ton-kho-sua', label: 'Nhập tồn đầu kỳ, điều chỉnh tồn sau kiểm kê', risk: 'high' },
  { key: 'kiot:cau-hinh-xem', label: 'Xem cấu hình cửa hàng', risk: 'low' },
  { key: 'kiot:cau-hinh-sua', label: 'Sửa cấu hình cửa hàng, quầy, kết nối', risk: 'high' },
  { key: 'kiot:ke-toan-xem', label: 'Xem trạng thái gửi chứng từ kế toán', risk: 'low' },
  { key: 'kiot:ke-toan-gui', label: 'Gửi lại, tạm dừng, tiếp tục gửi chứng từ kế toán', risk: 'high' },
  // [2026-12-27 09:39 AM Johnny Chu - Chu Hoàng Anh] SR-K2A — chỉ khoá máy của Open Kế toán giữ quyền này (rủi ro "low" vì lõi không cấp quyền rủi ro cao cho khoá API); chỉ có tác dụng khi trục đã giao cho Kế toán
  { key: 'kiot:lien-thong-nhan', label: 'Nhận lệnh cấp quyền từ Open Kế toán (khoá máy liên thông)', risk: 'low' },
];

// [2026-12-02 01:05 AM Johnny Chu - Chu Hoàng Anh] P2-2a — thu ngân xem danh mục (tìm hàng khi bán); quản lý sửa danh mục cục bộ (catalog:write).
const CASHIER = ['kiot:ban-hang-xem', 'kiot:ban-hang-lap', 'kiot:ca-mo', 'kiot:ca-khoa', 'catalog:read', 'kiot:quy-xem', 'kiot:quy-ghi', 'kiot:chuyen-kho-xem', 'kiot:chuyen-kho-lap', 'kiot:chuyen-kho-nhan', 'kiot:ton-kho-xem', 'kiot:ton-max-xem', 'kiot:ton-max-lap', 'kiot:de-nghi-chuyen-xem', 'kiot:de-nghi-chuyen-lap', 'kiot:xuat-dc-xem', 'kiot:xuat-dc-lap', 'kiot:ke-kiem-sua', 'kiot:hoa-don-xem', 'kiot:hoa-don-lap', 'kiot:don-online']; // [2026-12-27 11:50 AM Johnny Chu - Chu Hoàng Anh] L4-CHUYEN-KHO — thêm chuyển kho ·  [2026-12-27 11:07 AM Johnny Chu - Chu Hoàng Anh] L4-QUY — thêm kiot:quy-xem, kiot:quy-ghi

export const KIOT_ROLES = [
  { key: 'kiot_thu_ngan', label: 'Thu ngân', permissions: CASHIER },
  {
    key: 'kiot_quan_ly',
    label: 'Quản lý cửa hàng',
    permissions: [...CASHIER, 'kiot:gia-sua', 'kiot:chiet-khau-sua', 'kiot:don-huy', 'kiot:don-online-chia', 'kiot:tra-hang-lap', 'kiot:tra-hang-duyet', 'kiot:mat-mang-duyet', 'kiot:danh-muc-sua', 'kiot:ton-kho-sua', 'kiot:chuyen-kho-duyet', 'kiot:chuyen-kho-huy', 'kiot:chuyen-kho-chenh-lech', 'kiot:ton-max-duyet', 'kiot:de-nghi-chuyen-duyet', 'kiot:xuat-dc-huy', 'kiot:hoa-don-sua',
      'kiot:cau-hinh-xem', 'kiot:ke-toan-xem', 'catalog:write'],
  },
  // [2026-12-31 07:10 PM Johnny Chu - Chu Hoàng Anh] P-OFF-DUYET — chủ dự án quyết 30/12/2026: kế toán cũng duyệt được đơn lập lúc mất mạng. Chỉ đủ quyền để xem đơn và duyệt, không bán, không trả hàng
  { key: 'kiot_ke_toan', label: 'Kế toán', permissions: ['kiot:ban-hang-xem', 'kiot:mat-mang-duyet'] },
] as const;

let registered = false;

// [2026-12-01 11:20 PM Johnny Chu - Chu Hoàng Anh] P1-4 — tự đăng ký khi nạp tệp: module (defineEntity) khai quyền kiot:* phải thấy sổ quyền đã có.
/** Đăng ký một lần cho mỗi tiến trình (lõi báo lỗi khi khai trùng). */
export function registerKiotAuthz(): void {
  if (registered) return;
  setupCatalog(); // quyền catalog:* phải có trong sổ trước khi khai vai dùng chúng
  registerModulePermissions(KIOT_MODULE, KIOT_PERMISSIONS);
  registerRoles(KIOT_MODULE, KIOT_ROLES.map((r) => ({ ...r, permissions: [...r.permissions] })));
  registered = true;
}
registerKiotAuthz();
