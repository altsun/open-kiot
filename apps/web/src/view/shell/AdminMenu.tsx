// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:41 PM Johnny Chu - Chu Hoàng Anh] L1-KHUNG — VIEW menu Quản trị ở đầu trang quầy: mỗi nhóm một cột (mega-menu của PosHeader, open-pos@104b3075).
import { useContext, useState } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { AdminAllowedContext } from '../../controller/shell/admin-access';
import { useAdminMenu } from '../../controller/shell/useAdminMenu';
import type { KeyedCall } from '../../model/http';
import { ADMIN_HASH, hashOf } from '../../model/route';
import { HeaderMenu } from './HeaderMenu';

export function AdminMenu({ call, t }: { call: KeyedCall; t: ShellT }) {
  const [open, setOpen] = useState(false);
  const allowed = useContext(AdminAllowedContext), groups = useAdminMenu(call, open);
  if (!allowed) return null;
  return (
    <HeaderMenu open={open} onOpen={setOpen} label={t('admin')}>
      <a href={ADMIN_HASH}>{t('admin_open')}</a>
      {groups === null ? <span className="bz-hint">{t('admin_loading')}</span> : (
        <div className="ks-menu-cols">
          {groups.map((g) => (
            <section key={g.group} aria-label={g.group}><b>{g.group}</b>{g.items.map((it) => <a key={it.screen} href={hashOf(it.screen, { view: 'list' })}>{it.label}</a>)}</section>
          ))}
        </div>
      )}
    </HeaderMenu>
  );
}
