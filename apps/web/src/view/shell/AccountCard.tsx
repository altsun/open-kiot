// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2027-01-01 12:24 AM Johnny Chu - Chu Hoàng Anh] L1-GIAO-DIEN-2 — đổi ngôn ngữ nằm trong thẻ nhân viên; nút ca có màu theo việc (mở / chốt).
// [2026-12-27 07:40 PM Johnny Chu - Chu Hoàng Anh] L1-KHUNG — VIEW thẻ nhân viên ở đầu trang: tên thu ngân, nút Mở ca / Chốt ca luôn hiện, menu Đổi mật khẩu và Đăng xuất (ADAPT open-pos@104b3075:react/src/features/sale/header/PosHeader.tsx, AccountGroup).
import { useCallback, useState } from 'react';
import { LocaleSwitch } from '@bizcity/web-shell/i18n';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { SignOutButton } from '@bizcity/web-shell/auth-screen';
import { Btn } from '@bizcity/web-shell/ui-kit';
import type { KeyedCall } from '../../model/http';
import type { Identity } from '../../model/sale/api';
import { HeaderMenu } from './HeaderMenu';
import { PasswordSheet } from './PasswordSheet';

/** `open`: quầy đang có ca mở; chưa biết thì undefined. */
export interface ShiftButton { open: boolean | undefined; onClick: () => void }

export function AccountCard({ who, call, shift, onSignedOut, t }: { who: Identity; call: KeyedCall; shift?: ShiftButton; onSignedOut?: () => void; t: ShellT }) {
  const [open, setOpen] = useState(false);
  const [asking, setAsking] = useState(false);
  const [done, setDone] = useState(false);
  const onOpen = useCallback((x: boolean) => { setOpen(x); setDone(false); }, []);
  return (
    <>
      {done ? <span role="status">{t('pw_done')}</span> : null}
      {shift ? <span className="ks-shift-btn" data-open={shift.open !== false || undefined}><Btn title={t(shift.open === false ? 'shift_btn_open_title' : 'shift_btn_close_title')} onClick={shift.onClick}>{t(shift.open === false ? 'shift_open_title' : 'shift_close_title')}</Btn></span> : null}
      <HeaderMenu open={open} onOpen={onOpen} title={t('account_title')} label={<span className="ks-staff"><small>{t('account')}</small> <b>{who.userName}</b></span>}>
        <LocaleSwitch />
        {onSignedOut ? <><Btn tone="ghost" onClick={() => { setOpen(false); setAsking(true); }}>{t('pw_title')}</Btn><SignOutButton call={call} onSignedOut={onSignedOut} /></> : null}
      </HeaderMenu>
      {asking ? <PasswordSheet call={call} t={t} onClose={() => setAsking(false)} onDone={() => { setAsking(false); setDone(true); }} /> : null}
    </>
  );
}
