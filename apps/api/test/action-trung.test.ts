// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 01:36 AM Johnny Chu - Chu Hoàng Anh] ACT-1 — phép kiểm action khai trùng phải đỏ khi có trùng và không báo nhầm trên mã đang chạy.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { dupActionIds, dupActions, dupInManifest } from '../../../tests/conformance/action-trung.mjs';

const goc = (p: string) => readFileSync(new URL(`../../../${p}`, import.meta.url), 'utf8');
describe('ACT-1 action khai trùng', () => {
  it('modules.ts thật thì sạch; lặp lại một dòng action hoặc một thực thể thì nêu đúng tên', () => {
    const ts = goc('apps/api/src/modules.ts');
    expect(dupActions(ts)).toEqual([]);
    expect(dupActions(ts.replace('      saleQuoteAction,', '      returnListAction, returnGetAction, // gộp nhầm\n      saleQuoteAction,')).sort()).toEqual(['returnGetAction', 'returnListAction']);
    expect(dupActions(ts.replace('...Object.values(Gia.actions),', '...Object.values(Gia.actions), ...Object.values(Gia.actions),'))).toEqual(['...Object.values(Gia.actions)']);
    expect(dupActions(ts.replace('// tồn kho', '// tồn kho, stockCountAction'))).toEqual([]);
  });
  it('không thấy mảng actions thì báo, không coi là đạt', () => { expect(dupActions('export const x = 1;')).toHaveLength(1); });
  it('hai action cùng mã ở hai tệp, và mã lặp trong manifest', () => {
    const a = (path: string, id: string) => ({ path, text: `export const x = defineAction({\n  id: '${id}', title: 'a' });` });
    expect(dupActionIds([a('a.ts', 'kiot.x.get'), a('b.ts', 'kiot.x.get'), a('c.ts', 'kiot.x.list')])).toEqual(['kiot.x.get (a.ts, b.ts)']);
    const m = JSON.parse(goc('modules/bizcity.module.json')) as Record<string, unknown>;
    expect(dupInManifest(m)).toEqual([]);
    expect(dupInManifest({ capabilities: { actions: ['a', 'b', 'a'] } })).toEqual(['capabilities.actions: a']);
  });
});
