// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:40 PM Johnny Chu - Chu Hoàng Anh] L1-KHUNG — VIEW màn lỗi và trang không có (ADAPT open-pos@104b3075:react/src/app/shell/RouteError.tsx): một màn hỏng không làm trắng cả trang.
import { Component, type ReactNode } from 'react';
import { Btn } from '@bizcity/web-shell/ui-kit';
import { TOKENS_CSS } from '@bizcity/web-shell/ui-kit-tokens';
import { UI_KIT_CSS } from '@bizcity/web-shell/ui-kit-css';
import { useSaleT } from '../../i18n/sale';
import { SALE_HASH } from '../../model/route';
import { isStaleChunk, reloadForNewVersion } from '../../model/stale-chunk';

interface Caught { error: unknown; reloading: boolean }

/** Sang địa chỉ khác (`at` đổi) thì thử vẽ lại; màn đang chạy tốt không bị dựng lại. */
export class ScreenGuard extends Component<{ at: string; children: ReactNode }, { caught: Caught | null }> {
  override state = { caught: null as Caught | null };
  static getDerivedStateFromError(error: unknown) { return { caught: { error, reloading: false } }; }
  /** Chạy đúng một lần cho mỗi lỗi. */
  override componentDidCatch(error: unknown) {
    if (isStaleChunk(error) && reloadForNewVersion()) this.setState({ caught: { error, reloading: true } });
  }
  override componentDidUpdate(before: { at: string }) { if (before.at !== this.props.at && this.state.caught) this.setState({ caught: null }); }
  override render() { return this.state.caught ? <Crash {...this.state.caught} /> : this.props.children; }
}

const Frame = ({ role, children }: { role: 'alert' | 'status'; children: ReactNode }) => <div className="kiot-crash" role={role}><style>{TOKENS_CSS}{UI_KIT_CSS}</style>{children}</div>;
const toSale = () => { location.hash = SALE_HASH; };

function Crash({ error, reloading }: Caught) {
  const { t } = useSaleT();
  if (reloading) return <Frame role="status">{t('crash_reloading')}</Frame>;
  const detail = error instanceof Error ? error.message : String(error ?? '');
  return (
    <Frame role="alert">
      <h1>{t('crash_title')}</h1>
      <p>{t(isStaleChunk(error) ? 'crash_stale' : 'crash_text')}</p>
      <span><Btn tone="primary" onClick={() => location.reload()}>{t('crash_reload')}</Btn> <Btn onClick={toSale}>{t('to_sale')}</Btn></span>
      {detail ? <details><summary>{t('crash_detail')}</summary><p>{detail}</p></details> : null}
    </Frame>
  );
}

export function NotFound() {
  const { t } = useSaleT();
  return <Frame role="alert"><h1>{t('page_404')}</h1><Btn tone="primary" onClick={toSale}>{t('to_sale')}</Btn></Frame>;
}
