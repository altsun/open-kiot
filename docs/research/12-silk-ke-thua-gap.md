# 12 — Silk và kế thừa: khoảng trống khi port OpenPOS (27/12/2026)

<!-- [2026-12-27 11:34 AM Johnny Chu - Chu Hoàng Anh] BA-LANE — đo bằng công cụ sẵn có của bizcity-platform@a29963f trên open-kiot@7206930 -->

Đo lại: `node <bizcity-platform>/tools/silk.mjs maturity --repo . --md`. Bảng dưới là ảnh chụp tại mốc trên, không cập nhật tay.

| Chỉ số | Giá trị |
|---|---|
| Business Silk / Trust Silk | 6 / 0 |
| Đạt M1 trở lên | 0 / 6 |
| Quy tắc có test được gắn | 0 / 31 |
| Quy tắc có phép kiểm thực tế | 0 / 31 |
| Dùng lại đã chứng minh, xuyên repo | 0 |
| Vòng học đã khép | 0 / 8 |

## Khoảng trống

| Mức | Khoảng trống | Bằng chứng | Xử lý | Ai |
|---|---|---|---|---|
| P0 | Tra cả việc trong một câu nên khớp nhầm và bỏ sót | `docs/silk/intake/L2-DOC.json` (#71): khớp `retail.store-cutover`, thư viện NOT_FOUND; trong khi `open-ketoan@e387cf7f4:docs/silk/cash.one-collection-one-entry.silk.md` nói đúng về `collectionId` | Mỗi quy tắc một câu hẹp; NOT_FOUND thì đọc thẳng repo nguồn | cả bốn lane |
| P0 | Thư viện đã ký cũ hơn nguồn, thiếu sợi `sharing: repo` | `accounting.posting-traceability` 0.1.1 ở thư viện, 0.3.2 ở nguồn; `cash.one-collection-one-entry`, `sales.pos-store-day-realtime` không có | Ghim version thư viện; sợi ngoài thư viện chỉ khai "declared". Công bố sợi là việc của open-ketoan, cần chủ đồng ý | Lane 3 · chủ |
| P0 | Chưa có ca reuse xuyên repo được chứng minh | `proven_cross_repo` = 0 | #72 (P4-1) REUSE `accounting.posting-traceability@0.1.1 R02`, intake trước mã; chờ lượt test PASS và báo cáo intake | Lane 3 |
| P1 | Quy tắc chưa gắn test | CASE_NOT_BOUND, NEGATIVE_NOT_BOUND ở mọi quy tắc | `silk.mjs bind` ngay trong PR chạm quy tắc đó | lane sở hữu |
| P1 | Trùng tri thức hoàn tiền | `retail.sale-return` R01, R02 · `retail.line-money` R03 · `sales.pos-line-money` R03, R04 | Giữ một chỗ, chỗ kia trỏ sang | Lane 2 |
| P1 | `retail.line-money` M1 BLOCKED | Còn mục "Mâu thuẫn chưa giải" dù nội dung là "Không còn"; "Việc mở" đã làm ở `returns.ts` | EVOLVE | Lane 2 |
| P1 | Chưa có người rà phạm vi | SCOPE_NOT_REVIEWED cả 6 sợi | Người có thẩm quyền ghi `docs/silk/REVIEW.md`; máy không ghi thay | chủ dự án |
| P2 | Chưa có phép kiểm lúc chạy (M3) | CHECK_NOT_BOUND | Dùng SelfCheck / đối soát của Lane 3, Lane 4 | Lane 3, 4 |
| P2 | Vòng học chưa khép (M5) | LEARNING_LOOP_OPEN | Cần thời gian chạy lại theo chuẩn, không đẩy được bằng tài liệu | — |

## Bài học đã dùng lại từ sổ lỗi open-silk

| Bài học | Ở Kiot | Kết quả |
|---|---|---|
| L-85 (ORDER BY khớp tên đầu ra) | `kiot.sale.list` sót đơn khi id qua mốc thêm chữ số | sửa ở #73, test đỏ → xanh |
| L-189 (Node 24 trên Windows thoát 0xC0000409) | nửa bộ test API mất một tệp khi nhiều lane chạy cùng lúc | nhận ra bằng mã thoát; gốc vẫn UNKNOWN; chỉ chạy lại tệp bị mất |

L-85 đã có trong sổ mà lỗi vẫn vào `main`: bài học chưa được máy chặn ở app. Đề xuất cho open-silk: luật lint cảnh báo `SELECT x::text … ORDER BY x`.
