// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 08:20 PM Johnny Chu - Chu Hoàng Anh] P5-NHAC — chuông thông báo ở đầu trang máy bán: dùng nguyên chuông của lõi, đổi sang hai action của Kiot vì vai bán hàng không có quyền của action lõi.
import { useCallback } from 'react';
import { NotificationBell } from '@bizcity/web-shell/notify-bell';
import { SCREEN_CSS } from '@bizcity/web-shell/screen-css';
import type { KeyedCall } from '../model/http';

const ACTION: Record<string, string> = { 'core.notify.mine': 'kiot.notification.mine', 'core.notify.read': 'kiot.notification.read' };
/** Chỉ lấy dòng của chuông: nạp cả bộ kiểu của khung quản trị thì bảng và nút ở máy bán đổi theo. */
const CSS = SCREEN_CSS.split('\n').filter((l) => l.includes('.bz-bell')).join('\n');

export function CounterBell({ call }: { call: KeyedCall }) {
  const mine = useCallback((id: string, input: Record<string, unknown>) => call(ACTION[id] ?? id, input), [call]);
  return <><style>{CSS}</style><NotificationBell call={mine} onOpenLink={(link) => { location.hash = `#${link}`; }} /></>;
}
