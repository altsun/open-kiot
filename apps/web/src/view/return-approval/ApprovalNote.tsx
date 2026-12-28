// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 12:26 AM Johnny Chu - Chu Hoàng Anh] L2-TRA-DUYET-MAN — VIEW câu báo bước duyệt trong hộp Hoàn hàng: vì sao phải xin duyệt, ai gửi, ai duyệt hoặc từ chối.
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { dateTime } from '@bizcity/web-shell/format';
import type { Gate } from '../../model/return-approval/api';
import type { Fmt } from '../../model/sale/money';

export function ApprovalNote({ gate, t, f }: { gate: Gate; t: ShellT; f: Fmt }) {
  const { step, why, request: r } = gate;
  if (step === 'direct' || step === 'stop') return null;
  return (
    <div data-testid="approval" data-step={step}>
      {step === 'wait' && r ? <p className="ks-warn" role="status">{t('ra_wait', { name: r.requested_by_name, at: dateTime(r.requested_at, f), reason: r.reason })}</p>
        : step === 'approved' && r ? <p role="status">{t(r.decision_note ? 'ra_approved_note' : 'ra_approved', { name: r.decided_by_name, note: r.decision_note })}</p>
          : <><p className="ks-warn" role="status">{t(`ra_need_${why ?? 'late'}`)}</p>{r ? <p className="ks-warn">{t('ra_rejected', { name: r.decided_by_name, note: r.decision_note })}</p> : null}</>}
    </div>
  );
}
