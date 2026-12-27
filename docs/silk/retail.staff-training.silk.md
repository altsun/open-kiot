---
silk: bizcity_silk_thread@1
id: retail.staff-training
title: Bài đào tạo nhân viên tại quầy
intent: Nhân viên mở ngay trên máy bán bài học cửa hàng giao, xem video, câu hỏi thường gặp và tài liệu, không cần quyền quản trị.
keywords: [dao-tao, video, faq, tai-lieu, staff-training]
version: 0.1.0
language: vi
repo: hoanganh8389/open-kiot
commit: f24c13177eea2b60cc62158ee98638ee2ab6e9f1
updated: 2026-12-27
origin: retrospective
spec: proposed
implementation: partial
verification: none
acceptance: not-recorded
sharing: repo
related: [retail.counter-scope]
contributors: [gh:Thuy2k]
---

<!-- sinh bằng silk.mjs new (việc L4-DAO-TAO); trạng thái để mức thấp nhất, nâng khi có bằng chứng -->

# Silk — Bài đào tạo nhân viên tại quầy

## Ý định

Nhân viên mở ngay trên máy bán bài học cửa hàng giao, xem video, câu hỏi thường gặp và tài liệu, không cần quyền quản trị.

## Quy tắc hiện hành

| ID | Quy tắc | Nguồn |
|---|---|---|
| R01 | Máy bán chỉ thấy bài đang bật của cửa hàng mình, xếp theo số thứ tự rồi mã; chưa có bài thì nhắc liên hệ quản lý | `apps/api/src/dao-tao/actions.ts#daoTaoListAction` · `db/migrations/0263_kiot_dao_tao.sql` |
| R02 | Video nhận từ liên kết YouTube dạng ?v= hoặc youtu.be, chỉ trả mã video hợp lệ; bài học không có video vẫn hiện mô tả, câu hỏi và tài liệu | `apps/api/src/dao-tao/actions.ts#youtubeId` |
| R03 | Tài liệu chỉ nhận liên kết http hoặc https; ghi bài cần quyền sửa cấu hình, bài sai khuôn bị từ chối trọn và bài cũ giữ nguyên | `apps/api/src/dao-tao/actions.ts#daoTaoSaveAction` |

## Ghi công

- gh:Thuy2k — làm ra luật trong hoanganh8389/open-pos@104b3075

## Lịch sử

- 2026-12-27: hồi cứu (origin retrospective) từ hoanganh8389/open-pos@104b3075; không tính là bằng chứng native (UIU-05b).

## Nguồn

- `apps/api/src/dao-tao/actions.ts`
- `db/migrations/0263_kiot_dao_tao.sql`
