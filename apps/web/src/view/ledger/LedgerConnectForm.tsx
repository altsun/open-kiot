// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 03:38 PM Johnny Chu - Chu Hoàng Anh] P4-3 — VIEW form nối Open Kế toán, nằm trên danh sách "Kết nối Kế toán". Ô khoá API không gắn với trạng thái React: đọc một lần lúc bấm rồi xoá ngay, trước khi gọi máy chủ.
import { useRef, type FormEvent } from 'react';
import { Btn, ErrorBox, Loading } from '@bizcity/web-shell/ui-kit';
import { useLedgerConnect } from '../../controller/ledger/useLedgerConnect';
import { vi } from '../../i18n/vi';
import type { KeyedCall } from '../../model/http';

const PROBLEMS = { url: vi.ledgerNeedUrl, tenant: vi.ledgerNeedTenant, key: vi.ledgerNeedKey, misplaced: vi.ledgerMisplaced } as const;

export function LedgerConnectForm({ call, onSaved }: { call: KeyedCall; onSaved: () => void }) {
  const x = useLedgerConnect(call, onSaved);
  const key = useRef<HTMLInputElement>(null);
  if (x.loading) return <Loading />;
  if (x.loadError) return <ErrorBox error={x.loadError} />;
  if (!x.allowed) return <p className="bz-hint">{vi.ledgerOwnerOnly}</p>;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const typed = key.current?.value.trim() ?? '';
    if (key.current) key.current.value = '';
    void x.submit(typed);
  };
  const invalid = (p: string) => (x.problem === p ? ' bz-invalid' : '');
  return (<>
    <form className="kiot-ledger" onSubmit={submit} autoComplete="off" noValidate aria-label={vi.ledgerForm}>
      <h2>{x.state?.connected ? vi.ledgerChange : vi.ledgerConnect}</h2>
      <div className={`bz-field${invalid('url')}`}>
        <label htmlFor="lg-url">{vi.ledgerUrl}</label>
        <input id="lg-url" inputMode="url" placeholder="https://" value={x.form.base_url} disabled={x.busy} onChange={(e) => x.set({ base_url: e.target.value })} />
      </div>
      <div className={`bz-field${invalid('tenant')}`}>
        <label htmlFor="lg-tenant">{vi.ledgerTenant}</label>
        <input id="lg-tenant" value={x.form.remote_tenant} disabled={x.busy} onChange={(e) => x.set({ remote_tenant: e.target.value })} />
      </div>
      <div className={`bz-field${invalid('key')}`}>
        <label htmlFor="lg-key">{vi.ledgerKey}</label>
        <input id="lg-key" ref={key} disabled={x.busy} type="password" autoComplete="off" spellCheck={false} data-1p-ignore data-lpignore="true" aria-describedby="lg-key-h" />
        <span id="lg-key-h" className="bz-hint">{x.keepsKey ? vi.ledgerKeyKept : vi.ledgerKeyHint}</span>
      </div>
      {x.state?.paused_at ? <p className="bz-hint">{vi.ledgerResumes}</p> : null}
      {x.problem ? <p className="bz-field-error" role="alert">{PROBLEMS[x.problem]}</p> : null}
      {x.failure ? <p className="bz-field-error" role="alert">{x.failure.unsure ? vi.ledgerUnsure : `${x.failure.message}${x.failure.code ? ` (${x.failure.code})` : ''}. ${vi.ledgerRetype}`}</p> : null}
      {x.saved ? <p role="status">{vi.ledgerSaved}</p> : null}
      <Btn tone="primary" type="submit" busy={x.busy}>{vi.ledgerSubmit}</Btn>
    </form>
    {x.state?.connected ? (
      <div className="kiot-ledger">
        <label><input type="checkbox" checked={x.cashDiff} disabled={x.busy} onChange={(e) => { void x.setCashDiff(e.target.checked); }} /> {vi.ledgerCashDiff}</label>
        <span className="bz-hint">{vi.ledgerCashDiffHint}</span>
        {x.cashDiffError ? <p className="bz-field-error" role="alert">{vi.ledgerCashDiffFailed}: {x.cashDiffError}</p> : null}
      </div>
    ) : null}
  </>);
}
