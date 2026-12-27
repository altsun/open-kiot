---
silk: bizcity_silk_thread@1
id: retail.book-close
title: Mốc khoá sổ của chi nhánh
intent: Số liệu đã chốt thì không đổi nữa: phiếu lập trước mốc không thu thêm, không sửa hình thức thanh toán và không gửi thuế.
keywords: [khoá sổ, chốt sổ, mốc khoá, phiếu đóng băng, book-close]
version: 0.1.0
language: vi
repo: hoanganh8389/open-kiot
commit: 45cb2dab4cb1040fc42368fb1924125961a0c56d
updated: 2026-12-27
origin: retrospective
spec: proposed
implementation: partial
verification: none
acceptance: not-recorded
sharing: repo
related: [retail.e-invoice, retail.sell-on-credit, retail.sale-window]
contributors: [gh:Thuy2k]
---

<!-- sinh bằng silk.mjs new (việc P5-KSO); trạng thái để mức thấp nhất, nâng khi có bằng chứng -->

# Silk — Mốc khoá sổ của chi nhánh

## Ý định

Số liệu đã chốt thì không đổi nữa: phiếu lập trước mốc không thu thêm, không sửa hình thức thanh toán và không gửi thuế.

## Quy tắc hiện hành

| ID | Quy tắc | Nguồn |
|---|---|---|
| R01 | Phiếu lập trước hoặc đúng giây của mốc thì khoá, lập sau thì mở; chưa đặt mốc thì không khoá gì | `apps/api/src/khoa-so/chan.ts#bookClosed` |
| R02 | Mỗi chi nhánh một mốc, tính theo giờ Việt Nam; đặt và bỏ cần quyền sửa cấu hình và lý do; không nhận mốc tương lai hay ngày không có thật | `apps/api/src/khoa-so/actions.ts#bookCloseSetAction` |
| R03 | Đơn đã khoá không thu nợ thêm, kể cả khi thu không chỉ đơn mà tiền rơi vào đơn đó; dừng cả phiếu, không ghi phần nào | `apps/api/src/khoa-so/chan.ts#assertBookOpen` · `apps/api/src/actions/thu-no.ts` |
| R04 | Đơn đã khoá không sửa hình thức thanh toán, kể cả khoản thu nợ của đơn đó thu sau mốc | `apps/api/src/khoa-so/chan.ts#assertBookOpen` · `apps/api/src/actions/sua-hinh-thuc.ts` |
| R05 | Đơn đã khoá không gửi, gửi lại, tra, gắn hay sửa số hoá đơn; phiếu trả xét theo giờ của chính phiếu trả | `apps/api/src/hoa-don/actions.ts` · `apps/api/src/hoa-don/sua-so.ts` · `apps/api/src/hoa-don/dieu-chinh.ts` |
| R06 | Hoá đơn đã vào hàng chờ trước khi khoá thì không gửi nữa; lần gửi chưa rõ kết quả vẫn được tra để giữ số đã phát hành, nhưng không gửi cơ quan thuế | `apps/api/src/hoa-don/gui.ts` |
| R07 | Gửi lại cùng khoá chống trùng sau khi khoá sổ thì trả kết quả cũ; đặt mốc phải chờ việc đang ghi xong nên không việc nào lọt qua mốc | `apps/api/src/khoa-so/chan.ts#assertBookOpen` · `apps/api/src/khoa-so/chan.ts#lockForSetting` |

## Ghi công

- gh:Thuy2k — làm ra luật trong hoanganh8389/open-pos-backend@b607b66a39c00f82426a50d6bd43586863ef7694

## Lịch sử

- 2026-12-27: hồi cứu (origin retrospective) từ hoanganh8389/open-pos-backend@b607b66a39c00f82426a50d6bd43586863ef7694; không tính là bằng chứng native (UIU-05b).

## Nguồn

- `apps/api/src/khoa-so/chan.ts`
- `apps/api/src/khoa-so/actions.ts`
- `apps/api/src/actions/thu-no.ts`
- `apps/api/src/actions/sua-hinh-thuc.ts`
- `apps/api/src/hoa-don/actions.ts`
- `apps/api/src/hoa-don/sua-so.ts`
- `apps/api/src/hoa-don/dieu-chinh.ts`
- `apps/api/src/hoa-don/gui.ts`
