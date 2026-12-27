---
silk: bizcity_silk_thread@1
id: retail.return-approval
title: Duyệt trả hàng quá hạn và nơi được nhận trả
intent: Hàng trả trễ hạn hoặc mua ở cửa hàng khác vẫn nhận được khi có người thứ hai duyệt đúng món, đúng số; hàng lỗi không quay lại kệ bán; đơn đã lên hoá đơn công ty thì kế toán xử lý.
keywords: [trả quá hạn, duyệt trả hàng, trả khác cửa hàng, mã số thuế, hàng lỗi, kho hàng trả lại]
version: 0.1.0
language: vi
repo: hoanganh8389/open-kiot
commit: 9ae20fade8e934a0149de8f20cd32001e3bfc92b
updated: 2026-12-28
origin: retrospective
spec: proposed
implementation: partial
verification: none
acceptance: not-recorded
sharing: repo
contributors: [gh:H-Joyy]
---

<!-- sinh bằng silk.mjs new (việc L2-TRA-DUYET); trạng thái để mức thấp nhất, nâng khi có bằng chứng -->

# Silk — Duyệt trả hàng quá hạn và nơi được nhận trả

## Ý định

Hàng trả trễ hạn hoặc mua ở cửa hàng khác vẫn nhận được khi có người thứ hai duyệt đúng món, đúng số; hàng lỗi không quay lại kệ bán; đơn đã lên hoá đơn công ty thì kế toán xử lý.

## Quy tắc hiện hành

| ID | Quy tắc | Nguồn |
|---|---|---|
| R01 | Trả quá hạn, hoặc trả ở chi nhánh không nhận đơn của cửa hàng khác, thì gửi yêu cầu; người khác có quyền duyệt mới quyết được, người gửi không tự duyệt hay từ chối; từ chối phải có lý do | `apps/api/src/tra-hang/yeu-cau.ts#decideRequest` · `apps/api/src/tra-hang/yeu-cau-actions.ts#returnRequestCreateAction` |
| R02 | Phiếu trả theo yêu cầu phải đúng đơn, đúng chi nhánh, đúng từng dòng, số lượng, tình trạng đã duyệt; mỗi yêu cầu dùng một lần, trong cùng giao dịch với phiếu trả | `apps/api/src/tra-hang/yeu-cau.ts#requestForReturn` · `apps/api/src/tra-hang/yeu-cau.ts#markUsed` · `packages/retail-kernel/src/return-gate.ts#sameReturnLines` |
| R03 | Một đơn ở một chi nhánh nhận trả chỉ có một yêu cầu còn mở; đơn còn hạn và chi nhánh nhận được thì không cho gửi | `apps/api/src/tra-hang/yeu-cau.ts#openRequest` |
| R04 | Trả đơn của cửa hàng khác chỉ khi hai chi nhánh cùng mã số thuế; thiếu mã một bên là không cùng, và không ai duyệt bỏ qua được | `packages/retail-kernel/src/return-gate.ts#otherShopBlock` · `packages/retail-kernel/src/return-gate.ts#sameTaxCode` |
| R05 | Hàng lỗi hoặc hết hạn về kho hàng trả lại của chi nhánh, không về kho đang bán; chi nhánh chưa khai kho đó thì không nhận hàng lỗi | `apps/api/src/tra-hang/luat.ts#badKhoOf` · `packages/retail-kernel/src/return-gate.ts#conditionsOf` |
| R06 | Đơn đã lên hoá đơn có mã số thuế người mua thì máy bán không trả, không đổi, không xin duyệt; người có quyền kế toán lập phiếu trả kèm hoá đơn điều chỉnh; hoá đơn chưa rõ đã phát hành hay chưa cũng coi như đã có | `apps/api/src/tra-hang/luat.ts#blocksOf` |
| R07 | Hạn trả theo chi nhánh nhận trả, 0 đến 60 ngày; chi nhánh không khai thì theo hạn chung của cửa hàng | `apps/api/src/tra-hang/luat.ts#ruleOf` |

## Ghi công

- gh:H-Joyy — làm ra luật trong hoanganh8389/open-ketoan@e387cf7f4e566a2bada0737756187175f1f35705

## Lịch sử

- 2026-12-28: hồi cứu (origin retrospective) từ hoanganh8389/open-ketoan@e387cf7f4e566a2bada0737756187175f1f35705; không tính là bằng chứng native (UIU-05b).

## Nguồn

- `apps/api/src/tra-hang/yeu-cau.ts`
- `apps/api/src/tra-hang/yeu-cau-actions.ts`
- `packages/retail-kernel/src/return-gate.ts`
- `apps/api/src/tra-hang/luat.ts`
