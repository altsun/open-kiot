// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer module
// [2026-12-27 10:06 PM Johnny Chu - Chu Hoàng Anh] L4-TON-VUNG — vùng bán của chi nhánh: chi nhánh cùng vùng xem được tồn của nhau trên máy bán. open-ketoan@e387cf7f4:modules/pos/api/actions/stock-others.ts lấy cấp cha trong danh mục chi nhánh; Kiot chưa có danh mục đó nên khai riêng.
import { defineEntity, field } from '@bizcity/platform/entity/entity';
import { defineScreen } from '@bizcity/platform/entity/screen';

const CODE = /^[A-Z0-9_.-]{1,20}$/;
export const Vung = defineEntity({
  key: 'kiot.vung-ban', label: 'Vùng bán', class: 'record', storage: { table: 'kiot_vung_ban' }, path: '/api/v1/kiot/vung-ban',
  permissions: { read: 'kiot:cau-hinh-xem', write: 'kiot:cau-hinh-sua' },
  fields: {
    chi_nhanh: field.code('Chi nhánh', { upper: true, unique: true, pattern: CODE, patternMessage: 'Mã chi nhánh như ở Quầy bán' }),
    vung: field.code('Vùng', { upper: true, pattern: CODE, patternMessage: 'Mã vùng: chữ hoa, số, - _ . (tối đa 20 ký tự)' }),
    ten: field.text('Tên cửa hàng', { max: 120, search: true, default: '' }),
  },
});
export const ManVung = defineScreen({
  entity: 'kiot.vung-ban', views: ['list', 'form', 'detail'], searchable: ['chi_nhanh', 'ten'], filters: ['vung'],
  actions: ['create', 'update'], export: true, activities: true, menu: { group: 'kiot', label: 'Vùng bán', order: 22 },
});
