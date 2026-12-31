// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-31 09:35 PM Johnny Chu - Chu Hoàng Anh] L1-GIAO-DIEN — mọi lớp ks-*, bz-* dùng trong màn và mọi var(--x) phải có nơi khai mà màn đó thật sự nạp; thiếu thì màn vẫn chạy, chỉ hỏng kiểu, nên không phép thử nào khác thấy.
import { readFileSync, readdirSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SCREEN_CSS } from '@bizcity/web-shell/screen-css';
import { UI_KIT_CSS } from '@bizcity/web-shell/ui-kit-css';
import { TOKENS_CSS } from '@bizcity/web-shell/ui-kit-tokens';
import { describe, expect, it } from 'vitest';
import { shellEn as en } from '../src/i18n/shell-en';
import { shellVi as vi } from '../src/i18n/shell-vi';
import { groupName } from '../src/model/admin-groups';
import { TABLE_CSS } from '../src/view/shell/table-css';

const SRC = join(dirname(fileURLToPath(import.meta.url)), '../src');
/** Tệp chỉ hiện trong khung quản trị: khung đó nạp thêm SCREEN_CSS của lõi, các màn quầy thì không. */
const ADMIN_ONLY = ['App.tsx', 'LedgerConnectForm.tsx'];
/** Lớp cố ý không có kiểu: tên → lý do. Thêm dòng phải kèm lý do. */
const NO_STYLE: Record<string, string> = {};

const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
const bare = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1');
const files = walk(SRC).filter((f) => /\.(css|tsx?)$/.test(f)).map((f) => ({ name: basename(f), text: bare(readFileSync(f, 'utf8')) }));
const ownCss = files.filter((f) => f.name.endsWith('.css')).map((f) => f.text).join('\n');

const declared = (css: string) => new Set([...bare(css).matchAll(/\.((?:ks|bz)-[\w-]+)/g)].map((m) => m[1]!));
/** Lớp viết thẳng trong className, kể cả trong biểu thức chọn lớp. */
const used = (tsx: string) => [...tsx.matchAll(/className=(?:"([^"]*)"|\{((?:[^{}]|\{[^{}]*\})*)\})/g)]
  .flatMap((m) => (m[1] ?? [...m[2]!.matchAll(/['"`]([^'"`]*)['"`]/g)].map((x) => x[1]).join(' ')).split(/[\s${}]+/)).filter((c) => /^(ks|bz)-[\w-]*\w$/.test(c));

function missingClasses(list: { name: string; text: string }[], css: string): string[] {
  const counter = declared(css + UI_KIT_CSS + TABLE_CSS), admin = declared(SCREEN_CSS);
  return [...new Set(list.filter((f) => f.name.endsWith('.tsx')).flatMap((f) => used(f.text)
    .filter((c) => !counter.has(c) && !(ADMIN_ONLY.includes(f.name) && admin.has(c)) && !Object.hasOwn(NO_STYLE, c)).map((c) => `${f.name}: ${c}`)))].sort();
}
function missingVars(list: { name: string; text: string }[]): string[] {
  const known = new Set([...(TOKENS_CSS + UI_KIT_CSS + list.map((f) => f.text).join('\n')).matchAll(/(?<![\w(-])--([\w-]+)['"]?\s*:/g)].map((m) => m[1]!));
  return [...new Set(list.flatMap((f) => [...f.text.matchAll(/var\(\s*--([\w-]+)/g)].filter((m) => !known.has(m[1]!)).map((m) => `${f.name}: --${m[1]}`)))].sort();
}

describe('L1-GIAO-DIEN kiểu có nơi khai', () => {
  it('mọi lớp ks-*, bz-* trong màn đều được khai ở nơi màn đó nạp', () => { expect(missingClasses(files, ownCss)).toEqual([]); });
  it('mọi var(--x) đều có nơi khai', () => { expect(missingVars(files)).toEqual([]); });
  it('phép kiểm bắt được lớp thiếu, lớp của khung quản trị dùng ở màn quầy và biến thiếu', () => {
    const bad = [{ name: 'A.tsx', text: "<p className=\"ks-khong-co bz-forbidden\"><i className={x ? 'ks-la' : 'ks-top'} /></p>" }, { name: 'a.css', text: '.ks-top { color: var(--khong-khai, red); }' }];
    expect(missingClasses(bad, bad[1]!.text)).toEqual(['A.tsx: bz-forbidden', 'A.tsx: ks-khong-co', 'A.tsx: ks-la']);
    expect(missingVars(bad)).toEqual(['a.css: --khong-khai']);
  });
  it('kiểu bảng lấy từ lõi có đủ khung, đầu bảng, ô; không kéo theo kiểu của phần khác', () => {
    for (const s of ['.bz-table{', '.bz-table th{', '.bz-table tfoot td']) expect(TABLE_CSS).toContain(s);
    expect(TABLE_CSS.split('\n').filter((l) => !l.startsWith('.bz-table'))).toEqual([]);
    expect(TABLE_CSS).not.toContain('cursor');
  });
});

describe('L1-GIAO-DIEN tên nhóm menu Quản trị', () => {
  const at = (d: Record<string, unknown>) => ((k: string) => (d[k] as string | undefined) ?? k) as Parameters<typeof groupName>[1];
  it('nhóm đã biết có tên theo tiếng đang dùng; nhóm lạ không hiện mã thô', () => {
    expect(['danh-muc', 'kiot', 'kho-hang_moi', ''].map((g) => groupName(g, at(vi)))).toEqual(['Danh mục', 'Thiết lập cửa hàng', 'Kho hang moi', 'Nhóm khác']);
    expect(['danh-muc', 'kiot'].map((g) => groupName(g, at(en)))).toEqual(['Catalog', 'Store setup']);
  });
});
