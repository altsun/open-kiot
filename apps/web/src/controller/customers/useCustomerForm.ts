// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:22 PM Johnny Chu - Chu Hoàng Anh] L1-KHACH-QUAY — CONTROLLER hộp Thêm khách / Sửa khách: gõ đủ SĐT đã có thì chuyển sang khách đó; trả lời tra muộn của số cũ bị bỏ. ADAPT open-pos@104b3075:react/src/features/customer/{AddCustomerDialog,EditCustomerDialog}.tsx.
import { useEffect, useRef, useState } from 'react';
import type { Customer, CustomersApi } from '../../model/customers/api';
import { checkForm, fieldOf, firstForm, formOf, type CustomerField, type FormIssue } from '../../model/customers/form';
import { newId } from '../../model/http';
import { fullPhone } from '../../model/sale/customer';

export interface FormAsk { /** Sửa đúng khách này; không có = hộp Thêm khách. */ edit?: Customer; /** Chữ đang gõ ở ô tìm khách. */ typed?: string; name?: string; /** Ô chương trình khuyến mại đang đòi. */ need?: readonly CustomerField[] }
/** picked = khách đã có, không ghi gì. */
export type FormDone = (c: Customer, how: 'added' | 'existed' | 'edited' | 'picked') => void;

export function useCustomerForm(api: CustomersApi, ask: FormAsk, canEdit: boolean, onDone: FormDone) {
  const [values, setValues] = useState(() => (ask.edit ? formOf(ask.edit) : { ...firstForm(ask.typed ?? ''), ...(ask.name ? { name: ask.name } : {}) }));
  const [found, setFound] = useState<Customer | null>(ask.edit ?? null);
  const [issue, setIssue] = useState<FormIssue | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const live = useRef(true);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  /** Một hộp = một khoá: mất trả lời rồi bấm lại đúng nội dung cũ thì máy chủ trả lại kết quả cũ. */
  const key = useRef({ body: '', id: '' });
  const keyFor = (body: object) => { const s = JSON.stringify(body); if (key.current.body !== s) key.current = { body: s, id: newId() }; return key.current.id; };

  const phone = ask.edit ? null : fullPhone(values.phone), known = found ? found.phone || found.code : null;
  useEffect(() => {
    if (!phone || phone === known) return;
    let off = false;
    api.search(phone).then((list) => {
      const c = list.find((x) => x.phone === phone);
      if (!c || off) return;
      setValues((v) => ({ ...formOf(c), phone: v.phone }));
      setFound(c); setIssue(null); setError(null);
    }, () => undefined); // không tra được thì vẫn thêm được: máy chủ kiểm trùng
    return () => { off = true; };
  }, [api, phone, known]);

  const set = (f: CustomerField, text: string) => {
    if (f === 'phone' && found && !ask.edit && fullPhone(text) !== known) { setFound(null); setValues({ ...firstForm(''), phone: text }); } else setValues((v) => ({ ...v, [f]: text }));
  };
  const submit = async () => {
    if (busy) return;
    if (found && !canEdit) { onDone(found, 'picked'); return; }
    const bad = checkForm(values, !found);
    setIssue(bad); setError(null);
    if (bad) return;
    const info = { name: values.name.trim(), address: values.address.trim(), tax_code: values.tax_code.trim(), email: values.email.trim(), ...(values.birthday ? { birthday: values.birthday } : {}) };
    setBusy(true);
    try {
      if (found) { const c = await api.update(found.code, info, keyFor(info)); if (live.current) onDone(c, 'edited'); return; }
      const body = { phone: phone!, ...info }, r = await api.create(body, keyFor(body));
      if (live.current) onDone(r.customer, r.status === 'new' ? 'added' : 'existed');
    } catch (e) { if (live.current) setError(e); } finally { if (live.current) setBusy(false); }
  };
  return { values, set, found, busy, issue, error, submit, readOnly: found !== null && !canEdit, badField: issue?.field ?? fieldOf(error), pick: () => { if (found) onDone(found, 'picked'); } };
}
