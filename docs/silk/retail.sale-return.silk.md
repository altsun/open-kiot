---
silk: bizcity_silk_thread@1
id: retail.sale-return
title: Phiếu trả hàng tại quầy
intent: Khách trả hàng ở quầy: hoàn đúng tiền đã trả cho phần hàng trả, tách chưa thuế / thuế, lần trả nốt khớp đúng tiền dòng, hàng về kho, quá hạn phải có người duyệt — cùng số với module pos của open-ketoan và luật hoàn hàng của open-pos.
keywords: [trả hàng, hoàn tiền, hạn đổi trả, quà tặng, return, refund]
version: 0.1.0
language: vi
repo: hoanganh8389/open-kiot
commit: 09c5d0f037b6a7735b89664728d0248762fbb3b9
updated: 2026-12-27
origin: native
spec: proposed
implementation: partial
verification: none
acceptance: not-recorded
sharing: repo
---

<!-- sinh bằng silk.mjs new (việc POS-TR); trạng thái để mức thấp nhất, nâng khi có bằng chứng -->

# Silk — Phiếu trả hàng tại quầy

## Ý định

Khách trả hàng ở quầy: hoàn đúng tiền đã trả cho phần hàng trả, tách chưa thuế / thuế, lần trả nốt khớp đúng tiền dòng, hàng về kho, quá hạn phải có người duyệt — cùng số với module pos của open-ketoan và luật hoàn hàng của open-pos.

## Quy tắc hiện hành

| ID | Quy tắc | Nguồn |
|---|---|---|
| R01 | Tiền hoàn một dòng: lần chưa nốt = làm tròn (tiền dòng × SL trả ÷ SL bán); lần trả nốt nhận phần còn lại, nên tổng các lần hoàn bằng tiền dòng | `packages/retail-kernel/src/returns.ts#refundFor` |
| R02 | Tách tiền hoàn: lần trả nốt lấy phần chưa thuế còn lại của dòng; lần khác chưa thuế = làm tròn (tiền hoàn ÷ (1 + thuế suất)); thuế = tiền hoàn − chưa thuế | `packages/retail-kernel/src/returns.ts#splitRefund` |
| R03 | SL trả mỗi dòng > 0 và không vượt số còn trả được (đã bán − đã trả); thiếu lý do hoặc không chọn dòng ⇒ từ chối | `packages/retail-kernel/src/returns.ts#computeReturn` |
| R04 | Hạn trả tính theo ngày lịch từ ngày bán (cài đặt, mặc định 3); quá hạn chỉ người có quyền duyệt lập được, kèm ghi chú duyệt, phiếu ghi người duyệt | `packages/retail-kernel/src/returns.ts#daysSince` · `packages/retail-kernel/src/returns.ts#returnDeadline` · `apps/api/src/actions/tra-hang.ts#returnCreateAction` |
| R05 | Quà tay: còn giữ hàng mua thì giữ hết quà; trả hết hàng mua thì phải trả hết quà còn giữ | `packages/retail-kernel/src/returns.ts#requiredGiftReturns` |
| R06 | Một phiếu trả ghi trong một giao dịch có khoá đơn gốc: hai phiếu trả cùng đơn ghi lần lượt; hàng về kho quầy nhận trả; đơn gốc thành trả một phần / đã trả; đơn huỷ không trả được | `apps/api/src/actions/tra-hang.ts#returnCreateAction` |

## Nguồn

- `packages/retail-kernel/src/returns.ts`
- `apps/api/src/actions/tra-hang.ts`
