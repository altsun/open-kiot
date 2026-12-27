// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 08:37 PM Johnny Chu - Chu Hoàng Anh] L1-IN-BILL — lệnh in không mất, không in hai lần, không lẫn đơn.
import { describe, expect, it } from 'vitest';
import { printJobs } from '../src/controller/print/print-jobs';
import type { BillModel } from '../src/model/print/bill';

const bill = (no: string) => [{ title: no }] as unknown as BillModel[];
function may() {
  const ra: string[] = [], mo: Record<string, () => void> = {}, loi = { con: 0 };
  const jobs = printJobs((b) => { if (loi.con > 0) { loi.con--; throw new Error('máy in'); } ra.push(b[0]!.title); });
  return { ra, mo, loi, jobs, viec: (id: string) => ({ id, no: id, make: () => new Promise<BillModel[]>((r) => { mo[id] = () => r(bill(id)); }) }), lai: (id: string) => ({ id, no: id, make: async () => bill(id) }) };
}

describe('L1-IN-BILL lệnh in', () => {
  it('đang chờ bill mà bấm nữa thì vẫn in một bản; in xong bấm nữa là in lại', async () => {
    const m = may(), a = m.viec('A'), cho = [m.jobs.run(a), m.jobs.run(a)];
    m.mo.A!();
    await Promise.all(cho);
    expect(m.ra).toEqual(['A']);
    await m.jobs.run(m.lai('A'));
    expect(m.ra).toEqual(['A', 'A']);
  });
  it('hai đơn cùng chờ: mỗi đơn in đúng bill của mình, đơn nào có bill trước in trước', async () => {
    const m = may(), cho = [m.jobs.run(m.viec('A')), m.jobs.run(m.viec('B'))];
    m.mo.B!(); m.mo.A!();
    await Promise.all(cho);
    expect(m.ra).toEqual(['B', 'A']);
  });
  it('phiếu có logo in sau khi ảnh tải xong: hỏng lúc đó vẫn báo và in lại được; đang chờ ảnh mà bấm nữa thì không in thêm', async () => {
    const ra: string[] = [], cho: ((loi?: Error) => void)[] = [];
    const jobs = printJobs((b) => new Promise<void>((xong, hong) => { cho.push((loi) => { if (loi) hong(loi); else { ra.push(b[0]!.title); xong(); } }); }));
    const viec = { id: 'A', no: 'A', make: async () => bill('A') }, nhip = () => new Promise((r) => { setTimeout(r); });
    const lan1 = [jobs.run(viec), jobs.run(viec)]; await nhip();
    expect(cho.length).toBe(1);
    cho[0]!(new Error('máy in')); await Promise.all(lan1);
    expect([ra, jobs.failed().map((j) => j.no)]).toEqual([[], ['A']]);
    const lan2 = jobs.run(jobs.failed()[0]!); await nhip(); cho[1]!(); await lan2;
    expect([ra, jobs.failed()]).toEqual([['A'], []]);
  });
  it('in hỏng: giữ lại đúng đơn đó một dòng, in lại được thì hết báo; bỏ qua thì thôi', async () => {
    const m = may();
    m.loi.con = 3;
    await m.jobs.run(m.lai('A')); await m.jobs.run(m.lai('A')); await m.jobs.run(m.lai('B'));
    expect(m.jobs.failed().map((j) => j.no)).toEqual(['A', 'B']);
    await m.jobs.run(m.jobs.failed()[0]!);
    m.jobs.drop('B');
    expect([m.ra, m.jobs.failed()]).toEqual([['A'], []]);
  });
});
