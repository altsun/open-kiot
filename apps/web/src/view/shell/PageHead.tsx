// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2027-01-01 12:28 AM Johnny Chu - Chu Hoàng Anh] L1-GIAO-DIEN-2 — VIEW dòng đầu của mỗi màn quầy: tên màn bên trái, các nút việc bên phải, nút chính đứng cuối.
import type { ReactNode } from 'react';

export const PageHead = ({ title, children }: { title: string; children?: ReactNode }) => <div className="ks-head"><h1>{title}</h1>{children}</div>;
