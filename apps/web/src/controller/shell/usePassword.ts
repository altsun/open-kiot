// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:41 PM Johnny Chu - Chu Hoàng Anh] L1-KHUNG — CONTROLLER đổi mật khẩu ở quầy: kiểm tại máy, gửi core.auth.change-password, đưa lời từ chối về đúng ô.
import { useRef, useState } from 'react';
import type { KeyedCall } from '../../model/http';
import { passwordErrors, passwordRefusal, type PasswordErrors, type PasswordField, type PasswordInput } from '../../model/password';

/** Lỗi ở ô: khoá chữ (kiểm tại máy) hoặc câu của máy chủ. */
export function usePassword(call: KeyedCall, onDone: () => void) {
  const [values, setValues] = useState<PasswordInput>({ current: '', next: '', confirm: '' });
  const [errors, setErrors] = useState<PasswordErrors>({});
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  const submit = async () => {
    if (sending.current) return;
    const e = passwordErrors(values);
    setErrors(e);
    setFailed(null);
    if (Object.keys(e).length) return;
    sending.current = true;
    setBusy(true);
    try {
      await call('core.auth.change-password', { currentPassword: values.current, newPassword: values.next }); // vé mới do createSessionCall giữ
      onDone();
    } catch (error) {
      const r = passwordRefusal(error), text = r.message ?? 'pw_failed';
      if (r.field) setErrors({ [r.field]: r.field === 'current' ? 'pw_wrong' : text });
      else setFailed(text);
      sending.current = false;
      setBusy(false);
    }
  };
  /** Gõ lại ô nào thì xoá lỗi ô đó. */
  const type = (field: PasswordField, text: string) => { setValues((x) => ({ ...x, [field]: text })); setErrors((x) => ({ ...x, [field]: undefined })); };
  return { values, errors, failed, busy, submit, type };
}
