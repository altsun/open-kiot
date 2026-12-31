// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-31 09:29 PM Johnny Chu - Chu Hoàng Anh] L1-GIAO-DIEN — tiêu đề nhóm là tên có dấu, không in mã nhóm.
// [2026-12-27 07:41 PM Johnny Chu - Chu Hoàng Anh] L1-KHUNG — VIEW menu Quản trị ở đầu trang quầy: mỗi nhóm một cột (mega-menu của PosHeader, open-pos@104b3075).
import { useContext, useState } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { AdminAllowedContext } from '../../controller/shell/admin-access';
import { PageNewsContext } from '../../controller/shell/usePageNews';
import { useAdminMenu } from '../../controller/shell/useAdminMenu';
import type { KeyedCall } from '../../model/http';
import { groupName } from '../../model/admin-groups';
import { hasNews, isNewPage } from '../../model/page-news';
import { ADMIN_HASH, hashOf } from '../../model/route';
import { HeaderMenu } from './HeaderMenu';

export function AdminMenu({ call, t }: { call: KeyedCall; t: ShellT }) {
  const [open, setOpen] = useState(false);
  const allowed = useContext(AdminAllowedContext), groups = useAdminMenu(call, open), seen = useContext(PageNewsContext);
  if (!allowed) return null;
  return (
    <HeaderMenu open={open} onOpen={setOpen} label={t('admin')} fresh={hasNews(seen, groups?.length ? groups.flatMap((g) => g.items.map((it) => it.screen)) : undefined) ? t('menu_new_in') : undefined}>
      <a href={ADMIN_HASH}>{t('admin_open')}</a>
      {groups === null ? <span className="bz-hint">{t('admin_loading')}</span> : (
        <div className="ks-menu-cols">
          {groups.map((g) => (
            <section key={g.group} aria-label={groupName(g.group, t)}><b>{groupName(g.group, t)}</b>{g.items.map((it) => <a key={it.screen} href={hashOf(it.screen, { view: 'list' })} {...(isNewPage(it.screen, seen) ? { 'data-new': true, title: t('menu_new') } : {})}>{it.label}</a>)}</section>
          ))}
        </div>
      )}
    </HeaderMenu>
  );
}
