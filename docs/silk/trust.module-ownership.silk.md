---
silk: bizcity_silk_thread@1
id: trust.module-ownership
title: Mỗi bảng, mỗi thao tác có một khoang làm chủ; nợ phụ thuộc chỉ giảm
intent: Người sửa Kiot biết ngay khi mã mới ghi bảng của khoang khác, gọi ngược lớp, tạo vòng hay thêm thứ không ai làm chủ, để còn tách được module về sau.
keywords: [RL-03, chủ bảng, chủ thao tác, khoang, module, phụ thuộc vòng, gọi ngược lớp, ghi chéo, mốc nợ, data ownership, single writer, dependency cycle, ratchet]
version: 0.1.0
language: vi
repo: hoanganh8389/open-kiot
commit: a35309cf164ebe755360323a5e337172952b1e7d
updated: 2027-01-01
origin: retrospective
spec: proposed
implementation: partial
verification: none
acceptance: not-recorded
sharing: repo
contributors: [gh:hoanganh8389]
---

<!-- sinh bằng silk.mjs new (việc P9-DO); trạng thái để mức thấp nhất, nâng khi có bằng chứng -->

# Silk — Mỗi bảng, mỗi thao tác có một khoang làm chủ; nợ phụ thuộc chỉ giảm

## Ý định

Người sửa Kiot biết ngay khi mã mới ghi bảng của khoang khác, gọi ngược lớp, tạo vòng hay thêm thứ không ai làm chủ, để còn tách được module về sau.

## Quy tắc hiện hành

| ID | Quy tắc | Nguồn |
|---|---|---|
| R01 | Mỗi bảng, mỗi thao tác, mỗi tệp mã máy chủ có đúng một khoang làm chủ; thiếu chủ hoặc khai thừa thì bộ kiểm đỏ | `tests/conformance/phu-thuoc/chu-so-huu.json` · `tests/conformance/phu-thuoc/do.mjs#ownerErrors` · `docs/phases/P9-QUAN-TRI-CUA-HANG/51-CHIA-MODULE-THEO-NGHIEP-VU.md` |
| R02 | Chỉ khoang làm chủ được ghi bảng của nó; khoang khác muốn ghi thì gọi hàm của chủ trong cùng giao dịch | `tests/conformance/phu-thuoc/do.mjs#measure` · `docs/phases/P9-QUAN-TRI-CUA-HANG/51-CHIA-MODULE-THEO-NGHIEP-VU.md` |
| R03 | Khoang lớp dưới không gọi khoang lớp trên và không có vòng phụ thuộc mới, kể cả giữa hai thư mục cùng khoang | `tests/conformance/phu-thuoc/do.mjs#measure` · `docs/phases/P9-QUAN-TRI-CUA-HANG/51-CHIA-MODULE-THEO-NGHIEP-VU.md` |
| R04 | Nợ đang có được khoá theo từng chỗ, chỉ được giảm: chỗ mới là đỏ dù tổng không tăng; nợ giảm thì nhắc hạ mốc, bộ kiểm không tự đổi mốc và từ chối hạ khi còn nợ mới | `tests/conformance/phu-thuoc/so-moc.mjs#compare` · `tests/conformance/phu-thuoc.mjs#lowerBaseline` |
| R05 | Khoá của nợ là tệp và bảng, không có số dòng: thêm một dòng phía trên không biến nợ cũ thành nợ mới | `tests/conformance/phu-thuoc/so-moc.mjs#toBaseline` |
| R06 | Chỗ phép đo không biết được tên bảng thì đếm và khoá riêng, không coi là sạch | `tests/conformance/phu-thuoc/doc-ma.mjs#scanSql` · `tests/conformance/phu-thuoc/doc-ma.mjs#scanCall` |

## Ghi công

- gh:hoanganh8389 — làm ra luật trong hoanganh8389/open-kiot#336@06ff370c

## Lịch sử

- 2027-01-01: hồi cứu (origin retrospective) từ hoanganh8389/open-kiot#336@06ff370c; không tính là bằng chứng native (UIU-05b).

## Nguồn

- `tests/conformance/phu-thuoc/chu-so-huu.json`
- `tests/conformance/phu-thuoc/do.mjs`
- `docs/phases/P9-QUAN-TRI-CUA-HANG/51-CHIA-MODULE-THEO-NGHIEP-VU.md`
- `tests/conformance/phu-thuoc/so-moc.mjs`
- `tests/conformance/phu-thuoc.mjs`
- `tests/conformance/phu-thuoc/doc-ma.mjs`
