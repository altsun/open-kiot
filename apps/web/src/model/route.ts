// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-01 11:35 PM Johnny Chu - Chu Hoàng Anh] P1-4 — MODEL thuần: vị trí nằm trên URL (R-ROUTE): #/<màn>/<view>/<id>?<lọc>. F5 về đúng chỗ. Không React, không fetch.
import type { ScreenRoute } from '@bizcity/web-shell/components';

export interface Location {
  screen: string;
  route: ScreenRoute;
}

const VIEWS = ['list', 'form', 'detail'] as const;

/** "#/kiot.quay/detail/7?q=x" ⇒ { screen: 'kiot.quay', route: { view: 'detail', id: '7', search: 'q=x' } } */
/** Trang quản trị khi chưa chọn màn. Địa chỉ trống là màn bán (OpenPOS: trang chính là Bán hàng). */
export const ADMIN_HASH = '#/quan-tri';
export const isHomeHash = (hash: string): boolean => /^#?\/?(\?|$)/.test(hash);
/** Màn quản trị có mã dạng <mô-đun>.<màn>; ngoài đó là địa chỉ không có. */
export const isAdminHash = (hash: string): boolean => /^#\/?(quan-tri(\/|\?|$)|[^/?]+\.)/.test(hash);

export function parseHash(hash: string): Location {
  const [path = '', search = ''] = hash.replace(/^#\/?/, '').split('?');
  const [screen = '', view = 'list', id] = path.split('/').map(decodeURIComponent);
  if (screen === 'quan-tri') return { screen: '', route: { view: 'list' } };
  const v = (VIEWS as readonly string[]).includes(view) ? (view as ScreenRoute['view']) : 'list';
  return { screen, route: { view: v, ...(id ? { id } : {}), search } };
}

export function hashOf(screen: string, r: ScreenRoute): string {
  const id = r.id ? `/${encodeURIComponent(r.id)}` : '';
  return `#/${encodeURIComponent(screen)}/${r.view}${id}${r.search ? `?${r.search}` : ''}`;
}

/** Đổi lọc / trang của cùng danh sách ⇒ thay lịch sử; mở chỗ khác ⇒ thêm lịch sử. */
export function shouldReplace(from: Location, toScreen: string, to: ScreenRoute): boolean {
  return to.view === 'list' && from.route.view === 'list' && from.screen === toScreen;
}

// [2026-12-27 11:15 AM Johnny Chu - Chu Hoàng Anh] P3-2 — màn bán là màn chuyên dụng ngoài ScreenRenderer (ADR-0006): #/ban-hang
export const SALE_HASH = '#/ban-hang';
// [2026-12-27 11:55 AM Johnny Chu - Chu Hoàng Anh] L1-BILL — màn Đơn hàng: #/don-hang, mở một đơn: #/don-hang/<sale_id> (F5 vẫn đúng đơn)
export const ORDERS_HASH = '#/don-hang';
export const isOrdersHash = (hash: string): boolean => /^#\/?don-hang(\/|\?|$)/.test(hash);
export const SHIFT_HASH = '#/ca';
export const isShiftHash = (hash: string): boolean => /^#\/?ca(\/|\?|$)/.test(hash);
/** Màn Khách hàng: #/khach?q=<chữ tìm>&ma=<khách đang xem>; F5 hoặc quay lại vẫn đúng khách. */
export const CUSTOMERS_HASH = '#/khach';
export const isCustomersHash = (hash: string): boolean => /^#\/?khach(\/|\?|$)/.test(hash);
export const customersHash = (q: string, code: string): string => { const p = new URLSearchParams({ ...(q ? { q } : {}), ...(code ? { ma: code } : {}) }).toString(); return p ? `${CUSTOMERS_HASH}?${p}` : CUSTOMERS_HASH; };
export const customersOf = (hash: string): { q: string; code: string } => { const p = new URLSearchParams(hash.split('?')[1] ?? ''); return { q: p.get('q') ?? '', code: p.get('ma') ?? '' }; };
/** Màn Tra cứu lịch sử toàn quốc. */
export const LOOKUP_HASH = '#/tra-cuu';
export const isLookupHash = (hash: string): boolean => /^#\/?tra-cuu(\/|\?|$)/.test(hash);
/** Màn Hoàn hàng: #/hoan-hang?don=<số đơn>&ma=<sale_id nếu biết>; có đơn thì hộp hoàn mở sẵn. */
export const RETURNS_HASH = '#/hoan-hang';
export const isReturnsHash = (hash: string): boolean => /^#\/?hoan-hang(\/|\?|$)/.test(hash);
export const returnHash = (saleNo: string, saleId?: string): string => `${RETURNS_HASH}?${new URLSearchParams({ don: saleNo, ...(saleId ? { ma: saleId } : {}) })}`;
export const returnOf = (hash: string): { no: string; id: string | null } | null => { const p = new URLSearchParams(hash.split('?')[1] ?? ''), no = p.get('don'); return no ? { no, id: p.get('ma') } : null; };
/** Màn Quản lý quỹ két. */
export const FUND_HASH = '#/quy';
export const isFundHash = (hash: string): boolean => /^#\/?quy(\/|\?|$)/.test(hash);
/** Màn Phiếu chuyển tiền: #/chuyen-tien; ?tao=1 mở form lập, ?sua=<phiếu> mở form sửa. */
export const TRANSFER_HASH = '#/chuyen-tien', NEW_TRANSFER_HASH = `${TRANSFER_HASH}?tao=1`;
export const isTransferHash = (hash: string): boolean => /^#\/?chuyen-tien(\/|\?|$)/.test(hash);
export const editTransferHash = (ref: string): string => `${TRANSFER_HASH}?${new URLSearchParams({ sua: ref })}`;
export const transferOf = (hash: string): { form: boolean; edit: string | null } => { const p = new URLSearchParams(hash.split('?')[1] ?? ''), edit = p.get('sua'); return { form: p.has('tao') || edit !== null, edit }; };
/** Màn Phiếu chuyển kho: #/chuyen-kho?don=<đề nghị>&phieu=<phiếu>; có một trong hai thì mở sẵn lần chuyển đó. */
export const STOCK_MOVE_HASH = '#/chuyen-kho';
/** Mở sẵn hộp lập đề nghị chuyển kho. */
export const NEW_STOCK_MOVE_HASH = `${STOCK_MOVE_HASH}?lap=1`;
export const stockMoveNew = (hash: string): boolean => isStockMoveHash(hash) && new URLSearchParams(hash.split('?')[1] ?? '').has('lap');
/** Mở thẳng chế độ Cần xử lý: đúng các dòng đang chờ chi nhánh mình, mọi ngày. */
export const STOCK_MOVE_TODO_HASH = `${STOCK_MOVE_HASH}?can-xu-ly=1`;
export const stockMoveTodo = (hash: string): boolean => isStockMoveHash(hash) && new URLSearchParams(hash.split('?')[1] ?? '').has('can-xu-ly');
export const isStockMoveHash = (hash: string): boolean => /^#\/?chuyen-kho(\/|\?|$)/.test(hash);
/** Ba tab của màn: các lần chuyển, nhật ký thay đổi, báo cáo theo dòng hàng. */
export const STOCK_MOVE_TABS = ['', 'nhat-ky', 'bao-cao'] as const;
export type StockMoveTab = (typeof STOCK_MOVE_TABS)[number];
export const stockMoveTabHash = (tab: StockMoveTab): string => (tab ? `${STOCK_MOVE_HASH}/${tab}` : STOCK_MOVE_HASH);
export const stockMoveTabOf = (hash: string): StockMoveTab => STOCK_MOVE_TABS.find((x) => x && hash.split('?')[0]!.replace('#/', '#') === `#chuyen-kho/${x}`) ?? '';
export const stockMoveHash = (request: string | null, ticket: string | null): string => `${STOCK_MOVE_HASH}?${new URLSearchParams({ ...(request ? { don: request } : {}), ...(ticket ? { phieu: ticket } : {}) })}`;
export const stockMoveOf = (hash: string): { request: string | null; ticket: string | null } | null => { const p = new URLSearchParams(hash.split('?')[1] ?? ''), request = p.get('don'), ticket = p.get('phieu'); return request || ticket ? { request, ticket } : null; };
/** Màn Gửi thuế: #/gui-thue?don=<sale_id> mở sẵn hoá đơn của đơn đó; ?tra=<phiếu trả> mở sẵn hoá đơn điều chỉnh. */
export const EINVOICES_HASH = '#/gui-thue';
export const isEinvoicesHash = (hash: string): boolean => /^#\/?gui-thue(\/|\?|$)/.test(hash);
export const einvoiceHash = (saleId: string): string => `${EINVOICES_HASH}?${new URLSearchParams({ don: saleId })}`;
export const einvoiceOf = (hash: string): string | null => new URLSearchParams(hash.split('?')[1] ?? '').get('don');
export const adjustmentHash = (returnNo: string): string => `${EINVOICES_HASH}?${new URLSearchParams({ tra: returnNo })}`;
export const adjustmentOf = (hash: string): string | null => new URLSearchParams(hash.split('?')[1] ?? '').get('tra');
export const orderHash = (saleId: string): string => `${ORDERS_HASH}/${encodeURIComponent(saleId)}`;
export const orderOf = (hash: string): string | null => { const m = /^#\/?don-hang\/([^?/]+)/.exec(hash); return m ? decodeURIComponent(m[1]!) : null; };
/** Mở một đơn với hộp thu nợ mở sẵn. */
export const collectHash = (saleId: string): string => `${orderHash(saleId)}?thu=1`;
export const collectOf = (hash: string): boolean => orderOf(hash) !== null && new URLSearchParams(hash.split('?')[1] ?? '').get('thu') === '1';
export const isSaleHash = (hash: string): boolean => /^#\/?ban-hang(\/|\?|$)/.test(hash);
/** Bán tiếp cho khách của một đơn: màn bán đọc đơn đó rồi gắn khách vào hoá đơn đang mở. */
export const sellNextHash = (saleId: string): string => `${SALE_HASH}?khach=${encodeURIComponent(saleId)}`;
export const sellNextOf = (hash: string): string | null => (isSaleHash(hash) ? new URLSearchParams(hash.split('?')[1] ?? '').get('khach') : null);
export const sellToHash = (code: string): string => `${SALE_HASH}?ma-khach=${encodeURIComponent(code)}`;
export const sellToOf = (hash: string): string | null => (isSaleHash(hash) ? new URLSearchParams(hash.split('?')[1] ?? '').get('ma-khach') : null);
/** Hoàn tất một đơn online: màn bán mở hoá đơn điền sẵn (L2-ONLINE-BAN). */
export const onlineBillHash = (id: string): string => `${SALE_HASH}?don-online=${encodeURIComponent(id)}`;
export const onlineBillOf = (hash: string): string | null => (isSaleHash(hash) ? new URLSearchParams(hash.split('?')[1] ?? '').get('don-online') : null);
