---
silk: bizcity_silk_thread@1
id: retail.stock-max
title: Định mức tồn của chi nhánh: đăng ký, duyệt, số cần nhập
intent: Định mức tồn của mỗi kho bán chỉ đổi qua phiếu đăng ký đã được công ty duyệt; chi nhánh đề nghị dựa trên tốc độ bán thật và thấy ngay còn thiếu bao nhiêu.
keywords: [dinh-muc-ton, ton-max, dang-ky-max, toc-do-ban, can-nhap, goi-y-nhap, stock-max]
version: 0.1.0
language: vi
repo: hoanganh8389/open-kiot
commit: 181e7ea56a5624585bf8802ef9c1d72bc5c78db2
updated: 2026-12-27
origin: retrospective
spec: proposed
implementation: partial
verification: none
acceptance: not-recorded
sharing: repo
related: [retail.stock-report, retail.counter-scope]
contributors: [gh:Thuy2k, gh:H-Joyy]
---

<!-- sinh bằng silk.mjs new (việc L4-DINH-MUC); trạng thái để mức thấp nhất, nâng khi có bằng chứng -->

# Silk — Định mức tồn của chi nhánh: đăng ký, duyệt, số cần nhập

## Ý định

Định mức tồn của mỗi kho bán chỉ đổi qua phiếu đăng ký đã được công ty duyệt; chi nhánh đề nghị dựa trên tốc độ bán thật và thấy ngay còn thiếu bao nhiêu.

## Quy tắc hiện hành

| ID | Quy tắc | Nguồn |
|---|---|---|
| R01 | Định mức chỉ đổi khi phiếu được duyệt; duyệt ghi số người duyệt chốt, không chốt thì theo số đề nghị; mỗi ô ghi đúng một lần, hai người duyệt cùng lúc chỉ một được | `apps/api/src/dinh-muc/ghi.ts#apDung` · `db/migrations/0254_kiot_dinh_muc_ton.sql` |
| R02 | Chi nhánh đăng ký, công ty duyệt: người bị giới hạn chi nhánh không duyệt được dù có quyền, và không ghi số cho chi nhánh khác | `apps/api/src/dinh-muc/actions.ts#dinhMucDuyetAction` · `apps/api/src/dinh-muc/actions.ts` |
| R03 | Sửa khi chưa duyệt; phiếu nháp chi nhánh tự huỷ, phiếu đã gửi chỉ công ty huỷ; đã duyệt thì lập phiếu mới để đổi; người sửa và người duyệt phải đang xem bản mới nhất | `packages/retail-kernel/src/dinh-muc-ton.ts#maxStepBlocked` · `apps/api/src/dinh-muc/actions.ts` |
| R04 | Bán mỗi ngày là tổng bán chia đủ số ngày đo gồm hôm nay theo giờ Việt Nam, bỏ đơn huỷ, không trừ hàng trả; ngày không bán tính là 0 | `apps/api/src/dinh-muc/nap.ts#goiY` · `packages/retail-kernel/src/dinh-muc-ton.ts#avgPerDay` |
| R05 | Số gợi ý là bán mỗi ngày nhân số ngày cần đủ hàng, làm tròn lên, có bán thì ít nhất 1, không bán thì 0; tính từ tổng bán, không từ số trung bình đã làm tròn | `packages/retail-kernel/src/dinh-muc-ton.ts#suggestMax` |
| R06 | Hàng có sẵn: dòng giữ nguyên định mức bị bỏ qua, phiếu không còn dòng nào thì không lập; dòng sai chặn cả phiếu | `apps/api/src/dinh-muc/actions.ts` |
| R07 | Hàng mới chưa có mã vẫn đăng ký và duyệt được; dòng đó chỉ thành định mức sau khi gắn mã, không gắn mã đã có ở dòng khác | `apps/api/src/dinh-muc/actions.ts#dinhMucGanMaAction` |
| R08 | Cần nhập là định mức trừ tồn, thừa thì âm, chưa có định mức thì để trống; hết hàng mà có định mức vẫn hiện trên báo cáo tồn | `packages/retail-kernel/src/dinh-muc-ton.ts#needQty` · `apps/api/src/ton-kho/nap.ts#tonHienTai` |

## Ghi công

- gh:Thuy2k, gh:H-Joyy — làm ra luật trong hoanganh8389/open-pos@104b3075, hoanganh8389/open-ketoan@e387cf7f4

## Lịch sử

- 2026-12-27: hồi cứu (origin retrospective) từ hoanganh8389/open-pos@104b3075, hoanganh8389/open-ketoan@e387cf7f4; không tính là bằng chứng native (UIU-05b).

## Nguồn

- `apps/api/src/dinh-muc/ghi.ts`
- `db/migrations/0254_kiot_dinh_muc_ton.sql`
- `apps/api/src/dinh-muc/actions.ts`
- `packages/retail-kernel/src/dinh-muc-ton.ts`
- `apps/api/src/dinh-muc/nap.ts`
- `apps/api/src/ton-kho/nap.ts`
