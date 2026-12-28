// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer module
// [2026-12-28 01:42 AM Johnny Chu - Chu Hoàng Anh] L4-KHO-QUA — kho quà (KKM) của chi nhánh. open-ketoan@e387cf7f4:modules/pos/api/catalog.ts warehousesFor khai ở cài đặt bizcity.pos.gift_warehouses.
import { defineEntity, field } from '@bizcity/platform/entity/entity';
import { defineScreen } from '@bizcity/platform/entity/screen';

const CODE = /^[A-Z0-9_.-]{1,20}$/;
export const KhoQua = defineEntity({
  key: 'kiot.kho-qua', label: 'Kho quà', class: 'record', storage: { table: 'kiot_kho_qua' }, path: '/api/v1/kiot/kho-qua',
  permissions: { read: 'kiot:cau-hinh-xem', write: 'kiot:cau-hinh-sua' },
  fields: {
    chi_nhanh: field.code('Chi nhánh', { upper: true, unique: true, pattern: CODE, patternMessage: 'Mã chi nhánh như ở Quầy bán' }),
    kho: field.code('Kho quà', { upper: true, unique: true, pattern: CODE, patternMessage: 'Mã kho quà (KKM) như ở Kế toán' }),
    dang_dung: field.bool('Đang dùng (tắt ⇒ quà trừ kho bán)', { default: true }),
  },
});
export const ManKhoQua = defineScreen({
  entity: 'kiot.kho-qua', views: ['list', 'form', 'detail'], searchable: ['chi_nhanh', 'kho'], filters: ['dang_dung'],
  actions: ['create', 'update'], export: true, activities: true, menu: { group: 'kiot', label: 'Kho quà', order: 24 },
});
