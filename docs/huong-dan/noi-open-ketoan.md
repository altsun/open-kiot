# Nối Open-Kiot với Open Kế toán

<!-- [2026-12-31 11:32 PM Johnny Chu - Chu Hoàng Anh] README-OWNER-FIRST — hướng dẫn chuẩn bị và nối; ghi rõ phần chưa nghiệm thu -->

**Trạng thái (31/12/2026): chưa nghiệm thu, đừng dùng cho sổ thật.**

| Việc | Hiện trạng |
|---|---|
| Mã nối, hàng đợi gửi, gửi lại, đối soát ngày, tự kiểm | Có |
| Test tự động | Với Kế toán **giả lập** (`apps/api/test/gia-lap`) |
| Thử với Open Kế toán thật | Một phần: chạy tay trên bản dựng riêng ở máy dev ngày 27/12/2026, không có `run_id` (`docs/phases/BACKLOG.md` P4-2, P4-4). Lần viết hướng dẫn này **không chạy lại** |
| Store Day (đối chiếu cuối ngày rồi mới ghi sổ) | Chưa nghiệm thu |

## 1. Luật cần biết trước khi nối

- Đơn bán lưu ở Kiot trước; chứng từ gửi sau. Kế toán tắt thì quầy vẫn bán.
- Chỉ Open Kế toán ghi sổ. "Đã nhận" hay "chờ duyệt" (`pending`) **chưa** phải "đã ghi sổ" (`posted`).
- **Đơn bán trước khi nối không tự gửi bù** (`apps/api/src/ke-toan/su-kien.ts`: chưa nối thì đơn giữ nguyên). Chọn một mốc bắt đầu và xử lý số liệu trước mốc ở Kế toán.
- Cửa hàng đang chạy Open POS: khai trạng thái chuyển (`/api/v1/kiot/cai-dat/cat-chuyen`) để không có hai phần mềm cùng ghi sổ. Cửa hàng mới giữ mặc định `native`: Kiot bán và gửi sổ.
- Đã gửi chứng từ sang một đơn vị thì không đổi sang đơn vị khác được.

## 2. Chuẩn bị

1. Sao lưu cả hai bên ([cách sao lưu Kiot](dung-doc-lap.md#4-dữ-liệu-ở-đâu-sao-lưu-khôi-phục)).
2. Ở Open Kế toán: tạo khoá ở màn **Khoá API** (HT02), chọn quyền **Gửi chứng từ**. Khoá chỉ hiện đầy đủ một lần. Ghi lại **mã đơn vị**.
3. Ở Kiot: đặt `BIZCITY_SECRETS_KEY` (tạo bằng `openssl rand -hex 32`) trong `.env` rồi khởi động lại API; mất khoá này phải nhập lại khoá API. Không đưa khoá vào git.
4. Mỗi quầy phải khai **Chi nhánh** đúng mã chi nhánh ở Kế toán. Danh mục gửi sang khớp theo mã, không theo tên; tự kiểm ở mục 3 báo chỗ còn thiếu.
5. Địa chỉ ngoài mạng nội bộ phải là `https`.

## 3. Nối và kiểm

1. Kiot: **Quản trị › Kết nối Kế toán** → nhập địa chỉ, mã đơn vị, khoá API → lưu. Khoá thuộc đơn vị khác thì bị từ chối.
2. Chạy tự kiểm (trên màn đó hoặc `pnpm kiot:selfcheck`). Mọi dòng `fail` phải sửa trước.
3. Bán một đơn mẫu, xem **Quản trị › Gửi Kế toán**: `queued` → `sending` → `pending` hoặc `posted`. `rejected_blocked` cần người xử lý; `rejected_retryable`, `unknown_timeout` được gửi lại cùng khoá chứng từ.
4. Đối soát ngày: so đơn ở Kiot với chứng từ `sourceSystem=kiot` ở Kế toán.

Khi đăng nhập bằng khoá thử, màn **Kết nối Kế toán** đang báo lỗi (`/api/v1/auth/me` trả 500). Trên máy thử có thể gọi API `PUT /api/v1/kiot/ke-toan/ket-noi`.

## 4. Kịch bản nghiệm thu (chưa chạy)

Trên dữ liệu mẫu: (1) tắt Kế toán, bán một đơn; (2) bật lại, chờ gửi; (3) gửi lại nhiều lần, ở Kế toán chỉ có một chứng từ; (4) đối chiếu `docKey@version`, tiền, thuế, hình thức thu; (5) kế toán duyệt, trạng thái chuyển `posted`. Ghi kết quả bằng Evidence Ledger.

## 5. Người dùng và vai dùng chung (tuỳ chọn)

Mặc định Kiot tự quản. Có thể giao từng trục `users`, `roles` cho Open Kế toán (`/api/v1/kiot/lien-thong`). Nối gửi chứng từ **không** tự bật việc này, và Silk tương ứng còn ở mức hiện thực một phần ([Silk](../silk/identity.erp-authority-axis.silk.md)).

Ngừng gửi: **Tạm dừng** trên màn Kết nối; quầy vẫn bán, chứng từ chờ trong hàng đợi.

Nguồn: `open-kiot@850c1bd1`: `apps/api/src/actions/ke-toan.ts`, `apps/api/src/ke-toan/{ket-noi,trang-thai,tu-kiem,su-kien}.ts`, `apps/api/src/actions/cat-chuyen.ts`; quyền của khoá ở `open-ketoan` `packages/platform/src/core/auth.ts` (`documents:write` gồm quyền đọc chứng từ).
