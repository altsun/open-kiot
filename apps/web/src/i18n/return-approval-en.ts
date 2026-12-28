// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 12:25 AM Johnny Chu - Chu Hoàng Anh] L2-TRA-DUYET-MAN — return approval and return rules, English.
import type { returnApprovalVi } from './return-approval-vi';

export const returnApprovalEn: Record<keyof typeof returnApprovalVi, string> = {
  ra_tab_returns: 'Returns', ra_tab_requests: 'Approval requests', ra_condition: 'Condition', ra_condition_of: 'Condition of {name}', ra_good: 'Intact', ra_bad: 'Faulty or expired', ra_no_bad_kho: 'This branch has no returned-goods warehouse, so it cannot take faulty or expired goods yet.',
  ra_need_late: 'Past the return date: choose the goods, enter the reason and send a request. Someone else with approval rights must approve before you can create the return.', ra_need_cross_shop: 'Sold at another store, and this store does not take those returns: choose the goods, enter the reason and send a request.',
  ra_send: 'Send for approval', ra_check: 'Check again', ra_wait: 'Waiting for approval. Sent by {name} at {at}, reason: {reason}.', ra_approved: 'Approved by {name}. The return must match what was approved.', ra_approved_note: 'Approved by {name}: {note}. The return must match what was approved.', ra_rejected: 'Rejected by {name}: {note}. Change it and send a new request.',
  ra_loading: 'Loading requests…', ra_none: 'No requests in this range.', ra_failed: 'Could not load the approval requests', ra_status: 'Status', ra_all: 'All', 'ra_st.pending': 'Waiting', 'ra_st.approved': 'Approved', 'ra_st.rejected': 'Rejected', 'ra_st.used': 'Return created',
  ra_kind: 'Type', ra_late: 'Late', ra_cross: 'Other store', ra_goods: 'Goods', ra_sent: 'Sent by', ra_result: 'Decision', ra_branch: 'Returned to', ra_common: 'Common', ra_own: 'You sent this request; someone else must decide.',
  ra_approve: 'Approve', ra_reject: 'Reject', ra_ask_approve: 'Allow the return of {goods} from order {no} and refund {amount}.', ra_ask_reject: 'Do not allow the return of {goods} from order {no}.', ra_note: 'Note (optional)', ra_reject_reason: 'Reason for rejecting',
  rr_title: 'Taking returns', rr_intro: 'Orders from another store can be returned here only when both stores share a tax code. Faulty and expired goods go to the returned-goods warehouse, not back on sale.', rr_tax: 'Tax code', rr_tax_of: 'Tax code of {branch}', rr_kho: 'Returned-goods warehouse', rr_kho_of: 'Returned-goods warehouse of {branch}',
  rr_days: 'Return days', rr_days_of: 'Return days of {branch}', rr_days_common: 'common: {n}', rr_other: 'Take other stores’ orders', rr_other_of: 'Take other stores’ orders at {branch}', rr_save: 'Save', rr_ask: 'Save the return rules of {branch}', rr_reason: 'Reason for the change', rr_days_bad: 'Return days go from 0 to 60; leave empty to use the common number.',
};
