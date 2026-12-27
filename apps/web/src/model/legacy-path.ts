// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 02:36 AM Johnny Chu - Chu Hoàng Anh] L1-DUONG-CU — MODEL thuần: địa chỉ OpenPOS đã lưu ở máy quầy (/pos/<màn>) mở đúng màn của Kiot. PORT open-pos@104b3075:react/src/app/router.tsx:55-102.
import { BANK_TXN_HASH } from './bank-txn/api';
import { QR_SETUP_HASH } from './qr-config/api';
import { OVERVIEW_HASH } from './report/overview';
import { reportHash } from './report/route';
import { CUSTOMERS_HASH, EINVOICES_HASH, FUND_HASH, LOOKUP_HASH, NEW_STOCK_MOVE_HASH, NEW_TRANSFER_HASH, ORDERS_HASH, RETURNS_HASH, SALE_HASH, SHIFT_HASH, STOCK_MOVE_HASH, stockMoveTabHash, TRANSFER_HASH } from './route';
import { SETTINGS_HASH } from './settings/doc-code';
import { stockHash } from './stock/route';
import { TRAINING_HASH } from './training';

export const LEGACY_BASE = '/pos';
const SCREENS: Readonly<Record<string, string>> = {
  '': SALE_HASH, sale: SALE_HASH, orders: ORDERS_HASH, returns: RETURNS_HASH, customers: CUSTOMERS_HASH, 'customer-lookup': LOOKUP_HASH, overview: OVERVIEW_HASH, shift: SHIFT_HASH,
  'sales-report': reportHash('dong'), 'sales-summary': reportHash('phieu'), 'sales-collection': reportHash('thu'), 'category-sales': reportHash('nhom'), 'daily-sales': reportHash('ngay'), 'selling-policies': reportHash('cs'), 'cskh-log': reportHash('cskh'),
  settings: SETTINGS_HASH, 'activity-log': `${SETTINGS_HASH}/nhat-ky`, 'shop-theme': `${SETTINGS_HASH}/giao-dien`, training: TRAINING_HASH, payments: BANK_TXN_HASH, 'einvoice-status': EINVOICES_HASH, 'qr-config': QR_SETUP_HASH,
  'internal-transfers': STOCK_MOVE_HASH, 'transfer-requests': STOCK_MOVE_HASH, 'transfer-log': stockMoveTabHash('nhat-ky'), 'internal-transfer-report': stockMoveTabHash('bao-cao'), 'transfer-request-form': NEW_STOCK_MOVE_HASH,
  'cash-fund': FUND_HASH, 'money-transfer': TRANSFER_HASH, 'money-transfer-create': NEW_TRANSFER_HASH,
  'stock-report': stockHash('ton'), 'stock-ledger': stockHash('so'), 'stock-card': stockHash('the'), 'adjustment-export': stockHash('dc'), 'stock-max-existing': stockHash('max'), 'stock-max-new': stockHash('max-moi'), 'shelf-layout': stockHash('ke'),
};

/**
 * Địa chỉ của Kiot thay cho một địa chỉ OpenPOS; null khi không phải địa chỉ OpenPOS.
 * Địa chỉ /pos/ đã có phần # là địa chỉ của Kiot, giữ nguyên. Màn không có thì trả địa chỉ lạ để báo 404, không mở nhầm màn khác.
 */
export function legacyHash(path: string, search: string, hash: string): string | null {
  if (hash || !(path === LEGACY_BASE || path.startsWith(`${LEGACY_BASE}/`))) return null;
  const name = path.slice(LEGACY_BASE.length).replace(/^\/+|\/+$/g, ''), q = new URLSearchParams(search);
  // số phiếu của WordPress không có trong Kiot: mở danh sách, không mở form trống như thể đang sửa phiếu đó
  if (name === 'transfer-request-form' && q.has('edit_po_id')) return STOCK_MOVE_HASH;
  if (name === 'money-transfer-create' && q.has('edit_ct_id')) return TRANSFER_HASH;
  if (name === 'stock-card') return stockHash('the', q.get('sku') ?? '');
  if (name === '' || name === 'sale') return `${SALE_HASH}${search}`;
  return Object.hasOwn(SCREENS, name) ? SCREENS[name]! : `#/${encodeURIComponent(name)}`;
}
