// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 03:38 PM Johnny Chu - Chu Hoàng Anh] P4-3 — form nối Open Kế toán: khi nào phải nhập khoá, nội dung gửi, câu lỗi không lặp lại khoá.
import { describe, expect, it } from 'vitest';
import { connectBody, failureOf, formProblem, ledgerApi } from '../src/model/ledger/connect';

const KEY = 'khoa-thu-nghiem-0123456789';
const NONE = { connected: false, base_url: null, remote_tenant: null, paused_at: null, cash_diff_journal: true };
const JOINED = { ...NONE, connected: true, base_url: 'https://kt.vi-du.test', remote_tenant: 'gia' };

describe('P4-3 form nối Open Kế toán', () => {
  it('chưa nối hoặc đổi địa chỉ thì phải nhập khoá; đúng địa chỉ đang nối thì để trống được', () => {
    const f = { base_url: 'https://kt.vi-du.test/', remote_tenant: 'gia' };
    expect(formProblem(NONE, f, false)).toBe('key');
    expect(formProblem(NONE, f, true)).toBeNull();
    expect(formProblem(JOINED, f, false)).toBeNull();
    expect(formProblem(JOINED, { ...f, base_url: 'https://khac.vi-du.test' }, false)).toBe('key');
    expect(formProblem(JOINED, { ...f, base_url: 'kt.vi-du' }, true)).toBe('url');
    expect(formProblem(JOINED, { ...f, remote_tenant: ' ' }, true)).toBe('tenant');
  });
  it('khoá dán nhầm vào ô địa chỉ hoặc mã đơn vị thì chặn trước khi gửi', () => {
    const k = `kt_${'aB3-_'.repeat(6)}xy`;
    for (const f of [{ base_url: k, remote_tenant: 'gia' }, { base_url: 'https://kt.vi-du.test', remote_tenant: k }, { base_url: `https://kt.vi-du.test/${k}`, remote_tenant: 'gia' }]) expect(formProblem(JOINED, f, true)).toBe('misplaced');
  });
  it('để trống khoá thì không gửi trường api_key', () => {
    expect(connectBody({ base_url: ' https://a.test ', remote_tenant: ' gia ' }, '')).toEqual({ base_url: 'https://a.test', remote_tenant: 'gia' });
    expect(connectBody({ base_url: 'https://a.test', remote_tenant: 'gia' }, KEY)).toMatchObject({ api_key: KEY });
  });
  it('lỗi có lặp lại khoá thì che, ở cả câu và mã; phần đính kèm của lỗi không được giữ', () => {
    const e = Object.assign(new Error(`khoá ${KEY} sai, thử lại ${KEY}`), { code: `X_${KEY}`, status: 409, details: { api_key: KEY } });
    const f = failureOf(e, KEY);
    expect(f).toEqual({ message: 'khoá *** sai, thử lại ***', code: 'X_***', unsure: false });
    expect(failureOf(new Error('Từ chối'), '').message).toBe('Từ chối');
    expect(failureOf(undefined, KEY)).toEqual({ message: '', code: '', unsure: true });
  });
  it('mất trả lời thì báo chưa rõ, không báo là chưa lưu; mỗi lần bấm là một khoá chống lặp mới', async () => {
    expect(failureOf(new DOMException('timed out', 'TimeoutError'), KEY).unsure).toBe(true);
    const seen: unknown[] = [];
    await ledgerApi(async (id, input, o) => { seen.push([id, input, o?.key]); return NONE; }).connect({ base_url: 'https://a.test', remote_tenant: 'gia' }, KEY);
    expect(seen).toEqual([['kiot.ke-toan.noi', { base_url: 'https://a.test', remote_tenant: 'gia', api_key: KEY }, undefined]]);
  });
});
