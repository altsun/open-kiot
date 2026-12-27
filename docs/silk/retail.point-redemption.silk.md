---
silk: bizcity_silk_thread@1
id: retail.point-redemption
title: Đổi điểm lấy quà hoặc voucher tại quầy
intent: Khách dùng điểm đổi quà hoặc voucher ngay trong đơn; điểm trừ một lần, voucher dùng một lần, và huỷ đơn thì khách không mất gì.
keywords: [đổi điểm, đổi quà, voucher đổi điểm, redeem, reward, loyalty voucher]
version: 0.1.0
language: vi
repo: hoanganh8389/open-kiot
commit: a5ea45c466a9bd837907115da88db65020097ab7
updated: 2026-12-27
origin: retrospective
spec: proposed
implementation: partial
verification: none
acceptance: not-recorded
sharing: repo
contributors: [gh:H-Joyy]
---

<!-- sinh bằng silk.mjs new (việc L2-DOI-DIEM); trạng thái để mức thấp nhất, nâng khi có bằng chứng -->

# Silk — Đổi điểm lấy quà hoặc voucher tại quầy

## Ý định

Khách dùng điểm đổi quà hoặc voucher ngay trong đơn; điểm trừ một lần, voucher dùng một lần, và huỷ đơn thì khách không mất gì.

## Quy tắc hiện hành

| ID | Quy tắc | Nguồn |
|---|---|---|
| R01 | Phần thưởng chỉ đổi được khi đủ hạng, trong thời gian, đơn đủ mức tối thiểu và khách đủ điểm; giá điểm theo hạng ghi đè giá gốc | `packages/retail-kernel/src/rewards.ts#quoteRedeem` |
| R02 | Đổi điểm trừ lô hết hạn sớm nhất trước, trong lúc khoá sổ của khách; không đủ điểm thì cả đơn bị từ chối, không trừ một phần | `packages/retail-kernel/src/point-ledger.ts#takePoints` · `apps/api/src/diem/ghi-doi-diem.ts#recordRedeem` |
| R03 | Quà đổi điểm là dòng giá 0 có trừ tồn, không đổi tổng tiền, không trả lại được và không bị đòi trả kèm | `apps/api/src/diem/doi-diem.ts#planRedeem` · `packages/retail-kernel/src/returns.ts#returnableLines` |
| R04 | Voucher đổi điểm trừ sau khuyến mại, chia vào dòng theo tiền dòng, tổng đúng bằng số đã giảm, không quá tiền hàng; phần trăm kẹp mức tối đa | `packages/retail-kernel/src/voucher.ts#voucherOnLines` · `packages/retail-kernel/src/voucher.ts#voucherFace` |
| R05 | Mỗi voucher dùng một lần, đúng khách được phát, còn hạn, đủ đơn tối thiểu; mỗi đơn một voucher đổi điểm | `packages/retail-kernel/src/voucher.ts#voucherBlock` · `apps/api/src/diem/ghi-doi-diem.ts#recordRedeem` |
| R06 | Voucher chỉ phát khi đơn hoàn tất; huỷ đơn chờ tiền thì điểm về với đúng hạn dùng cũ và voucher đã dùng thành còn dùng được | `apps/api/src/diem/ghi-doi-diem.ts#completeSale` · `apps/api/src/diem/ghi-doi-diem.ts#undoRedeem` |

## Ghi công

- gh:H-Joyy — làm ra luật trong hoanganh8389/open-ketoan@e387cf7f4e566a2bada0737756187175f1f35705

## Lịch sử

- 2026-12-27: hồi cứu (origin retrospective) từ hoanganh8389/open-ketoan@e387cf7f4e566a2bada0737756187175f1f35705; không tính là bằng chứng native (UIU-05b).

## Nguồn

- `packages/retail-kernel/src/rewards.ts`
- `packages/retail-kernel/src/point-ledger.ts`
- `apps/api/src/diem/ghi-doi-diem.ts`
- `apps/api/src/diem/doi-diem.ts`
- `packages/retail-kernel/src/returns.ts`
- `packages/retail-kernel/src/voucher.ts`
