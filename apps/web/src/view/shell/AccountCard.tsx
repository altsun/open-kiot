// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:40 PM Johnny Chu - Chu Hoàng Anh] L1-KHUNG — VIEW thẻ nhân viên ở đầu trang: tên thu ngân, nút Mở ca / Chốt ca luôn hiện, menu Đổi mật khẩu và Đăng xuất (ADAPT open-pos@104b3075:react/src/features/sale/header/PosHeader.tsx, AccountGroup).
import { useCallback, useState } from 'react';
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
      {shift ? <Btn size="sm" title={t(shift.open === false ? 'shift_btn_open_title' : 'shift_btn_close_title')} onClick={shift.onClick}>{t(shift.open === false ? 'shift_open_title' : 'shift_close_title')}</Btn> : null}
      {onSignedOut ? (
        <HeaderMenu open={open} onOpen={onOpen} title={t('account_title')} label={<><small>{t('account')}</small> <b>{who.userName}</b></>}>
          <Btn tone="ghost" onClick={() => { setOpen(false); setAsking(true); }}>{t('pw_title')}</Btn>
          <SignOutButton call={call} onSignedOut={onSignedOut} />
        </HeaderMenu>
      ) : <span className="ks-who"><small>{t('account')}</small> <b>{who.userName}</b></span>}
      {asking ? <PasswordSheet call={call} t={t} onClose={() => setAsking(false)} onDone={() => { setAsking(false); setDone(true); }} /> : null}
    </>
  );
}
