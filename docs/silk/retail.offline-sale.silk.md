---
silk: bizcity_silk_thread@1
id: retail.offline-sale
title: Đơn bán lập lúc mất mạng
intent: Quầy vẫn bán được khi mất mạng; đơn gửi bù được tính lại theo giá, thuế, khuyến mại lúc lập đơn chứ không theo lúc máy chủ nhận.
keywords: []
version: 0.1.0
language: vi
repo: hoanganh8389/open-kiot
commit: 3365dfa56803f394ea04ebd7abc9bd398f6a715d
updated: 2026-12-28
origin: native
spec: proposed
implementation: partial
verification: none
acceptance: not-recorded
sharing: repo
---

<!-- sinh bằng silk.mjs new (việc P-OFF-MAY-CHU); trạng thái để mức thấp nhất, nâng khi có bằng chứng -->

# Silk — Đơn bán lập lúc mất mạng

## Ý định

Quầy vẫn bán được khi mất mạng; đơn gửi bù được tính lại theo giá, thuế, khuyến mại lúc lập đơn chứ không theo lúc máy chủ nhận.

## Quy tắc hiện hành

| ID | Quy tắc | Nguồn |
|---|---|---|
| R01 | Giá và thuế của đơn gửi bù lấy theo giá trị có hiệu lực lúc lập đơn; đổi hoặc xoá về sau không ảnh hưởng | `apps/api/src/ban-mat-mang/lich-su.ts#pricesAt` |
| R02 | Chương trình khuyến mại tính theo đúng bản đang chạy lúc lập đơn, kể cả khi đã sửa hoặc lưu trữ | `apps/api/src/ban-mat-mang/lich-su.ts#programsAt` |
| R03 | Giờ lập đơn nằm trước mốc còn lưu của giá, thuế hoặc chương trình có sẵn thì báo là không biết chắc, không coi là khớp | `apps/api/src/ban-mat-mang/lich-su.ts#historyGaps` |
| R04 | Lịch sử giá, thuế, khuyến mại chỉ thêm, không sửa; mỗi lần đổi hoặc xoá đều có một dòng | `db/migrations/0286_kiot_lich_su_gia.sql` |

## Nguồn

- `apps/api/src/ban-mat-mang/lich-su.ts`
- `db/migrations/0286_kiot_lich_su_gia.sql`
