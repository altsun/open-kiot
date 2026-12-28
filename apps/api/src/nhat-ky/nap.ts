// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 07:02 PM Johnny Chu - Chu Hoàng Anh] P5-NK — đọc nhật ký hoạt động từ bằng chứng thao tác của lõi (audit_logs): mọi lệnh ghi của người dùng đã có sẵn ở đó. Việc chỉ xem (tìm hàng, mở lại đơn, in) do máy bán gửi theo lô qua kiot.activity.track, cũng nằm trong bằng chứng.
import { sql } from 'kysely';
import { findAction, type ActionContext } from '@bizcity/platform/core/actions';
import type { ActivityEvent, Device } from '@open-kiot/retail-kernel';
import type { Tx } from '../ban-hang/nap.js';

export const TRACK_ID = 'kiot.activity.track';
/** Việc chỉ xem do máy bán báo (open-pos@104b3075:includes/class-tgs-pos-activity-logger.php:27-90). */
export const TRACKED = { app_open: 'Mở phần mềm', product_search: 'Tìm kiếm sản phẩm', customer_search: 'Tìm kiếm khách hàng', order_reopen: 'Mở lại đơn cũ', order_print: 'In hóa đơn', order_list: 'Xem danh sách đơn', report_view: 'Xem báo cáo', report_export: 'Xuất báo cáo', overview_view: 'Xem tổng quan', stock_max_export: 'Xuất định mức', signed_out: 'Bị đưa về màn đăng nhập' } as const;
export type Tracked = keyof typeof TRACKED;
export interface TrackInput { quay?: string; device: Device; events: { type: Tracked; ago: number; ref?: string }[] }

const LABELS: Record<string, string> = { ...TRACKED, 'core.auth.login': 'Đăng nhập', 'core.auth.logout': 'Đăng xuất', 'kiot.sale.confirm': 'Tạo đơn hàng', 'kiot.exchange.create': 'Tạo đơn đổi hàng' };
export const labelOf = (action: string): string => LABELS[action] ?? findAction(action)?.title ?? action;
const ORDER = new Set(['kiot.sale.confirm', 'kiot.exchange.create']);
export const DEVICES: Record<Device, string> = { pc: 'Máy tính', tablet: 'Máy tính bảng', mobile: 'Điện thoại' };

export interface LoggedEvent extends ActivityEvent { id: string; action: string; ref: string }
const EXPELLED: Record<string, string> = { AUTH_SESSION_REVOKED: 'Phiên đã đóng, hết hạn hoặc trình duyệt không còn giữ phiên', AUTH_REFRESH_REUSED: 'Phiên bị dùng ở hai nơi nên đã khoá', AUTH_ACCOUNT_DISABLED: 'Tài khoản đã bị khoá', NETWORK: 'Mất mạng khi làm mới phiên' };
/** `ref` là "<lý do> <lệnh châm ngòi>". Chữ do máy bán gửi nên chỉ nhận mã đúng dạng. */
function expelledText(ref: string): string {
  const [, code = '', action = ''] = /^([A-Z0-9_]{1,40})(?: ([a-z0-9._-]{1,59}))?$/.exec(ref) ?? [];
  return [code && (EXPELLED[code] ?? `Mã ${code}`), action && `Lúc gọi: ${findAction(action)?.title ?? action}`].filter(Boolean).join(' · ');
}
interface Raw { id: string; at: number; actor: string; action: string; ok: boolean; quay: string | null; kho: string | null; branch: string | null; object_id: string | null; track: TrackInput | null }

export interface Counters { branches: Map<string, string>; stores: Map<string, string>; only: string | null; /** Đổi thì mọi số đã nhớ phải tính lại. */ sign: string }
export async function loadCounters(ctx: Pick<ActionContext, 'data' | 'tenant'>): Promise<Counters> {
  const rows = (await sql<{ code: string; branch: string; kho: string }>`SELECT code, chi_nhanh AS branch, kho FROM kiot_quay WHERE tenant_id = ${ctx.tenant.id}::bigint ORDER BY code`.execute(ctx.data.tx as unknown as Tx)).rows;
  const branches = new Map(rows.map((r) => [r.code, r.branch])), stores = new Map(rows.filter((r) => rows.every((x) => x.kho !== r.kho || x.branch === r.branch)).map((r) => [r.kho, r.branch])); // kho dùng chung nhiều chi nhánh thì không suy ra được
  return { branches, stores, only: new Set(branches.values()).size === 1 ? [...branches.values()][0]! : null, sign: JSON.stringify(rows) };
}

/** Thao tác của người dùng được ghi trong một ngày theo giờ Việt Nam; chi nhánh, loại máy chưa biết thì null. Lô của máy bán gửi muộn nên thao tác trong đó có thể xảy ra từ hôm trước. */
export async function loadDay(ctx: Pick<ActionContext, 'data' | 'tenant'>, c: Counters, date: string): Promise<LoggedEvent[]> {
  const { rows } = await sql<Raw>`SELECT id::text, extract(epoch FROM created_at)::float8 AS at, actor, action, result_ok AS ok, after_data->'input'->>'quay' AS quay, coalesce(after_data->'input'->>'kho', after_data->'input'->>'from_kho') AS kho, after_data->'input'->>'branch' AS branch, object_id,
      CASE WHEN action = ${TRACK_ID} THEN after_data->'input' END AS track
    FROM audit_logs WHERE tenant_id = ${ctx.tenant.id}::bigint AND actor_kind = 'user' AND NOT dry_run
      AND created_at >= (${date}::date::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh') AND created_at < ((${date}::date + 1)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh') ORDER BY audit_logs.id`.execute(ctx.data.tx as unknown as Tx);
  const known = new Set(c.branches.values());
  return rows.flatMap((r): LoggedEvent[] => {
    const base = { id: r.id, actor: r.actor, branch: c.branches.get((r.track?.quay ?? r.quay) || '') ?? c.stores.get(r.kho ?? '') ?? (r.branch !== null && known.has(r.branch) ? r.branch : null) };
    if (r.track) return r.track.events.map((e) => ({ ...base, at: Math.round(r.at - e.ago), action: e.type, ref: e.ref ?? '', device: r.track!.device, order: false }));
    return r.action === TRACK_ID ? [] : [{ ...base, at: Math.round(r.at), action: r.action, ref: r.object_id ?? '', device: null, order: r.ok && ORDER.has(r.action) }];
  });
}

/** Chữ cho các dòng sẽ hiện: tên người, mã phiếu, quầy, số dòng hàng, lý do. Không đưa tên hay số điện thoại khách. */
export async function describe(ctx: Pick<ActionContext, 'data' | 'tenant'>, rows: readonly LoggedEvent[]) {
  const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id, ids = [...new Set(rows.map((r) => r.id))], refs = [...new Set(rows.map((r) => r.ref).filter(Boolean))];
  const users = [...new Set(rows.map((r) => /^user:(\d+)$/.exec(r.actor)?.[1]).filter((x): x is string => Boolean(x)))];
  const more = new Map((await sql<{ id: string; ok: boolean; code: string | null; quay: string | null; lines: number | null; reason: string | null }>`SELECT id::text, result_ok AS ok, result_code AS code, after_data->'input'->>'quay' AS quay,
      CASE WHEN jsonb_typeof(after_data->'input'->'lines') = 'array' THEN jsonb_array_length(after_data->'input'->'lines') END AS lines, after_data->'input'->>'reason' AS reason
    FROM audit_logs WHERE tenant_id = ${t}::bigint AND id = ANY(${ids}::bigint[])`.execute(tx)).rows.map((r) => [r.id, r]));
  const numbers = new Map((await sql<{ ref: string; no: string }>`SELECT doc_ref AS ref, sale_no AS no FROM kiot_sale WHERE tenant_id = ${t}::bigint AND doc_ref = ANY(${refs}::text[])
    UNION ALL SELECT doc_ref, return_no FROM kiot_return WHERE tenant_id = ${t}::bigint AND doc_ref = ANY(${refs}::text[])`.execute(tx)).rows.map((r) => [r.ref, r.no]));
  const names = new Map((await sql<{ id: string; name: string }>`SELECT id::text, full_name AS name FROM users WHERE tenant_id = ${t}::bigint AND id = ANY(${users}::bigint[])`.execute(tx)).rows.map((r) => [`user:${r.id}`, r.name]));
  return rows.map((r) => {
    const m = more.get(r.id);
    const bits = [r.action === 'signed_out' ? expelledText(r.ref) : numbers.get(r.ref), m?.quay && `Quầy ${m.quay}`, m?.lines && `${m.lines} dòng hàng`, m?.reason?.slice(0, 200), m && !m.ok && `Không thành công (${m.code ?? ''})`];
    return { at: new Date(r.at * 1000).toISOString(), user: names.get(r.actor) ?? '', action: r.action, label: labelOf(r.action), device: r.device ? DEVICES[r.device] : '', detail: bits.filter(Boolean).join(' · ') };
  });
}
