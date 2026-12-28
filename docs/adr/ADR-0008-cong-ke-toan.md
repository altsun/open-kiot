# ADR-0008 — Cổng kế toán: `AccountingPort` + `KetoanApiAdapter`

<!-- [2026-12-01 09:22 PM Johnny Chu - Chu Hoàng Anh] P0 A08 — đề xuất. -->

| | |
|---|---|
| Trạng thái | **Chấp nhận** — 2026-12-01 (chủ dự án chốt theo [CAU-HOI-P0](../phases/CAU-HOI-P0.md)) |
| Brief | A08, §6.1 |
| Bằng chứng | [sources/E §1](../research/sources/E-ketoan-platform-okt-cake.md), [sources/C §5](../research/sources/C-open-pos-backend-bridge.md) |
| Liên quan | CONFLICTS C-03, C-04, C-05 |

## Quyết định

1. **Port** `AccountingPort` (thuần, trong `packages/retail-kernel`): `preflight(doc)`, `submit(docs[])`, `status(docKeys[])`, `tenantInfo()`. Domain bán không biết HTTP.
2. **Adapter MVP** `KetoanApiAdapter` gọi API thật đang chạy:
   - `POST /api/v1/documents/batch` (≤ 200; lấy 100 như bridge), `POST /api/v1/intake/preflight {save:false}`, `GET /api/v1/documents?search=`, `GET /api/v1/tenant`.
   - Header `X-Api-Key: kt_…` (khoá tenant thường, lưu bằng `secrets`). **Không** dùng `okti_` + `X-OKT-Blog` (gắn blog WP). **Không** dùng khoá app cho tới khi C-04 được chốt.
3. **Khoá chứng từ:** `docKey = doc_ref` = `kiot.sale:<ULID>` / `kiot.sale_return:<ULID>` (< 160 ký tự). `version` tăng khi nội dung đổi **trước** khi ghi sổ; sau khi ghi sổ chỉ sửa bằng trả hàng / đảo. Băm nội dung trên JSON chuẩn tắc, sắp khoá.
4. **Tiền trên dây:** `payments[]` trong `sale` cho phần thu tại quầy (khớp `ban-hang.json`). Thu nợ sau đó dùng `customer_payment`. Một khoản tiền không bao giờ đi hai đường. Đổi hàng dùng `offsets[{docKey, amount}]` trên `sale` mới. `sale_return.payments` là tiền trả thật.
5. **Kiểm trước khi gửi** (vì Kế toán không kiểm hết): Σ dòng = tổng; trước thuế + thuế = tổng; Σ payments + Σ offsets = tổng cần thu (theo chính sách bán nợ); `qty` đổi sang number đúng vòng tròn.
6. **Máy trạng thái giao** (thuần, có vector test):
   `queued → sending → {pending | posted | unchanged→(giữ trạng thái đã biết) | accepted_error | rejected_retryable | rejected_blocked | unknown_timeout}`;
   `pending → posted | accepted_error | cancelled` (kéo trạng thái định kỳ);
   `unknown_timeout → sending` (gửi lại **cùng** docKey + version);
   cờ `paused` theo shop không đổi trạng thái chứng từ.
   Phân loại: HTTP 400 → `rejected_blocked` (cần sửa ánh xạ); 401 / 403 → tạm dừng shop + cảnh báo; 409 phiên bản thấp → `rejected_blocked` + điều tra; 5xx / mạng → `rejected_retryable` với lùi luỹ thừa có jitter + ngắt mạch theo shop (mẫu 2/4/8/15 phút của bridge).
7. **Selfcheck kết nối** theo tinh thần SC-0…12: cấu hình, `GET /tenant` khớp, quyền khoá, ánh xạ phương thức / thuế / chi nhánh / kho / lý do, preflight 5 đơn thật, tuổi hàng đợi, lệch giờ. Chạy theo cặp tenant, không theo blog.
8. Khi shared delivery của lõi (S002-4 / S002-7b) có test thật và hợp đồng Chấp nhận, thay transport **không đổi domain**.

## Hệ quả

- Chế độ ghi sổ mặc định của Ketoan là `approve`, nên UI Kiot coi `pending` là bình thường, chỉ cảnh báo khi > 24 giờ.
- G06, G12–G16 là test bắt buộc của P4.

## Bổ sung (P4-1, P4-2)

<!-- [2026-12-27 11:50 AM Johnny Chu - Chu Hoàng Anh] P4-2 — ghi chỗ mã khác bản chốt; phần "Quyết định" phía trên giữ nguyên để tra. Mục nào khác thì theo mục này. -->

- **§1 — chỗ đặt cổng:** `AccountingPort` nằm ở `apps/api/src/ke-toan/port.ts`, không ở `packages/retail-kernel`. Cổng nói bằng khuôn `IngestDocument` của `@bizcity/contracts`, còn retail-kernel là gói thuần không phụ thuộc lõi. Mã bán hàng vẫn không biết cổng này. `status` nhận `{docKey, version}`: bản cũ hơn ở Kế toán không phải câu trả lời cho bản đang hỏi.
- **§3 — khoá phiếu trả:** `kiot.return:<ULID>`, không phải `kiot.sale_return:`. Mã trả hàng đã phát hành khoá này; đổi là ghi trùng.
- **§6 — thêm vào máy trạng thái:**
  - `not_configured → queued` chỉ cho chứng từ phát sinh **sau** khi cửa hàng nối Kế toán. Đơn cũ không tự gửi bù.
  - 401 / 403 / 404 / 405 / 3xx khi gửi: chứng từ về `queued`, cửa hàng tạm dừng tới khi lưu lại kết nối hoặc có người mở.
  - `unchanged` khi chưa biết trạng thái ⇒ `unknown_timeout` và tra lại, không suy ra `posted`.
  - Xung đột phiên bản trong lô là HTTP 200 kèm `CONFLICT` của từng chứng từ, không phải 409 cho cả lô.
- **Cắt chuyển xét lúc gửi (ADR-0010):** trạng thái không cho ghi sổ ⇒ dòng thành `hold`, không gửi và không tự gửi bù khi đổi lại. Bản **đã từng gửi** thì chỉ còn được tra. Phiếu trả theo số phận đơn gốc.
- **Nội dung đã gửi thì đóng băng** (CSDL chặn đổi): lần gửi lại nào cũng đúng bản đó, dù danh mục đã đổi. Muốn đổi nội dung phải tăng phiên bản.
- **Không dùng kênh giao ra ngoài của lõi** (`registerOutboundChannel`, v0.9.15): ngắt mạch theo kênh chứ không theo cửa hàng, không hoãn được lúc chuẩn bị, không gửi theo lô, không kéo trạng thái. Hàng đợi vẫn đứng trên outbox và vòng nền của lõi. §8 giữ nguyên.
<!-- [2026-12-27 12:42 PM Johnny Chu - Chu Hoàng Anh] P4-2 — ghép với đơn chờ tiền (#84) -->
- **Đơn chờ tiền QR (0212), theo module `pos`** (open-ketoan@e387cf7f4): phiếu bán gửi ngay lúc bán, phần QR không ở `payments` nên 131 còn mở (`modules/pos/api/domain/qr-receipt.ts:3-5`). Nội dung này **không đổi khi tiền về**, nên không có phiên bản mới của phiếu bán. Tiền về là một `customer_payment` riêng, `docKey` = `kiot.qr_receipt:<ULID đơn>`, phiên bản 1, ngày chứng từ là ngày tiền về giờ VN, đối trừ đúng phiếu bán (`qr-receipt.ts:21-44`, `actions/order-qr-confirm.ts:47-55`).
- **Huỷ đơn chờ** (`actions/order-cancel.ts:41`, `ghi-so.ts:101-113`): chưa gửi thì dòng thành `cancelled` (`VOIDED_BEFORE_SEND`), không gọi mạng. Đã gửi thì thêm bước `cancel`: `POST /api/v1/documents/cancel`, gọi lại được. Kế toán tự động ghi sổ thì huỷ luôn; chờ duyệt thì `pending` + `CANCEL_PENDING` tới khi người ở Kế toán duyệt huỷ. Kế toán nói không có chứng từ ba lần liền thì coi là đã huỷ (`LEDGER_MISSING`). Kỳ đã khoá hoặc thiếu quyền huỷ thì `rejected_blocked` + `CANCEL_…`, chờ người.
- **Báo huỷ không xét trạng thái cắt chuyển:** nó chỉ rút chứng từ do chính Kiot gửi, không ghi thêm gì. Giữ lại thì sổ còn doanh thu của một đơn không có thật.
- **Khác module `pos`:** `pos` gửi phiếu thu trước rồi mới chuyển đơn sang hoàn tất, sổ hỏng thì quầy không xác nhận được. Kiot xác nhận xong mới xếp hàng, quầy không chờ Kế toán.

## Bổ sung (P4-3, P4-4)

<!-- [2026-12-27 01:43 PM Johnny Chu - Chu Hoàng Anh] P4-3, P4-4 — nối cửa hàng, hàng đợi, tự kiểm, đối soát ngày -->

- **Nối:** `PUT /api/v1/kiot/ke-toan/ket-noi` hỏi `/tenant` của Kế toán trước, đúng đơn vị mới lưu. Không action nào trả khoá API ra. Đổi địa chỉ thì phải nhập lại khoá (không gửi khoá cũ tới máy chủ khác). Đã gửi chứng từ thì không đổi sang đơn vị khác.
- **Gửi lại:** nội dung dựng lại giống bản đã gửi thì gửi đúng bản đó; khác thì thành **phiên bản mới**, bản cũ là `cancelled` + `SUPERSEDED`. Đơn đã huỷ thì chỉ báo huỷ lại hoặc tra lại, không bao giờ gửi đơn.
- **Màn:** "Gửi Kế toán" và "Kết nối Kế toán" vẽ từ khung nhìn chỉ đọc `kiot_accounting_queue`, `kiot_accounting_connection` (0232, RLS theo người gọi); đơn đã huỷ mà Kế toán chưa xác nhận hiện "Đang huỷ ở Kế toán", không hiện "Đã ghi sổ". Nối lần đầu làm qua API: form của lõi chưa có ô bí mật.
- **Tự kiểm** (`pnpm kiot:selfcheck [mã cửa hàng]`, hoặc `POST …/tu-kiem`): đơn vị, giờ hai máy, quyền đọc, chi nhánh của quầy, thử 5 đơn gần nhất, tuổi hàng đợi, sự kiện kẹt. Có mục hỏng thì lệnh thoát mã 1. `pnpm kiot:selfcheck --danh-sach` in mọi cửa hàng, đã nối hay chưa, không gọi Kế toán.
- **Đối soát ngày** (`GET …/doi-soat?date=`): so từng chứng từ theo `docKey`, tiền tính bằng số nguyên; phiếu thu QR đếm riêng, đơn huỷ không tính vào doanh số.

<!-- [2026-12-28 02:30 AM Johnny Chu - Chu Hoàng Anh] L3-SHIP-KT -->
- **Tiền ship thu hộ: hai điều kiện ở Kế toán** trước khi cửa hàng đang nối bật công tắc "Thu hộ tiền ship cùng đơn":
  1. Có lý do `POS-SHIP-THU-HO` loại phiếu kế toán, đủ hai tài khoản Nợ 1311 / Có 33888 (đơn vị không có 33888 thì 3388). Migration 0230 của Kế toán chỉ tự thêm cho đơn vị đã có lúc nâng cấp và đủ hai tài khoản; đơn vị khác phải khai tay. Tự kiểm báo dòng `SHIP_REASON`.
  2. Khoá API có quyền `ke-toan:journal-entry-create` và `ke-toan:journal-entry-cancel` (thêm `ke-toan:journal-entry-read` để đối soát ngày thấy phiếu). Khoá không cho hỏi trước quyền này.
- **Thiếu một trong hai** thì đơn bán và phiếu thu vẫn gửi như thường, chỉ phiếu kế toán dừng ở hàng đợi: thiếu lý do là `accepted_error` kèm câu lỗi của Kế toán, thiếu quyền là `rejected_blocked` + `LEDGER_PERMISSION`. Sửa xong bấm Gửi lại. Trong lúc đó khoản thu nằm ở bên Có 1311 của khách, chưa sang 33888.
- **403 theo loại chứng từ:** Kế toán gác quyền theo loại và từ chối cả lô khi một loại thiếu quyền (open-ketoan@e387cf7f4:`packages/kernel/src/modules/documents/document.routes.ts:337-352`). Gặp 403 thì Kiot gửi lại theo từng loại. Riêng phiếu kế toán bị 403 chỉ dừng chứng từ đó; loại khác bị 403 vẫn tạm dừng cửa hàng như trên.
- **Gửi lại bản lỗi** (`accepted_error`) giờ nộp lại đúng bản đó thay vì chỉ tra trạng thái: Kế toán định khoản lại bản đang lỗi, bản đã ghi sổ thì trả `unchanged` (`document.service.ts:504-521`).

<!-- [2026-12-28 08:58 AM Johnny Chu - Chu Hoàng Anh] L3-LECH-KET -->
- **Chênh lệch két:** chốt ca không chờ Kế toán. Ở Kế toán cần hai lý do `POS-THIEU-KET`, `POS-THUA-KET` (migration 0185 thêm sẵn khi đơn vị có đủ tài khoản), đối tượng `CN-<chi nhánh>` và hai quyền phiếu kế toán nêu trên; tự kiểm báo dòng `CASH_DIFF` khi cửa hàng có dùng ca. Module `pos` bỏ trống đối tượng khi danh mục chưa có, Kiot luôn nêu đối tượng nên thiếu thì phiếu dừng ở hàng đợi.
- **Két phải có của ca chưa trừ phiếu chuyển tiền** (Kế toán đã trừ: NT-BH-123). Gửi cả phiếu chuyển tiền lẫn phiếu lệch két là trừ tiền mặt hai lần, nên ca có phiếu chuyển tiền mặt của chi nhánh thì chặn, chờ người. Bỏ chặn khi số liệu ca trừ khoản này.

<!-- [2026-12-28 07:40 PM Johnny Chu - Chu Hoàng Anh] L4-TON-Z -->
- **Tồn có hoá đơn (phần Z)** đọc `GET /api/v1/m/pos/stock` của Kế toán, mặc định **tắt**, bật từng chi nhánh ở Thiết lập › Tồn có hoá đơn. Trước khi bật cần đủ ba điều:
  1. **Khoá API có thêm quyền `pos:sell`** (open-ketoan@e387cf7f4:`modules/pos/api/actions/stock-get.ts:17`). Thiếu quyền thì chi nhánh hiện "Đã bật, chưa lấy được số" kèm câu lỗi, quầy bán như khi tắt; việc gửi chứng từ không bị ảnh hưởng.
  2. Chi nhánh bán từ **đúng một kho riêng**, ứng với kho bán của chi nhánh đó ở Kế toán. Nhiều kho hoặc chung kho thì Kiot không lấy số.
  3. Chi nhánh đang ở trạng thái cắt chuyển cho Kiot ghi sổ (ADR-0010).
- **Khác Open POS:** Open POS nối Kế toán là chặn luôn, hỏi số tại lúc bán. Kiot có công tắc riêng, lấy số 4 phút một lần và tự cộng trừ phần Kế toán chưa ghi, nên Kế toán tắt máy thì quầy vẫn bán; số quá 15 phút thì thôi hiện và thôi chặn.
