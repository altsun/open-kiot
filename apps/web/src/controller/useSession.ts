// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-26 11:59 PM Johnny Chu - Chu Hoàng Anh] SR-K1B — CONTROLLER phiên: giữ vé trong bộ nhớ (không localStorage), khôi phục bằng cookie khi mở trang, đưa hàm gọi có vé cho app.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ActionRoutes } from '@bizcity/web-shell/action-client';
import type { LoginResult } from '@bizcity/web-shell/auth-model';
import { httpCall } from '../model/http'; // [2026-12-27 11:15 AM Johnny Chu - Chu Hoàng Anh] P3-2 — khoá chống trùng do màn đưa vào
import { createSessionCall, expelReason, restore, stageAfter, type Stage } from '../model/session';
import { shopInfo } from './print/shop-info';
import { tracker } from '../model/activity/tracker';

export function useSession(routes: ActionRoutes) {
  const token = useRef<string | null>(null);
  const [stage, setStage] = useState<Stage>({ kind: 'checking' });
  const makeCall = useCallback((t: string | null) => httpCall(routes, (): Record<string, string> => (t ? { authorization: `Bearer ${t}` } : {})), [routes]);
  const anon = useMemo(() => makeCall(null), [makeCall]);
  const signedIn = useCallback((r: LoginResult) => { token.current = r.accessToken; setStage(stageAfter(r)); }, []);
  const signedOut = useCallback(() => { token.current = null; setStage({ kind: 'signin' }); }, []);
  const call = useMemo(() => tracker.watch(createSessionCall({
    makeCall, getToken: () => token.current, refresh: (failed) => restore(anon, failed),
    onToken: (r) => { token.current = r.accessToken; }, onExpired: (id, why) => { tracker.expelled(expelReason(why), id); signedOut(); }, // P5-DAYRA
  })), [makeCall, anon, signedOut]);
  useEffect(() => { void restore(anon).then((r) => (r ? signedIn(r) : signedOut())); }, [anon, signedIn, signedOut]);
  useEffect(() => { if (stage.kind === 'app') shopInfo.load(call); }, [stage.kind, call]); // P5-TC
  return { stage, call, signedIn, signedOut };
}
