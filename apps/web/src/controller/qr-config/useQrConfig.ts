// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:29 PM Johnny Chu - Chu Hoàng Anh] L2-QR-CH — CONTROLLER màn Cấu hình QR: form của cửa hàng và bảng tổng hợp để duyệt.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { QrRequired } from '@open-kiot/retail-kernel';
import { newId, type KeyedCall } from '../../model/http';
import { formOf, missingIn, qrSetupApi, readPicked, type Picked, type QrConfig, type QrForm, type QrSetup, type QrSetupApi, type QrShop, type Which } from '../../model/qr-config/api';
import { saleApi, type Identity } from '../../model/sale/api';
import { useCounter } from '../sale/useCounter';
import { useLoaded } from '../useLoaded';

export const REVIEW_PERMISSION = 'kiot:cau-hinh-sua';
export function useQrSetup(call: KeyedCall, known?: Identity) {
  const api = useMemo(() => qrSetupApi(call), [call]);
  const counter = useCounter(useMemo(() => saleApi(call), [call]), known);
  return { ...counter, api, canReview: Boolean(counter.who?.permissions?.includes(REVIEW_PERMISSION)) };
}
/** Cùng nội dung gửi lại thì cùng khoá; đổi nội dung là lần gửi mới. */
function useKey() {
  const last = useRef({ body: '', key: '' });
  return (body: unknown) => { const s = JSON.stringify(body); if (last.current.body !== s) last.current = { body: s, key: newId() }; return last.current.key; };
}

export function useQrShop(api: QrSetupApi, quay: string) {
  const [turn, setTurn] = useState(0);
  return { ...useLoaded<QrSetup>(JSON.stringify([quay, turn]), () => api.get(quay)), refresh: () => setTurn((n) => n + 1) };
}

export type FormIssue = { missing: QrRequired[] } | { text: string } | { confirm: true } | { error: unknown };
export function useQrForm(api: QrSetupApi, quay: string, config: QrConfig | null, onDone: (c: QrConfig) => void) {
  const [v, setV] = useState<QrForm>(() => formOf(config));
  const [files, setFiles] = useState<Partial<Record<Which, Picked>>>({});
  const [confirmed, setConfirmed] = useState(false);
  const [issue, setIssue] = useState<FormIssue | null>(null);
  const [busy, setBusy] = useState(false);
  const keyOf = useKey();
  return {
    v, files, confirmed, issue, busy, setConfirmed, set: (k: keyof QrForm, x: string) => setV((o) => ({ ...o, [k]: x })),
    async pick(which: Which, label: string, f: File | null) {
      const r = f ? await readPicked(label, f) : null;
      setFiles((o) => { const n = { ...o }; delete n[which]; return r && 'picked' in r ? { ...n, [which]: r.picked } : n; });
      setIssue(r && 'problem' in r ? { text: r.problem } : null);
    },
    async submit() {
      const missing = missingIn(config, v, files);
      if (missing.length) return setIssue({ missing });
      if (!confirmed) return setIssue({ confirm: true });
      const send = (p?: Picked) => p && { file_name: p.file_name, data: p.data };
      const body = { quay, ...v, confirm: true, ...(files.qr_image ? { qr_image: send(files.qr_image) } : {}), ...(files.bill_image ? { bill_image: send(files.bill_image) } : {}) };
      setBusy(true); setIssue(null);
      try { onDone(await api.submit(body, keyOf(body))); } catch (error) { setIssue({ error }); } finally { setBusy(false); }
    },
  };
}

/** Ảnh đã lưu ở máy chủ; `turn` đổi khi cửa hàng gửi lại. */
export const useQrImage = (api: QrSetupApi, id: string | null, which: Which, turn: number) => useLoaded<string>(id ? JSON.stringify([id, which, turn]) : null, () => api.image(id!, which)).got;
/** Địa chỉ xem trước của ảnh vừa chọn. */
export function usePreview(p: Picked | undefined): string {
  const [url, setUrl] = useState('');
  useEffect(() => {
    if (!p) { setUrl(''); return; }
    const u = URL.createObjectURL(new Blob([p.bytes as BlobPart]));
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [p]);
  return url;
}

export function useOverview(api: QrSetupApi) {
  const [turn, setTurn] = useState(0), [changed, setChanged] = useState<Record<string, QrConfig>>({});
  const { got, busy } = useLoaded<QrShop[]>(String(turn), () => api.overview());
  const keyOf = useKey();
  const shops = got && 'data' in got ? got.data.map((s) => { const c = changed[s.branch]; return c ? { ...s, config: c, groups: [...s.groups.filter((g) => g !== 'approved'), ...(c.status === 'approved' ? ['approved' as const] : [])] } : s; }) : null;
  return {
    shops, busy, error: got && 'error' in got ? got.error : null, refresh: () => { setChanged({}); setTurn((n) => n + 1); },
    async review(c: QrConfig, status: 'approved' | 'rejected', note: string) { const r = await api.review(c, status, note, keyOf([c.id, c.submit_count, c.reviewed_at, status, note])); setChanged((o) => ({ ...o, [r.branch]: r })); },
  };
}
