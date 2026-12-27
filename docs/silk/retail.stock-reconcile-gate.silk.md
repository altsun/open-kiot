---
silk: bizcity_silk_thread@1
id: retail.stock-reconcile-gate
title: Chặn bán khi lệch tồn chưa giải trình
intent: Kho lệch với bản đối chiếu thì cửa hàng phải nhìn nhận và giải trình rồi mới bán tiếp, để số lệch không bị trôi đi.
keywords: [lech-ton, doi-chieu-ton, giai-trinh, can-hang, chan-ban, stock-reconcile]
version: 0.1.0
language: vi
repo: hoanganh8389/open-kiot
commit: 09d6a56bfde48c990202cf67e4e5792f3d751da6
updated: 2026-12-28
origin: native
spec: proposed
implementation: partial
verification: none
acceptance: not-recorded
sharing: repo
related: [retail.stock-issue, retail.stock-report]
contributors: [gh:Thuy2k]
---

<!-- sinh bằng silk.mjs new (việc L4-LECH-TON); trạng thái để mức thấp nhất, nâng khi có bằng chứng -->

# Silk — Chặn bán khi lệch tồn chưa giải trình

## Ý định

Kho lệch với bản đối chiếu thì cửa hàng phải nhìn nhận và giải trình rồi mới bán tiếp, để số lệch không bị trôi đi.

## Quy tắc hiện hành

| ID | Quy tắc | Nguồn |
|---|---|---|
| R01 | Công tắc mặc định tắt. Bật rồi thì áp cho mọi chi nhánh trừ các chi nhánh nêu tên, hoặc chỉ các chi nhánh nêu tên; chỉ người có quyền sửa cấu hình và không bị giới hạn chi nhánh đổi được | `apps/api/src/doi-chieu-ton/luat.ts#apDung` · `apps/api/src/doi-chieu-ton/actions.ts#stockDiffRuleSetAction` · `db/migrations/0269_kiot_doi_chieu_ton.sql` |
| R02 | Kho của quầy còn mặt hàng lệch từ 0,01 trở lên với bản đối chiếu mới nhất mà chưa giải trình thì không ra đơn, trong khung 06:30 đến trước 20:00 giờ Việt Nam hoặc cả ngày nếu chọn | `apps/api/src/doi-chieu-ton/luat.ts#chanLechTon` · `apps/api/src/ban-hang/lap-don.ts` |
| R03 | Tắt công tắc, chưa có bản đối chiếu, kho không có trong bản, ngoài khung giờ thì vẫn bán: chặn nhầm hại hơn bỏ sót | `apps/api/src/doi-chieu-ton/luat.ts#danhGia` |
| R04 | Chênh lệch tính lại theo tồn hiện tại mỗi lần hỏi, không chốt theo lúc nạp | `apps/api/src/doi-chieu-ton/luat.ts#danhGia` |
| R05 | Lời giải trình từng mặt hàng và giải trình chung lưu theo bản đối chiếu và kho, được để trống; bản đối chiếu đã cũ thì không ghi | `apps/api/src/doi-chieu-ton/actions.ts#stockDiffNoteAction` |
| R06 | Cân hàng đưa tồn mọi dòng lệch về số đối chiếu bằng một phiếu kiểm kê, giữ lại bảng lệch và lời giải trình rồi mở bán; mỗi kho một lần cho mỗi bản đối chiếu, tồn còn do Open POS ghi thì không cân được | `apps/api/src/doi-chieu-ton/actions.ts#stockDiffSettleAction` |
| R07 | Kho vốn đã khớp thì đơn đầu tiên ghi dấu và bán luôn; đã giải trình rồi thì bán làm tồn đổi cũng không hỏi lại cho tới bản đối chiếu sau | `apps/api/src/doi-chieu-ton/luat.ts#ghiXong` |
| R08 | Nạp bản đối chiếu: kho, mã hàng, số lượng theo đơn vị nhỏ nhất; mã trùng trong một kho thì từ chối, mã không có ở Kiot thì bỏ qua và báo lại | `apps/api/src/doi-chieu-ton/actions.ts#stockDiffUploadAction` · `apps/web/src/model/settings/stock-diff.ts#readRef` |

## Ghi công

- gh:Thuy2k — làm ra luật trong hoanganh8389/open-pos@104b3075

## Nguồn

- `apps/api/src/doi-chieu-ton/luat.ts`
- `apps/api/src/doi-chieu-ton/actions.ts`
- `db/migrations/0269_kiot_doi_chieu_ton.sql`
- `apps/api/src/ban-hang/lap-don.ts`
- `apps/web/src/model/settings/stock-diff.ts`
