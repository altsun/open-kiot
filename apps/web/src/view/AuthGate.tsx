// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-31 09:29 PM Johnny Chu - Chu Hoàng Anh] L1-GIAO-DIEN — khối chờ dùng State của ui-kit.
// [2026-12-26 11:59 PM Johnny Chu - Chu Hoàng Anh] SR-K1B — VIEW cổng đăng nhập: màn của lõi (SignInScreen u1, ChangePasswordScreen u9 — @bizcity/web-shell); Kiot không vẽ lại màn đăng nhập.
// [2027-01-01 01:26 AM Johnny Chu - Chu Hoàng Anh] DN-BO-DON-VI — bỏ ô Mã đơn vị khỏi màn đăng nhập (chủ 2027-01-01). Khi có phần quản lý nhiều cửa hàng thì hiện ô chọn cửa hàng, không bắt gõ mã.
import { useMemo } from 'react';
import type { ActionRoutes } from '@bizcity/web-shell/action-client';
import { AuthStyles, ChangePasswordScreen, SignInScreen } from '@bizcity/web-shell/auth-screen';
import { TOKENS_CSS } from '@bizcity/web-shell/ui-kit-tokens';
import { State } from '@bizcity/web-shell/ui-kit';
import { UI_KIT_CSS } from '@bizcity/web-shell/ui-kit-css';
import { useSession } from '../controller/useSession';
import { ONE_SHOP, withoutPlaceholder } from '../model/sign-in';
import { Root } from './Root';
import { vi } from '../i18n/vi';

export function AuthGate({ routes, tenantCode }: { routes: ActionRoutes; tenantCode?: string }) {
  const { stage, call, signedIn, signedOut } = useSession(routes), signInCall = useMemo(() => withoutPlaceholder(call), [call]);
  if (stage.kind === 'app') return <Root call={call} onSignedOut={signedOut} />;
  return (
    <>
      <style>{TOKENS_CSS}{UI_KIT_CSS}</style>
      <AuthStyles />
      {stage.kind === 'checking' ? <State kind="loading" title={vi.loading} />
        : stage.kind === 'change-password'
          ? <ChangePasswordScreen call={call} user={stage.login.user} onChanged={signedIn} onSignedOut={signedOut} />
          : <SignInScreen call={signInCall} appName={vi.appName} tenantCode={tenantCode || ONE_SHOP} onSignedIn={signedIn} />}
    </>
  );
}
