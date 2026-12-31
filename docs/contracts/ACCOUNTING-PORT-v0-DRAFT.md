# AccountingPort v0 — hợp đồng Kiot ⇄ Open-Kế toán (bản nháp)

<!-- [2026-12-26 09:39 PM Johnny Chu - Chu Hoàng Anh] R0-OPEN-POS — nháp hợp đồng cổng kế toán từ lượt nghiên cứu R0; PROPOSED, chưa có mã, chưa chạy test -->
<!-- [2026-12-27 11:15 AM Johnny Chu - Chu Hoàng Anh] P4-1 — sửa theo mã thật (kiot.return:, đối chứng module pos, đường tra theo docKey) -->

| | |
|---|---|
| Trạng thái | Mục 3–6: đã có mã và test ở `apps/api/src/ke-toan/` (P4-1). Phần còn lại **PROPOSED**. Không thay ADR-0008; chỗ lệch ADR ghi rõ |
| Dựa trên | ADR-0001, ADR-0002, ADR-0005, ADR-0007, ADR-0008, ADR-0009, ADR-0010, ADR-0011 (đều "Chấp nhận" 2026-12-01) |
| Mốc nguồn | Bản R0: open-kiot `49cdb73` · open-ketoan `f17bb61` · open-silk `1fd75d9` (v0.9.15) · open-ketoan-bridge `6138e4b` · open-pos `4fe8adb`. P4-1 đọc lại Kế toán ở `e387cf7f4` (viết tắt **KT2**) |
| Sơ đồ tuần tự | [ACCOUNTING-PORT-v0-SEQUENCE.md](ACCOUNTING-PORT-v0-SEQUENCE.md) |
| Việc mở | BACKLOG P4-1, P4-2, P4-3, P4-4; câu Q-R0-2, Q-R0-3, Q-R0-5, Q-R0-6, Q-R0-7, Q-R0-10 |

Viết tắt nguồn: **KI** = open-kiot@49cdb73 · **KT** = open-ketoan@f17bb61 · **OS** = open-silk@1fd75d9 · **BR** = open-ketoan-bridge@6138e4b · **POS** = open-pos@4fe8adb.

## 1. Ranh giới sở hữu

| Bên | Làm chủ | Không làm | Nguồn |
|---|---|---|---|
| OpenPOS (React + module `pos` của Kế toán) | Người ghi hiện tại của mỗi shop: React gọi thẳng `…/api/v1/m` của module `pos`; đường dự phòng WP `tgs-pos/v1/fallback-orders` | Không là nguồn mã cho Kiot khi chưa có giấy phép tại nguồn (Q-R0-1); chỉ là đặc tả | POS:`react/src/features/checkout/useCheckout.ts:149-167`; KI:`docs/adr/ADR-0006…md:17` |
| OpenKiot | Giao dịch bán tại quầy, sổ vận hành chỉ thêm, tồn vận hành, hàng đợi gửi, trạng thái giao `accounting_status` | Không Nợ / Có, không giá vốn, không đóng ngày, không tự nhận "đã ghi sổ" | KI:`docs/adr/ADR-0002…md:17-25`; KI:`docs/adr/ADR-0009…md:12-16` |
| OpenSilk (lõi) | `defineAction` + khoá `Idempotency-Key`, outbox `ctx.events.emit`, `documents.saveVersion`, lược đồ chứng từ `ingestDocumentSchema`, runtime chạy worker | Không biết Kiot hay POS | KI:`apps/api/src/actions/ban-hang.ts:96,130-132`; OS:`packages/contracts/src/documents.ts:564,694-695` |
| Open-Kế toán | Intake, băm nội dung chuẩn tắc, ghi sổ, ACC14, cổng Store Day, chống ghi tiền hai lần (`collectionId`) | Chưa có mã nào biết Kiot (0 dòng TS chứa `kiot`) | KT:`packages/kernel/src/modules/documents/document.service.ts:503-518`; KT:`packages/kernel/src/modules/store-day/gate.ts:24-30` |
| Platform + Open BA | Silk Thread, intake receipt, gate `Silk:`, thư viện Open BA | Không có trường "app tiêu thụ" trong receipt (Q-R0-9) | bizcity-platform@268df7e:`tools/lib/silk-intake-record.mjs:44` |

## 2. Luồng (tóm tắt — chi tiết ở tệp SEQUENCE)

`kiot.sale.quote` (máy chủ tính) → `kiot.sale.confirm` một transaction (đơn + dòng + thanh toán + chuyển động kho + đầu phiếu + phiên bản + outbox) → COMMIT → worker theo tenant đọc outbox → mapper → preflight `{save:false}` → `POST /api/v1/documents/batch` (lô 100) → kết quả từng chứng từ → `accounting_status` → kéo trạng thái / đối soát → (Store Day ở Kế toán) → màn hàng đợi của Kiot. Hiện mã dừng ở bước confirm, `accounting_status:'not_configured'` cứng (KI:`apps/api/src/actions/ban-hang.ts:127`).

## 3. Ánh xạ `kiot.sale` → chứng từ `sale`

Khuôn đích: OS:`packages/contracts/src/documents.ts:214-226` (sale), `:170-208` (phần chung), `:94-120` (dòng), `:145-152` (thanh toán).

| Trường Kế toán | Ràng buộc Kế toán | Lấy từ Kiot | Ghi chú / trạng thái |
|---|---|---|---|
| `docType` | `'sale'` | hằng | CONTRACT |
| `docKey` | 3–160 ký tự (`:171`) | `kiot_sale.doc_ref` = `kiot.sale:<ULID>` | Gửi bằng khoá tenant `kt_…`: không kiểm tiền tố. **Khoá app** của lõi đòi `^([a-z][a-z0-9-]*):\S+$` nên không nhận `kiot.sale:` (C-04, OS:`packages/platform/src/core/actions.ts:343`) |
| `version` | int ≥ 1 | `ctx.documents.saveVersion` (KI:`ban-hang.ts:130`) | Cùng version khác nội dung ⇒ 409 `IN-BIZ-005`; version thấp hơn ⇒ 409 (KT:`document.service.ts:503-516`) |
| `branchCode` | 1–32 | `kiot_quay.chi_nhanh` | Trống ⇒ chặn `MAP_BRANCH_MISSING`. Cột này chỉ nhận chữ hoa, còn Kế toán có mã chữ thường (vd `00001Premium`) |
| `docNo` | 1–64 | `kiot_sale.sale_no` (`HD…`, KI:`ban-hang.ts:119`) | CODE |
| `docDate` | ISO | `business_date` giờ VN (KI:`ban-hang.ts:74,116`) | CODE |
| `sourceSystem` | ≤ 32, mặc định `'external'` (`:195`) | **PROPOSED `'kiot'`** | Nếu sau này dùng khoá app thì lõi ép `sourceSystem` = chủ khoá (OS:`actions.ts:350-352`) |
| `sourceRef` | `{type,id,label?,url?,version?}` (`:200-203`) | `{type:'kiot.sale', id:<ULID>, label:sale_no, version}` | PROPOSED; chỉ để tra ở ACC14 |
| `partner` | tuỳ chọn | khách có mã | `KHACH-LE` ⇒ bỏ trường, Kế toán tự gán khách lẻ (KT2:`packages/kernel/src/modules/documents/document.service.ts:85,198`) |
| `lines[].lineKey` | 1–64 | `kiot_sale_line.line_key` (KI:`0202…sql:44`) | CODE |
| `lines[].sku` / `itemId` | sku ≤ 64; itemId ULID tuỳ chọn | `sku` từ danh mục | PROPOSED: chế độ `local` chỉ gửi `sku` (ULID của Kiot vô nghĩa với Kế toán); chế độ `ketoan` gửi `itemId` của Kế toán qua bản sao |
| `lines[].qty` / `unitQty` / `unitRatio` | number hữu hạn (`:102-105`) | `qty_base` / `unit_qty` / `unit_ratio` | `unitQty` + `unitRatio` chỉ gửi khi tỉ lệ ≠ 1 (như ví dụ vàng). Mất số khi đổi ⇒ PV4 |
| `lines[].amountBeforeTax` | money (number) | `kiot_sale_line.net` | Đã làm tròn theo dòng (ADR-0011) |
| `lines[]` không lên hoá đơn (`send_tax = false`, bill Z) | `extra.zLines` = mã dòng | dòng có thu tiền: `amountBeforeTax` = `net + tax`, `taxAmount` = 0, tổng thanh toán không đổi (KT:`modules/pos/api/domain/order.ts:515-526,579-612`); phiếu trả cùng cách |
| dòng chuyển sang bill Z sau khi đã gửi | cùng `docKey`, `version` + 1, `extra.zLines` thêm mã dòng | bản cũ ở hàng đợi thành `cancelled` / `SUPERSEDED` (KT:`modules/pos/api/actions/order-move-to-z.ts:41-46`) |
| quầy, ca, thu ngân, kênh (đơn bán, phiếu trả) | `extra.retail` theo `bizcity_retail_source@1` §4 | <!-- [2026-12-31 05:24 PM Johnny Chu - Chu Hoàng Anh] KT-NGUON --> ca là ca của quầy chứa giờ lập, `null` = ngoài ca. Chỉ để lọc và đối chiếu: không chặn chứng từ, không tính vào mã băm nội dung, nên không sinh phiên bản mới; đơn đã gửi trước đây không gửi lại |
| `lines[].taxAmount` | mặc định 0 | `kiot_sale_line.tax` | Có trong ví dụ vàng KI:`tests/golden/ketoan/ban-hang.json:35` |
| `lines[].taxCode` | 1–16 | `tax_code` ∈ KCT, R00, R05, R08, R10 | CODE |
| `lines[].discount` | thông tin, đã trừ | thành tiền trước giảm − `net` | **Trước thuế** (KT2:`modules/pos/api/domain/order.ts`, `discountNet`) |
| `lines[].unitPrice` | thông tin | thành tiền chưa thuế **trước giảm** ÷ `unit_qty`, tròn đồng | Đơn giá × SL − giảm ≈ `amountBeforeTax`. Dòng quà không gửi |
| `lines[].isGift` | bool | `is_gift` (gross = 0) | CODE |
| `payments[]` | `{methodCode, amount, reference?, paidAt?, collectionId?}` | tiền **đã thu** lúc bán: TM, CK, QR đã có tiền, POS, VOUCHER | Không gửi: `CONGNO` (để công nợ mở), QR chờ tiền, `DOI_TRU`. Phương thức lạ ⇒ chặn. `collectionId` = `kiot_sale_payment.collection_id` (`kiot:<ULID đơn>:<thứ tự>`, migration 0209), thiếu ⇒ chặn |
| `offsets[]` | `{docKey, amount>0}` | phiếu trả được đối trừ khi đổi hàng | Σ phải bằng khoản `DOI_TRU`; cùng chi nhánh với phiếu trả (KT2:`document.service.ts:587-591`) |
| `totals` | `{beforeTax, tax, total}` | `kiot_sale.before_tax / tax / total` | Ràng buộc CSDL `before_tax + tax = total` (KI:`0202…sql:34`) |

Đối chứng là module `pos` của Kế toán: cùng tình huống bán phải ra cùng chứng từ (test `apps/api/test/ke-toan-doi-chung-pos.test.ts`, vector sinh từ chính mã `pos` ở KT2). Từ đó:

| Tình huống | Phiếu bán | Tiền về sau |
|---|---|---|
| QR chờ xác nhận | phần QR **không** ở `payments`, công nợ 131 còn mở (KT2:`modules/pos/api/domain/order.ts:133-140`) | `customer_payment` QR gắn đúng đơn khi tiền về (KT2:`modules/pos/api/domain/qr-receipt.ts:22-44`) |
| Khách ghi nợ | Σ `payments` < tổng, phải có khách (KT2:`order.ts:142-143`) | `customer_payment` thu nợ, chia đơn cũ trước (KT2:`modules/pos/api/debt.ts:114-156`) |
| QR đã có tiền ngay lúc bán | ở `payments` (đúng ví dụ vàng `ban-hang.json`) | không có phiếu riêng |

QR đã xác nhận mà nằm ở cả hai nơi là ghi tiền hai lần: cờ "chờ tiền" cố định theo lúc bán, không đổi khi tiền về.

## 4. Ánh xạ phiếu trả → `sale_return`

Khuôn: OS:`documents.ts:232-241`. `docKey` = **`kiot.return:<ULID>`** (mã thật: `apps/api/src/actions/tra-hang.ts`, sự kiện `kiot.return.created`). ADR-0008 §3 ghi `kiot.sale_return:` — ADR lệch mã, cần sửa ADR; không đổi khoá đã phát hành. `originalDocKey` = `doc_ref` của đơn gốc; tiền chưa thuế / thuế lấy đúng số đã lưu ở phiếu trả. `payments` = tiền trả khách thật; hoàn bằng `DOI_TRU` ⇒ `payments` trống, số tiền nằm ở `offsets` của đơn mới. Khuôn `sale_return` không có `offsets`.

<!-- [2026-12-27 03:17 PM Johnny Chu - Chu Hoàng Anh] P4-3CT, P4-3CK -->
## 4b. Phiếu chuyển tiền, chuyển kho và loại chưa gửi

| Ở Kiot | Chứng từ Kế toán | Ghi chú |
|---|---|---|
| `kiot.cash-transfer.sent` | `cash_transfer`, `status: 'sent'`, `docKey` = mã phiếu; mỗi lần sửa `version` + 1 | Như máy bán OpenPOS (`open-pos@104b3075:react/src/features/quy/ketoanQuy.ts:171-187`). Bên nhận chỉ lên sổ khi người ở Kế toán xác nhận đã nhận tiền |
| `kiot.transfer.shipped` | `transfer`, `leg: 'out'`, `docKey` = mã phiếu | Như KHO01 (KT:`apps/api/src/phan-he/kho/phieu-chuyen-kho.ts:396-440`); giá trị 0, Kế toán tính giá vốn |
| `kiot.transfer.received` | `transfer`, `leg: 'in'`, `docKey` = mã phiếu + `:nhan:<n>` | Lượng thực nhận; gửi sau đầu xuất. Dòng đã chọn lô mang `lotNo`, `expDate` ở cả hai đầu |
| `kiot.transfer.unreceived`, `.rejected`, `.cancelled` | huỷ chứng từ tương ứng | Chưa gửi thì rút khỏi hàng đợi |
| `kiot.transfer.settled`, hàng chưa rời hoặc về kho gửi | `leg: 'out'` `version` + 1 với lượng còn lại | KT cùng tệp, `:943-985` |
| `kiot.transfer.settled`, hàng mất | **chưa gửi**, chặn `MAP_LOSS_PURPOSE` | Kế toán đòi mục đích xuất, Kiot không hỏi: lập biên bản ở Kế toán |
| `kiot.stock-issue.posted` | `stock_adjustment`, `direction: 'decrease'`, `docKey` = mã phiếu | Đã gửi (P4-3XK, mới thử với Kế toán giả lập). Như BH06 (KT `11cc2b1e0`:`modules/xuat-dieu-chinh/api/domain/phieu.ts:26-38`): giá trị 0, lý do quyết `purposeCode`. Lý do Kế toán chưa có mục đích ⇒ chặn `MAP_PURPOSE_UNKNOWN`; `XKK` gửi không kèm mục đích. Huỷ phiếu ⇒ huỷ chứng từ |
| `kiot.stock.counted` | `stock_adjustment`, `direction: 'mixed'`, `docKey` = mã lần đếm | Đã gửi (P4-3XK, mới thử với Kế toán giả lập). Như KHO02 (`apps/api/src/phan-he/kho/kiem-ke.ts:230-251`): chỉ phần chênh, có dấu; đếm theo lô thì mỗi lô một dòng. Tồn đầu kỳ không gửi. Kho không gắn đúng một chi nhánh ⇒ chặn `MAP_BRANCH_MISSING` / `MAP_BRANCH_AMBIGUOUS` |
| `kiot.fund.entry.*` (thu chi ghi tay) | **không gửi** | Máy bán OpenPOS nối Kế toán không lập loại này; thu chi khác lập phiếu ở Kế toán (`ketoanQuy.ts:14-17`) |
| Thu nợ khách | `customer_payment`, đã có ánh xạ (`ke-toan/thu-tien.ts`) | Đã gửi (P4-3TN, mới thử với Kế toán giả lập): mỗi hình thức một phiếu, sau mọi đơn nó trừ. Không đơn nào ở sổ ⇒ giữ; có đơn ở, đơn không ⇒ chặn chờ người (`DEBT_SALE_NOT_IN_LEDGER`) |
| Đổi, chia hình thức của khoản đã thu | đơn: `sale` phiên bản + 1; phiếu thu: `customer_payment` phiên bản + 1, phần thứ n là phiếu riêng `<docKey>:s<n>` | Đã gửi (P4-3HT, mới thử với Kế toán giả lập). Phần đầu giữ `collectionId` gốc, phần sau `<mã gốc>:s<n>`; phần không còn ⇒ báo huỷ. Bên nhận nhả mã cũ của chính chứng từ khi lên phiên bản (KT `11cc2b1e0`:`packages/kernel/src/modules/intake/collection.ts:77`) |
| Tiền ship thu hộ của đơn (`kiot_sale_ship`, đi theo `kiot.sale.confirmed`) | mỗi hình thức một `customer_payment` `kiot.ship_receipt:<ULID đơn>:<n>`, không gắn hoá đơn; rồi một `manual_journal` `kiot.ship_journal:<ULID đơn>` lý do `POS-SHIP-THU-HO` | Đã gửi (L3-SHIP-KT, mới thử với Kế toán giả lập). Như KT:`modules/pos/api/ship-collect.ts:20-73`. Phiếu thu đi sau đơn, phiếu kế toán đi sau mọi phiếu thu. Huỷ đơn ⇒ huỷ cả hai loại. Hai điều kiện ở Kế toán: xem ADR-0008, phần Tiền ship thu hộ |
| Chênh lệch két khi chốt ca (`kiot.shift.closed`) | `manual_journal` `kiot.shift_cash:<id ca>`, một dòng, lý do `POS-THIEU-KET` / `POS-THUA-KET`, đối tượng `CN-<chi nhánh>` | Đã gửi (L3-LECH-KET, mới thử với Kế toán giả lập). Như KT:`modules/pos/api/domain/shifts.ts:186-213`; đếm khớp thì không có phiếu. Mặc định bật, tắt ở màn Kết nối Kế toán ⇒ giữ (`CASH_DIFF_OFF`). Két phải có đã trừ phiếu chuyển tiền mặt lập trong ca (NT-BH-123). `SHIFT_CASH_TRANSFER` chỉ còn khi biên bản chốt sót phiếu: ca chốt trước 0306, hoặc phiếu đổi thành tiền mặt sau khi chốt |

## 5. Kiểm trước khi gửi (ADR-0008 §5, mã PV)

| Mã | Điều kiện | Khi trượt |
|---|---|---|
| PV1 | Σ `lines[].amountBeforeTax + taxAmount` = `totals.total` | `rejected_blocked`, không gửi |
| PV2 | `totals.beforeTax + totals.tax = totals.total` | như trên |
| PV3 | Σ `payments` + Σ `offsets` + phần cố ý còn mở (nợ, QR chờ tiền, đối trừ của phiếu trả) = tổng — Kế toán **không** kiểm (KB-TT-07) | như trên |
| PV4 | Mọi số tiền / SL đổi sang `number` không mất số (vòng tròn chuỗi ↔ số) | như trên |
| PV5 | `docKey` ≤ 160, `docNo` ≤ 64, `branchCode` ≤ 32, mỗi `lineKey` ≤ 64 | như trên |
| PV6 | Cùng `docKey@version` đã gửi thì nội dung băm không đổi; đổi nội dung ⇒ tăng version trước khi gửi | chặn, ghi lỗi mapper |

Thiếu dữ kiện để ánh xạ cũng chặn như PV: `MAP_BRANCH_MISSING`, `MAP_METHOD_UNKNOWN`, `MAP_OFFSET_INVALID`, `MAP_DEBT_NO_CUSTOMER`, `MAP_COLLECTION_MISSING`, `MAP_SCHEMA` (`apps/api/src/ke-toan/loi.ts`).

## 6. Bảng trạng thái: kết quả Kế toán → `accounting_status` của Kiot

Thang Kiot (KI:`0202…sql:24-25`): `not_configured, queued, sending, pending, posted, accepted_error, rejected_retryable, rejected_blocked, unknown_timeout, cancelled`. Kết quả Kế toán: `posted | unchanged | error | pending` + `error{code}` + `intakeId` (KT:`packages/accounting-contracts/src/ingest-result.ts:5-20`).

| Kế toán trả | Kiot đặt | Việc tiếp |
|---|---|---|
| `posted` | `posted` | xong |
| `pending` (chế độ duyệt mặc định) | `pending` | kéo định kỳ; cảnh báo > 24 h (ADR-0008:32) |
| `pending` + `SD-HOLD` | `pending`, cờ hiển thị "chờ Store Day" | không gửi lại. Thân trả về của lô chỉ có `pending`, **không có mã** (KT2:`document.service.ts:577-583`); chỉ thấy `SD-HOLD` khi tra `GET /documents` |
| `pending` + `IN-BIZ-008` / `IN-BIZ-009` / `IN-BIZ-010` (KT:`document.service.ts:573-575,600-608`) | `pending` + cảnh báo đối soát tiền | người kiểm; không tự gửi version mới |
| `unchanged` | **giữ trạng thái đã biết**; nếu trạng thái đã biết là `sending`/`unknown_timeout` ⇒ phải tra lại | `unchanged` ≠ `posted`: chỉ nghĩa là cùng khoá, cùng version, cùng nội dung, bản đang có `posted` **hoặc** `pending` (KT:`document.service.ts:517-518`) |
| `error` không có `intakeId` | `accepted_error` rồi **tra lại** | lỗi định khoản đã lưu và lỗi bất ngờ chưa lưu trả về giống nhau (KT2:`document.service.ts:767-771`); tra không thấy ⇒ gửi lại |
| Lô bị cổng từ chối, có `intakeId` (KT:`document.service.ts:755-766`) | `rejected_blocked`, lưu `intakeId` | xem `GET /api/v1/intake?docKey=` (KT:`intake.routes.ts:37-58`) |
| HTTP 400 | `rejected_blocked` | sửa mapper; tăng version |
| HTTP 401 / 403 / 404 lúc gửi | chứng từ về `queued`; shop `paused` | cảnh báo quản lý; không thử lại tới khi sửa khoá / địa chỉ. Riêng lúc **tra**, 403 (khoá thiếu `documents:read`) chỉ giữ trạng thái |
| `error` + `CONFLICT` trong lô (HTTP vẫn 200) | `rejected_blocked` | cùng version khác nội dung (`IN-BIZ-005`) hoặc version thấp hơn; HTTP 409 chỉ có ở đường gửi lẻ. Không hạ version |
| HTTP 5xx / mạng trước khi gửi xong | `rejected_retryable` | lùi luỹ thừa (§7) |
| Hết giờ sau khi đã gửi | `unknown_timeout` | gửi lại **cùng** `docKey` + `version` |
| Tra: `cancelled` | `cancelled` | — |
| Báo huỷ: đang gọi, mất trả lời, 5xx, 401 | `unknown_timeout` | ghi trước khi gọi, vì Kế toán huỷ ngay lúc nhận (KT:`document.service.ts:380-396`); báo huỷ lại, không quay về `posted` |
| Báo huỷ: `cancelled: true` | `cancelled` | — |
| Báo huỷ: nhận đề xuất, chờ duyệt | `pending` + `CANCEL_PENDING` | tra lại tới khi `cancelled`; không gửi lại đơn |
| Báo huỷ: 404 và tra cũng không thấy | giữ nguyên; lần thứ ba ⇒ `cancelled` + `LEDGER_MISSING` | báo huỷ lại |
| Báo huỷ: kỳ khoá, thiếu quyền | `rejected_blocked` + `CANCEL_…` | chờ người |
| Tra: không có | sau hết giờ / lỗi: `rejected_retryable`, gửi lại; đang `pending` mà mất: giữ, người kiểm | không tự tạo lại chứng từ người ta đã xoá |

**Tra trạng thái theo docKey (trả lời Q-R0-7):** `GET /api/v1/documents?search=<docKey>` khớp đúng `doc_key` (KT2:`packages/kernel/src/modules/documents/document.repository.ts:97-100`), một khoá mỗi lần gọi, cần quyền `documents:read`. `search` cũng khớp số phiếu / tên khách nên Kiot lọc lại `docKey` bằng nhau tuyệt đối. Tra hàng loạt theo ngày: `from & to & sourceSystem=kiot`. Đề xuất Kế toán thêm đường tra nhiều khoá để giảm số lần gọi.

## 7. Thử lại, ngắt mạch, cách ly, tạm dừng

- Một runtime, hàng đợi theo tenant (= shop, ADR-0004); bảng `kiot_accounting_delivery` UNIQUE `(doc_ref, version, destination)` (ADR-0002) — migration `0230`, worker `apps/api/src/ke-toan/gui.ts`.
- Nhận việc bằng `FOR UPDATE SKIP LOCKED` + khoá có hạn 330 giây; chốt kết quả chỉ ăn khi còn giữ khoá. Gọi mạng nằm ngoài giao dịch. <!-- [2026-12-27 11:50 AM Johnny Chu - Chu Hoàng Anh] P4-2 -->
- Lô 100 chứng từ (giới hạn 200, OS:`documents.ts:694-695`; bridge cũng 100, BR:`includes/class-tgs-acc-pusher.php:21`). Preflight `{save:false}` (KT:`packages/kernel/src/modules/intake/intake.routes.ts:100-126`) chạy cho chứng từ đầu tiên của shop và sau mỗi lần đổi mapper (PROPOSED; preflight giới hạn 20 lần / phút / người).
- `rejected_retryable`: lùi 2 / 4 / 8 / 15 phút có jitter, ngắt mạch theo shop sau 3 lần hỏng liền, mở lại thì thử một chứng từ trước (ADR-0008 §6). Lịch thật của bridge: UNKNOWN (chưa đọc).
- Cách ly: `rejected_blocked` và `accepted_error` không tự gửi lại; cần người sửa và tăng version.
- `paused` theo shop không đổi trạng thái chứng từ (ADR-0008 §6). Kế toán tắt: quầy vẫn bán, hàng đợi dài ra (ADR-0007 §1).

## 8. Thẩm quyền dữ liệu và một người ghi

Theo trục, theo chế độ (ADR-0005 §1-5, ADR-0009 §1-3, ADR-0007 §1):

| Trục | Độc lập (không Kế toán) | Nối, danh mục `local` | Nối, danh mục `ketoan` | Suy giảm (Kế toán tắt) |
|---|---|---|---|---|
| item / uom | Kiot (`@bizcity/catalog`) | Kiot; Kế toán nhận `sku` qua chứng từ | Kế toán; Kiot giữ bản sao `syncReceiver`, cột chủ chỉ đọc | giữ chế độ đang có, **không** tự đổi sang `local` (ADR-0005 §5) |
| price / tax | Kiot (`kiot_gia`, `kiot_hang_ban`, ADR-0005 §7) | Kiot | Kế toán (bản sao) | như trên |
| tồn vận hành | Kiot (`kiot_stock_move`) | Kiot | Kiot | Kiot |
| giá vốn, lô, tồn kế toán | — | Kế toán | Kế toán | chờ hàng đợi |
| chứng từ bán | Kiot, `accounting_status = not_configured` | Kiot nguồn, Kế toán ghi sổ | như trên | Kiot bán tiếp, chứng từ `queued` |

Chế độ `local` + nối: Kế toán có tự tạo mặt hàng theo `sku` lạ không — UNKNOWN (cần đọc luật intake; khả năng ra finding ở preflight).

Một người ghi cho mỗi shop (ADR-0010 §1-5):

| Trạng thái `kiot_cutover` | Ai gửi chứng từ thật vào tenant Kế toán | Kiot gửi? | Cần có ở Kế toán |
|---|---|---|---|
| `legacy` | module `pos` (React) / bridge WP | Không | — |
| `shadow` | module `pos` / bridge | **Cấm** (chỉ staging, so tổng hằng ngày) | — |
| `frozen` | không ai (khoá ghi ngắn) | Không | Hàng đợi cũ = 0, module `pos` hết đơn chờ (`mod_pos.cho_ghi_so`, KT:`modules/pos/api/ghi-so.ts:24-26`) |
| `kiot` | Kiot | Có | **Công tắc "shop đã chuyển sang Kiot"**: module `pos` từ chối đơn mới của tenant / chi nhánh đó — chưa có (Q-R0-10). Cờ đang có `bizcity.pos.posting_mode`, `bizcity.pos.posting_now_shops` (KT:`ghi-so.ts:21`) không phải công tắc người ghi |
| `rollback` | quay về quầy cũ | Kiot giữ đơn đã gửi, không gửi lại từ hệ cũ | như trên, tắt ngược |

Mâu thuẫn nội bộ: ADR-0010 §4 còn nhắc `kiot_external_ref`, ADR-0004 đã bỏ sang `entity_links`. Khoá cũ `btsoft:<blog>:…` (BR:`includes/class-tgs-acc-mapper.php:220-229`) và `pos:<chi nhánh>:sale:<id>` (KT:`modules/pos/api/domain/order.ts:476-478`) không bao giờ được Kiot gửi lại.

## 9. Tham gia Store Day

Từ vựng (KT:`docs/silk/sales.pos-store-day-realtime.silk.md:33-47`; KT:`packages/kernel/src/modules/store-day/gate.ts:127-162`):

| Từ | Nghĩa ở Kế toán | Kiot thấy |
|---|---|---|
| received | Kernel nhận, chứng từ `pending` + `SD-HOLD` | `pending` + cờ "chờ Store Day" |
| reconciled | kiểm nguồn ↔ kho ↔ tiền ↔ doanh thu cuối ngày | không có trạng thái riêng |
| closed | ngày `da-dong` có `rev` | không có trạng thái riêng |
| transferred | dòng `store_day_transfers` (`duoc-phep → dang-ghi → …`; đủ enum: UNKNOWN) | vẫn `pending` |
| posted | chứng từ `posted` | `posted` |

Luật cổng: phạm vi theo **tiền tố docKey** qua `registerStoreDayScope` (`gate.ts:24-30,66-68`); resolver duy nhất trả `prefixes:['pos:']` (KT:`apps/api/src/phan-he/ke-toan/dong-ngay/pham-vi.ts:22`) và **chưa được đăng ký ở mã chạy thật** (L1-H4, cần chủ đồng ý). Đi thẳng, không qua cổng (`gate.ts:54-64`): mọi `customer_payment`; `sale` có Σ payments < tổng (bán nợ); `sale` có một khoản bằng phương thức `payment_methods.is_receivable` — chú thích mã nói rõ là **hình thức ghi nợ như `CONGNO`**, không phải QR, và "định nghĩa chờ chủ xác nhận (Q-G6)" (`gate.ts:50-63`). Hệ quả cho Kiot: đơn G06 (TM + QR, đủ tiền) **vẫn bị giữ** `SD-HOLD` nếu QR không khai `is_receivable` ở tenant đó; đơn bán nợ thì ghi ngay. Ghi vào nghiệm thu KI-09. Dữ liệu muộn sau `da-dong` ghi ngay và đánh dấu `can_kiem_lai` (`gate.ts:153-155`); mở lại ngày không mở kỳ đã khoá (KT:`docs/dac-ta-nghiep-vu/van-hanh-chuoi/STORE-DAY.md` §7 dòng 5).

Để Kiot vào phạm vi: Lane 1 mở resolver gộp theo app (`pos:` + `kiot.sale:`), bật cho Kiot sau UAT (Q-R0-5).

Kiot **không được**: dựng máy đóng ngày riêng (một cơ chế qua nghĩa vụ lõi `pos.close-day`, Silk R13); gọi ghi sổ tường minh (ACC14 / `post`) trước khi đóng ngày (409 `STORE_DAY_TRANSFER_REQUIRED`, `gate.ts:160-162`); hiển thị hay báo "đã ghi sổ" khi `pending` / `unchanged`; coi "chốt ca" của Kiot là "đóng ngày" của Kế toán.

## 10. Khoảng trống bằng chứng

- UNKNOWN: lịch lùi và ngưỡng ngắt mạch thật của bridge; toàn bộ enum `store_day_transfers.trang_thai`.
- UNKNOWN: `BIZCITY-LEDGER-INTAKE-v1.schema.json` (KT) có khớp lõi 0.9.15 không.
- TBD—SOURCE: cách tắt module `pos` theo tenant / chi nhánh (ADR-0010 "Phải xác minh").
- Đã có ở Kiot: adapter, worker, `kiot_accounting_delivery` (P4-2); đã thử với bản Kế toán thật dựng riêng (`apps/api/tich-hop`). Phiếu thu QR đã gửi (P4-2); màn hàng đợi, tự kiểm, đối soát ngày đã có (P4-3, P4-4). Form nhập khoá API (P4-3KEY), phiếu chuyển kho, chuyển tiền (P4-3CK, P4-3CT) và phiếu thu nợ (P4-3TN) đã có, mới thử với Kế toán giả lập. Chưa có: xuất điều chỉnh, kiểm kê, lệch quỹ cuối ca.
- Không test nào ở tài liệu này được chạy; đối chiếu nghiệm thu ở `docs/research/07-golden-test-catalog.md`.
