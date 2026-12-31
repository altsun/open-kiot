# Chuẩn bị liên thông Open-Kiot với CRM

<!-- [2026-12-31 11:32 PM Johnny Chu - Chu Hoàng Anh] README-OWNER-FIRST — CRM chưa có kết nối; hướng dẫn chuẩn bị dữ liệu và tiêu chí nghiệm thu -->

**Trạng thái (31/12/2026): chưa có kết nối.** Không có nút "kết nối CRM" trong Kiot. Lộ trình P6 (đơn từ Open Cake) chưa bắt đầu vì luồng đơn (ORDER-FLOW) còn nháp ([ROADMAP](../phases/ROADMAP.md)).

Hai CRM khác nhau, đừng lẫn:

- [Open Cake](https://github.com/hoanganh8389/open-cake): CRM web (TypeScript). Đây là đường P6 nhắm tới.
- [Open CRM](https://github.com/hoanganh8389/open-crm): plugin WordPress. Chưa có thiết kế nối với Kiot; đọc giấy phép của repo đó trước khi dùng.

Kiot có **cổng đơn online cho bot** (`/api/v1/kiot/don-online/bot`), mới chạy với bot giả lập. Đó không phải kết nối Open Cake hay Open CRM.

## Làm được ngay

1. Quản lý khách ở Kiot (màn **Khách hàng**).
2. Giữ một mã khách ổn định cho mỗi người. Không ghép khách giữa hai hệ theo tên hay số điện thoại.
3. Không để phần mềm nào đọc hoặc ghi thẳng CSDL của phần mềm kia.
4. Ghi lại nhu cầu của bạn ở [Issues](https://github.com/hoanganh8389/open-kiot/issues): CRM nào, đơn đi chiều nào, ai sở hữu hồ sơ khách.

## Kết nối phải đạt gì (chưa chạy, chờ có mã)

| Bước | Đạt khi |
|---|---|
| CRM tạo yêu cầu đơn | Kiot nhận đúng một đơn |
| Gửi lặp cùng sự kiện | Không sinh đơn mới |
| Kiot ghi bán | CRM nhận trạng thái theo hợp đồng, khách khớp bằng `contact_id` |
| CRM không chạy | Quầy vẫn bán |

Nguồn: `open-kiot@850c1bd1` `docs/phases/ROADMAP.md`, `apps/api/src/don-online/actions-bot.ts`.
