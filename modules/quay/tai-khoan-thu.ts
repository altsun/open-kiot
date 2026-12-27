// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer module
// [2026-12-27 11:44 PM Johnny Chu - Chu Hoàng Anh] L4-NH — tài khoản ngân hàng nhận tiền của từng hình thức. open-ketoan@e387cf7f4:modules/pos/api/sales-report.ts:368 lấy payment_methods.bank_account_code; Kiot khai riêng, có thể khác nhau theo chi nhánh.
import { defineEntity, field } from '@bizcity/platform/entity/entity';
import { defineScreen } from '@bizcity/platform/entity/screen';

export const TaiKhoanThu = defineEntity({
  key: 'kiot.tai-khoan-thu', label: 'Tài khoản nhận tiền', class: 'record', storage: { table: 'kiot_tai_khoan_thu' }, path: '/api/v1/kiot/tai-khoan-thu',
  permissions: { read: 'kiot:cau-hinh-xem', write: 'kiot:cau-hinh-sua' },
  fields: {
    chi_nhanh: field.code('Chi nhánh (trống = mọi chi nhánh)', { upper: true, default: '', pattern: /^$|^[A-Z0-9_.-]{1,20}$/, patternMessage: 'Mã chi nhánh như ở Quầy bán, hoặc để trống' }),
    hinh_thuc: field.enum('Hình thức', ['CK', 'QR', 'POS']),
    tai_khoan: field.text('Ngân hàng, số tài khoản', { max: 60, search: true, pattern: /\S/, patternMessage: 'Ghi tên ngân hàng và số tài khoản' }),
  },
});
export const ManTaiKhoanThu = defineScreen({
  entity: 'kiot.tai-khoan-thu', views: ['list', 'form', 'detail'], searchable: ['tai_khoan'], filters: ['chi_nhanh', 'hinh_thuc'],
  actions: ['create', 'update'], export: true, activities: true, menu: { group: 'kiot', label: 'Tài khoản nhận tiền', order: 23 },
});
