// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:40 PM Johnny Chu - Chu Hoàng Anh] L1-KHUNG — VIEW hộp Đổi mật khẩu ngay ở quầy (ADAPT open-pos@104b3075:react/src/features/sale/header/ChangePasswordDialog.tsx): báo lỗi tại ô, gõ lại thì xoá lỗi ô đó; đang gửi thì không đóng được.
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { Btn, Sheet } from '@bizcity/web-shell/ui-kit';
import { usePassword } from '../../controller/shell/usePassword';
import type { KeyedCall } from '../../model/http';
import { PASSWORD_MIN, type PasswordField } from '../../model/password';

const FIELDS: readonly (readonly [PasswordField, string])[] = [['current', 'current-password'], ['next', 'new-password'], ['confirm', 'new-password']];

export function PasswordSheet({ call, onDone, onClose, t }: { call: KeyedCall; onDone: () => void; onClose: () => void; t: ShellT }) {
  const x = usePassword(call, onDone);
  return (
    <Sheet open title={t('pw_title')} busy={x.busy} error={x.failed ? t(x.failed) : null} onClose={onClose}
      footer={<><Btn disabled={x.busy} onClick={onClose}>{t('pw_cancel')}</Btn> <Btn tone="primary" busy={x.busy} onClick={() => void x.submit()}>{t(x.busy ? 'pw_busy' : 'pw_title')}</Btn></>}>
      <form className="ks-form" data-shell-sheet noValidate onSubmit={(e) => { e.preventDefault(); void x.submit(); }}>
        <p className="bz-hint">{t('pw_hint')}</p>
        {FIELDS.map(([key, auto]) => (
          <label key={key} className="bz-field"><span>{t(`pw_${key}`)}</span>
            <input type="password" autoComplete={auto} value={x.values[key]} aria-invalid={x.errors[key] ? true : undefined} aria-describedby={x.errors[key] ? `pw-${key}` : undefined}
              onChange={(e) => x.type(key, e.target.value)} />
            {x.errors[key] ? <small id={`pw-${key}`} className="bz-err" role="alert">{t(x.errors[key]!, { min: PASSWORD_MIN })}</small> : null}
          </label>
        ))}
        <button type="submit" hidden />
      </form>
    </Sheet>
  );
}
