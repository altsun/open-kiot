# ADR-0007 — Phạm vi ngoại tuyến

<!-- [2026-12-01 09:22 PM Johnny Chu - Chu Hoàng Anh] P0 A07 — đề xuất. -->

| | |
|---|---|
| Trạng thái | **Chấp nhận** — 2026-12-01 (chủ dự án chốt theo [CAU-HOI-P0](../phases/CAU-HOI-P0.md)); bổ sung 2026-12-28 thay mục 2 và 3 |
| Brief | A07, §7 "Điều cần phân biệt", G26 |

## Bối cảnh

- Dự phòng của React POS chỉ chạy trong tab đã mở. Không có service worker phục vụ vỏ React, nên không khởi động được khi mất mạng. Dự phòng ghi sổ từ tiền tính ở máy khách (B §5, S1, S9).

## Quyết định

1. **MVP bắt buộc:** Kế toán tắt / chậm / lỗi thì máy chủ Open-Kiot vẫn bán (ADR-0001).
2. **MVP không hỗ trợ:** trình duyệt mất kết nối hoàn toàn tới máy chủ Open-Kiot. Màn bán báo rõ "mất kết nối máy chủ — chưa bán được", giữ giỏ trong IndexedDB. Khi có lại kết nối, bấm trả lại **cùng khoá**.
3. Ngoại tuyến cho máy bán (hàng đợi bền IndexedDB, phát lại có thứ tự, số phiếu tạm, chống trùng bằng khoá ý định) là phase riêng **P-OFF**, mở khi có số đo nhu cầu thật và test riêng. Không bao giờ ghi sổ từ tiền tính ở máy khách.

## Kiểm

- G26: test xác nhận màn bán báo đúng và không mất giỏ; gửi lại cùng khoá ra một đơn.

## Bổ sung 28/12/2026 — bán khi mất mạng (P-OFF)

<!-- [2026-12-28 10:16 PM Johnny Chu - Chu Hoàng Anh] P-OFF — chủ dự án đồng ý 28/12/2026 -->

Chủ dự án mở phase P-OFF. Phần này thay mục 2 và 3 ở trên cho **bán hàng**; giữ nguyên nguyên tắc: không ghi sổ từ tiền tính ở máy khách.

1. **Lưu trên máy bán:** danh mục, giá, thuế, chương trình khuyến mại, thông tin ca và một dải số phiếu giữ sẵn. Mỗi bản lưu có phiên bản và giờ đồng bộ, màn bán phải hiện giờ đó.
2. **Đơn lúc mất mạng** nằm trong hàng đợi bền trên máy (IndexedDB), mỗi đơn một khoá ý định. Có mạng thì gửi theo thứ tự lập; gửi lại cùng khoá không tạo đơn thứ hai.
3. **Máy chủ tính lại** giá, thuế, khuyến mại theo giờ lập đơn. Số của máy bán chỉ để so:
   - Khớp: ghi như đơn thường.
   - Lệch: ghi đơn và **đúng số tiền đã thu**, đánh dấu chờ duyệt. Quản lý duyệt xong mới gửi sang Kế toán. Không tự sửa số tiền đã thu, không bỏ đơn.
4. **Chỉ nhận tiền trả ngay**, như tiền mặt. Không trả hàng, đổi hàng, QR, ghi nợ, voucher, đổi điểm, thu hộ ship.
5. **Tồn kho:** hàng đã giao khách nên thiếu tồn không làm mất đơn; đơn vào diện chờ duyệt kèm lý do.
6. **Số phiếu:** máy giữ sẵn một dải số thật. Dải dùng không hết hoặc hết hạn thì bỏ, nên số phiếu có thể nhảy cách. Hết dải thì in mã tạm, máy chủ cấp số khi gửi bù.
7. **Chốt ca:** còn đơn chưa gửi thì phải gửi bù, hoặc ghi lý do kèm số đơn và tổng tiền.
8. **Người dùng:** đơn mang người lập và ca lúc bán. Hết phiên khi gửi bù thì dừng, đăng nhập lại rồi gửi tiếp; không xoá hàng đợi. Máy chủ kiểm lại quyền đứng quầy, không tin dữ liệu từ máy.
9. **Công tắc theo cửa hàng, mặc định tắt.**

**Đánh đổi chủ dự án đã biết:** số phiếu có thể nhảy cách; đơn sai giá có thể về sau mới biết.

### Kiểm thêm

- Gửi lại nhiều lần, hai tab cùng gửi, máy chủ ghi xong mà mất trả lời: vẫn một đơn.
- Giá đổi trong lúc mất mạng: ghi đúng số đã thu, chờ duyệt, chưa có chứng từ nào sang Kế toán trước khi duyệt.
- Tải lại trang, đóng mở trình duyệt khi mất mạng: hàng đợi còn nguyên.
