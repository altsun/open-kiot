// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-26 11:59 PM Johnny Chu - Chu Hoàng Anh] SR-K1B — phiên web Kiot: khung sau đăng nhập, gắn vé, 401 ⇒ làm mới một lần, làm mới hỏng ⇒ hết phiên, core.auth.* không tự làm mới.
// [2026-12-28 11:14 PM Johnny Chu - Chu Hoàng Anh] L1-MAT-MANG-3 — mất mạng lúc làm mới vé không phải là hết phiên.
import { describe, expect, it } from 'vitest';
import { createSessionCall, expelReason, inTurn, MAX_RETRIES, restore, stageAfter } from '../src/model/session';

const login = (t: string, must = false) => ({ accessToken: t, user: { id: '1', email: 'a@vi-du.test' }, mustChangePassword: must });
const unauth = Object.assign(new Error('401'), { status: 401, code: 'UNAUTHORIZED' });

function harness(opts: { refreshTo?: string | null; failWith?: unknown } = {}) {
  let token: string | null = 'cu';
  const seen: (string | null)[] = [];
  let expired = 0, refreshed = 0;
  const call = createSessionCall({
    makeCall: (t) => async (id) => { seen.push(t); if (t === 'cu') throw opts.failWith ?? unauth; return { ok: t }; },
    getToken: () => token,
    refresh: async () => { refreshed++; return opts.refreshTo ? login(opts.refreshTo) : null; },
    onToken: (r) => { token = r.accessToken; },
    onExpired: () => { expired++; },
  });
  return { call, seen, get: () => ({ token, expired, refreshed }) };
}

describe('SR-K1B phiên web', () => {
  it('mật khẩu tạm ⇒ bắt đổi trước khi vào app', () => {
    expect(stageAfter(login('x', true)).kind).toBe('change-password');
    expect(stageAfter(login('x')).kind).toBe('app');
  });

  it('401 ⇒ làm mới một lần, gọi lại với vé mới', async () => {
    const h = harness({ refreshTo: 'moi' });
    expect(await h.call('kiot.quay.list', {})).toEqual({ ok: 'moi' });
    expect(h.seen).toEqual(['cu', 'moi']);
    expect(h.get()).toMatchObject({ token: 'moi', refreshed: 1, expired: 0 });
  });

  it('làm mới hỏng ⇒ hết phiên, ném lỗi gốc', async () => {
    const h = harness({ refreshTo: null });
    await expect(h.call('kiot.quay.list', {})).rejects.toBe(unauth);
    expect(h.get()).toMatchObject({ refreshed: 1, expired: 1 });
  });

  it('hỏi vé mới mà máy chủ không trả lời thì ở lại màn, có mạng lại thì gọi được; máy chủ từ chối mới là hết phiên', async () => {
    let token = 'cu', loi: unknown = Object.assign(new Error('mạng'), { status: 0 }), expired = 0;
    const call = createSessionCall({
      makeCall: (t) => async () => { if (t === 'cu') throw unauth; return { ok: t }; }, getToken: () => token,
      refresh: async (failed) => { if (loi) { failed(loi); return null; } return login('moi'); }, onToken: (r) => { token = r.accessToken; }, onExpired: () => { expired++; },
    });
    await expect(call('kiot.quay.list', {})).rejects.toBe(loi);
    loi = Object.assign(new Error('502'), { status: 502 });
    await expect(call('kiot.quay.list', {})).rejects.toBe(loi);
    expect(expired).toBe(0);
    loi = Object.assign(new Error('403'), { status: 403 });
    await expect(call('kiot.quay.list', {})).rejects.toBe(unauth);
    expect(expired).toBe(1);
    loi = null;
    expect(await call('kiot.quay.list', {})).toEqual({ ok: 'moi' });
  });

  it('mất mạng lúc làm mới vé, có mạng lại mà vé đã bị thu hồi thì vẫn về màn đăng nhập, kèm đúng lý do', async () => {
    const thuHoi = Object.assign(new Error('401'), { status: 401, code: 'UNAUTHORIZED', details: { reason: 'AUTH_SESSION_REVOKED' } }), mat = Object.assign(new Error('mạng'), { status: 0 });
    for (const [sau, lyDo] of [[thuHoi, 'AUTH_SESSION_REVOKED'], [null, 'NETWORK']] as const) {
      let loi: unknown = mat;
      const ra: string[] = [];
      const call = createSessionCall({
        makeCall: () => async () => { throw unauth; }, getToken: () => 'cu',
        refresh: async (failed) => { if (loi) failed(loi); return null; }, onToken: () => undefined, onExpired: (_id, why) => { ra.push(expelReason(why)); },
      });
      await expect(call('kiot.quay.list', {})).rejects.toBe(mat);
      expect(ra).toEqual([]);
      loi = sau;
      await expect(call('kiot.quay.list', {})).rejects.toBe(unauth);
      expect(ra).toEqual([lyDo]);
    }
  });

  it('lỗi khác 401 không làm mới', async () => {
    const forbidden = Object.assign(new Error('403'), { status: 403, code: 'FORBIDDEN' });
    const h = harness({ refreshTo: 'moi', failWith: forbidden });
    await expect(h.call('kiot.quay.list', {})).rejects.toBe(forbidden);
    expect(h.get().refreshed).toBe(0);
  });

  it('đổi mật khẩu xong thì giữ vé mới: lần gọi sau không bị coi là hết phiên', async () => {
    let token: string | null = 'cu';
    const seen: (string | null)[] = [];
    const call = createSessionCall({
      makeCall: (t) => async (id) => { seen.push(t); return id === 'core.auth.change-password' ? login('moi') : { ok: t }; },
      getToken: () => token, refresh: async () => null, onToken: (r) => { token = r.accessToken; }, onExpired: () => { token = null; },
    });
    await call('core.auth.change-password', {});
    expect(await call('kiot.quay.list', {})).toEqual({ ok: 'moi' });
    expect(seen).toEqual(['cu', 'moi']);
  });

  it('đăng nhập và làm mới bị 401 thì không làm mới (không vòng lặp); me, đăng xuất, đổi mật khẩu hết vé thì có', async () => {
    for (const id of ['core.auth.login', 'core.auth.refresh']) {
      const h = harness({ refreshTo: 'moi' });
      await expect(h.call(id, {})).rejects.toBe(unauth);
      expect(h.get().refreshed).toBe(0);
    }
    for (const id of ['core.auth.me', 'core.auth.logout', 'core.auth.change-password']) {
      const h = harness({ refreshTo: 'moi' });
      expect(await h.call(id, {})).toEqual({ ok: 'moi' });
      expect(h.get().refreshed).toBe(1);
    }
  });

  it('sai mật khẩu hiện tại là câu trả lời, không phải hết vé', async () => {
    const wrong = Object.assign(new Error('401'), { status: 401, code: 'UNAUTHORIZED', details: { reason: 'AUTH_INVALID_CREDENTIALS' } });
    const h = harness({ refreshTo: 'moi', failWith: wrong });
    await expect(h.call('core.auth.change-password', {})).rejects.toBe(wrong);
    expect(h.get()).toMatchObject({ refreshed: 0, expired: 0 });
  });

  it('nhiều lần gọi cùng hết vé ⇒ làm mới đúng một lần, lần nào cũng xong', async () => {
    const h = harness({ refreshTo: 'moi' });
    expect(await Promise.all(['a', 'b', 'core.auth.me'].map((id) => h.call(id, {})))).toEqual([{ ok: 'moi' }, { ok: 'moi' }, { ok: 'moi' }]);
    expect(h.get()).toMatchObject({ refreshed: 1, expired: 0 });
  });

  it('câu 401 về trễ, sau khi vé đã mới ⇒ gọi lại bằng vé mới, không làm mới thêm', async () => {
    let token = 'cu', refreshed = 0;
    const call = createSessionCall({
      makeCall: (t) => async () => { if (t === 'cu') { token = 'moi'; throw unauth; } return { ok: t }; },
      getToken: () => token, refresh: async () => { refreshed++; return login('khac'); }, onToken: () => {}, onExpired: () => {},
    });
    expect(await call('kiot.quay.list', {})).toEqual({ ok: 'moi' });
    expect(refreshed).toBe(0);
  });

  /** Cửa sổ kia thay vé ngay sau khi cửa sổ này vừa nhận: `dead` vé đầu tiên đều bị từ chối. */
  function other(dead: number) {
    let token = 'v0', n = 0, expired = 0;
    const keys: (string | undefined)[] = [];
    const call = createSessionCall({
      makeCall: (t) => async (_id, _input, opts) => { keys.push(opts?.key); if (Number(t?.slice(1)) < dead) throw unauth; return { ok: t }; },
      getToken: () => token, refresh: async () => login(`v${++n}`), onToken: (r) => { token = r.accessToken; }, onExpired: () => { expired++; },
    });
    return { call, keys, get: () => ({ refreshed: n, expired }) };
  }

  it('vé vừa nhận bị cửa sổ kia thay ⇒ làm mới tiếp, vẫn đúng khoá chống trùng cũ, không bị đăng xuất', async () => {
    const w = other(2);
    expect(await w.call('kiot.sale.checkout', {}, { key: 'k1' })).toEqual({ ok: 'v2' });
    expect(w.keys).toEqual(['k1', 'k1', 'k1']);
    expect(w.get()).toEqual({ refreshed: 2, expired: 0 });
  });

  it('vé nào cũng bị từ chối ⇒ dừng sau số lần đã định, trả lỗi gốc', async () => {
    const w = other(Infinity);
    await expect(w.call('kiot.quay.list', {})).rejects.toBe(unauth);
    expect(w.keys).toHaveLength(MAX_RETRIES + 1);
    expect(w.get().refreshed).toBe(MAX_RETRIES);
  });

  it('làm mới vé xếp hàng giữa các cửa sổ khi trình duyệt có khoá', async () => {
    const log: string[] = [];
    let tail = Promise.resolve();
    const locks = { request: (_: string, work: () => Promise<unknown>) => { const p = tail.then(work); tail = p.then(() => undefined); return p; } } as unknown as LockManager;
    const job = (n: string) => () => { log.push(`+${n}`); return Promise.resolve().then(() => { log.push(`-${n}`); }); };
    await Promise.all([inTurn(job('1'), locks), inTurn(job('2'), locks)]);
    expect(log).toEqual(['+1', '-1', '+2', '-2']);
  });

  it('hết phiên: báo lời gọi châm ngòi và lý do máy chủ từ chối làm mới; không tới được máy chủ thì là mất mạng', async () => {
    const seen: unknown[] = [], why = { status: 401, code: 'UNAUTHORIZED', details: { reason: 'AUTH_REFRESH_REUSED' } };
    const call = createSessionCall({ makeCall: () => async () => { throw unauth; }, getToken: () => 'cu', refresh: (failed) => restore(async () => { throw why; }, failed), onToken: () => {}, onExpired: (id, e) => { seen.push(id, expelReason(e)); } });
    await expect(call('kiot.sale.list', {})).rejects.toBe(unauth);
    expect(seen).toEqual(['kiot.sale.list', 'AUTH_REFRESH_REUSED']);
    expect([expelReason({ status: 401, code: 'UNAUTHORIZED' }), expelReason({ status: 502 }), expelReason(new TypeError('Failed to fetch')), expelReason(null)]).toEqual(['UNAUTHORIZED', '502', 'NETWORK', 'NETWORK']);
  });

  it('khôi phục: cookie còn ⇒ kết quả đăng nhập; không ⇒ null', async () => {
    expect(await restore(async () => login('r'))).toMatchObject({ accessToken: 'r' });
    expect(await restore(async () => { throw unauth; })).toBeNull();
  });
});
