// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 06:14 PM Johnny Chu - Chu Hoàng Anh] L4-MENU-MOI — CONTROLLER: màn mới nào đã mở trên máy này. Root gọi một lần theo địa chỉ, menu đọc qua context.
import { createContext, useEffect, useState } from 'react';
import { NEW_PAGES, pageKey } from '../../model/page-news';

const KEY = 'kiot.da-mo-man-moi';
/** Máy không cho lưu thì chấm hiện lại sau khi tải trang, không hỏng việc gì. */
const read = (): string[] => { try { const x: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(x) ? x.filter((v): v is string => typeof v === 'string') : []; } catch { return []; } };
const write = (keys: string[]) => { try { localStorage.setItem(KEY, JSON.stringify(keys)); } catch { /* nuot-loi: xem read */ } };

export const PageNewsContext = createContext<ReadonlySet<string>>(new Set(NEW_PAGES));

export function usePageNews(hash: string): ReadonlySet<string> {
  const [seen, setSeen] = useState<ReadonlySet<string>>(() => new Set(read())), key = pageKey(hash);
  useEffect(() => {
    if (!NEW_PAGES.includes(key)) return;
    const all = new Set([...read(), key]); // tab khác của trình duyệt có thể vừa ghi thêm
    write([...all].filter((k) => NEW_PAGES.includes(k)));
    setSeen(all);
  }, [key]);
  return seen;
}
