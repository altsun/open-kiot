// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer module
// [2026-12-28 01:33 AM Johnny Chu - Chu Hoàng Anh] L3-VOUCHER-GIAY — loại voucher giấy cửa hàng nhận (open-pos@104b3075:includes/class-tgs-pos-payment-method.php:96-114 khai cứng hai loại 20K, 37K; Kiot cho khai ở màn cài đặt).
import { defineEntity, field } from '@bizcity/platform/entity/entity';
import { defineScreen } from '@bizcity/platform/entity/screen';

export const VoucherGiay = defineEntity({
  key: 'kiot.voucher-giay', label: 'Voucher giấy', class: 'record', storage: { table: 'kiot_voucher_giay' }, path: '/api/v1/kiot/voucher-giay',
  permissions: { read: 'kiot:cau-hinh-xem', write: 'kiot:cau-hinh-sua' },
  fields: {
    ma: field.code('Mã loại', { upper: true, unique: true, pattern: /^[A-Z0-9_-]{1,20}$/, patternMessage: 'Mã loại: chữ hoa không dấu, số, - _ (tối đa 20 ký tự)' }),
    ten: field.text('Tên trên bill', { max: 120, search: true }),
    menh_gia: field.money('Mệnh giá một tờ', { min: 1, scale: 0 }),
    hinh_thuc_kt: field.text('Mã hình thức thanh toán bên Kế toán (trống = VOUCHER)', { max: 32, default: '', pattern: /^[A-Za-z0-9_-]{0,32}$/, patternMessage: 'Mã hình thức: chữ không dấu, số, - _' }),
    chi_nhanh: field.code('Chi nhánh nhận (trống = mọi chi nhánh)', { upper: true, default: '', pattern: /^$|^[A-Z0-9_.-]{1,20}$/, patternMessage: 'Mã chi nhánh như ở Quầy bán, hoặc để trống' }),
    dang_dung: field.bool('Đang nhận', { default: true }),
  },
});
export const ManVoucherGiay = defineScreen({
  entity: 'kiot.voucher-giay', views: ['list', 'form', 'detail'], searchable: ['ma', 'ten'], filters: ['chi_nhanh', 'dang_dung'],
  actions: ['create', 'update'], export: true, activities: true, menu: { group: 'kiot', label: 'Voucher giấy', order: 33 },
});
