// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer module
// [2026-12-27 11:30 PM Johnny Chu - Chu Hoàng Anh] L4-HCL — nhóm hàng chiến lược do cửa hàng khai (open-pos@104b3075:include/class-tgs-pos-expiring-products.php:445; OpenPOS đọc bảng global_sci của mạng website).
import { defineEntity, field } from '@bizcity/platform/entity/entity';
import { defineScreen } from '@bizcity/platform/entity/screen';

export const NhomChienLuoc = defineEntity({
  key: 'kiot.nhom-chien-luoc', label: 'Nhóm hàng chiến lược', class: 'record', storage: { table: 'kiot_nhom_chien_luoc' }, path: '/api/v1/kiot/nhom-chien-luoc',
  permissions: { read: 'kiot:ban-hang-xem', write: 'kiot:danh-muc-sua' },
  fields: {
    ma: field.code('Mã nhóm', { upper: true, unique: true, pattern: /^[A-Z0-9_.-]{1,20}$/, patternMessage: 'Mã nhóm: chữ hoa, số, - _ . (tối đa 20 ký tự)' }),
    ten: field.text('Tên nhóm', { max: 120, search: true, default: '' }),
    duong_dan: field.text('Đường dẫn xếp thứ tự (vd 01/02)', { max: 200, default: '' }),
    ngung: field.bool('Ngừng dùng', { default: false }),
  },
});
export const ManNhomChienLuoc = defineScreen({
  entity: 'kiot.nhom-chien-luoc', views: ['list', 'form', 'detail'], searchable: ['ma', 'ten'], filters: ['ngung'],
  actions: ['create', 'update'], export: true, activities: true, menu: { group: 'kiot', label: 'Nhóm hàng chiến lược', order: 32 },
});
