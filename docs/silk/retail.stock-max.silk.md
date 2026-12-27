---
silk: bizcity_silk_thread@1
id: retail.stock-max
title: Định mức tồn của chi nhánh: đăng ký, duyệt, số cần nhập
intent: Định mức tồn của mỗi kho bán chỉ đổi qua phiếu đăng ký đã được công ty duyệt; chi nhánh đề nghị dựa trên tốc độ bán thật và thấy ngay còn thiếu bao nhiêu.
keywords: [dinh-muc-ton, ton-max, dang-ky-max, toc-do-ban, can-nhap, goi-y-nhap, stock-max]
version: 0.4.0
language: vi
repo: hoanganh8389/open-kiot
commit: 6711931e3b76b261e9f85917ad76c7eaf5197b3d
updated: 2026-12-27
origin: retrospective
spec: proposed
implementation: partial
verification: none
acceptance: not-recorded
sharing: repo
related: [retail.stock-report, retail.counter-scope]
contributors: [gh:Thuy2k, gh:H-Joyy]
---

<!-- sinh bằng silk.mjs new (việc L4-DINH-MUC); trạng thái để mức thấp nhất, nâng khi có bằng chứng -->

# Silk — Định mức tồn của chi nhánh: đăng ký, duyệt, số cần nhập

## Ý định

Định mức tồn của mỗi kho bán chỉ đổi qua phiếu đăng ký đã được công ty duyệt; chi nhánh đề nghị dựa trên tốc độ bán thật và thấy ngay còn thiếu bao nhiêu.

## Quy tắc hiện hành

| ID | Quy tắc | Nguồn |
|---|---|---|
| R01 | Định mức chỉ đổi khi phiếu được duyệt; duyệt ghi số người duyệt chốt, không chốt thì theo số đề nghị; mỗi ô ghi đúng một lần, hai người duyệt cùng lúc chỉ một được | `apps/api/src/dinh-muc/ghi.ts#apDung` · `db/migrations/0254_kiot_dinh_muc_ton.sql` |
| R02 | Chi nhánh đăng ký, công ty duyệt: người bị giới hạn chi nhánh không duyệt được dù có quyền, và không ghi số cho chi nhánh khác | `apps/api/src/dinh-muc/actions.ts#dinhMucDuyetAction` · `apps/api/src/dinh-muc/actions.ts` |
| R03 | Sửa khi chưa duyệt; phiếu nháp chi nhánh tự huỷ, phiếu đã gửi chỉ công ty huỷ; đã duyệt thì lập phiếu mới để đổi; người sửa và người duyệt phải đang xem bản mới nhất | `packages/retail-kernel/src/dinh-muc-ton.ts#maxStepBlocked` · `apps/api/src/dinh-muc/actions.ts` |
| R04 | Bán mỗi ngày là tổng bán chia đủ số ngày đo gồm hôm nay theo giờ Việt Nam, bỏ đơn huỷ, không trừ hàng trả; ngày không bán tính là 0 | `apps/api/src/dinh-muc/nap.ts#goiY` · `packages/retail-kernel/src/dinh-muc-ton.ts#avgPerDay` |
| R05 | Số gợi ý là bán mỗi ngày nhân số ngày cần đủ hàng, làm tròn lên, có bán thì ít nhất 1, không bán thì 0; tính từ tổng bán, không từ số trung bình đã làm tròn | `packages/retail-kernel/src/dinh-muc-ton.ts#suggestMax` |
| R06 | Hàng có sẵn: dòng giữ nguyên định mức bị bỏ qua, phiếu không còn dòng nào thì không lập; dòng sai chặn cả phiếu | `apps/api/src/dinh-muc/actions.ts` |
| R07 | Hàng mới chưa có mã vẫn đăng ký và duyệt được; dòng đó chỉ thành định mức sau khi gắn mã, không gắn mã đã có ở dòng khác | `apps/api/src/dinh-muc/actions.ts#dinhMucGanMaAction` |
| R08 | Cần nhập là định mức trừ tồn, thừa thì âm, chưa có định mức thì để trống; hết hàng mà có định mức vẫn hiện trên báo cáo tồn | `packages/retail-kernel/src/dinh-muc-ton.ts#needQty` · `apps/api/src/ton-kho/nap.ts#tonHienTai` |
| R09 | Màn soạn nói trước số phận từng dòng: trống hoặc bằng max hiện tại (chưa có là 0) thì bỏ qua, gõ sai thì chặn cả phiếu, còn lại ghi rõ từ số nào sang số nào; tải lại gợi ý hay nhập tệp không đè số đang gõ | `apps/web/src/model/stock/max.ts#hintOf` · `apps/web/src/model/stock/max.ts#mergeRows` |
| R10 | Trên máy bán chỉ nháp do chính mình lập mới sửa, gửi, huỷ được; nháp của người khác và phiếu đã gửi chỉ xem | `apps/web/src/model/stock/max.ts#ownDraft` · `apps/api/src/dinh-muc/doc.ts#dinhMucXemAction` |
| R11 | Nhập Excel: tiêu đề nằm trong 20 dòng đầu; mã trùng, mã không có trong danh mục, số sai đều báo ở dòng đó; còn một dòng lỗi thì chưa nhập được | `apps/web/src/model/stock/max-import.ts#readMax` · `apps/web/src/model/stock/max-import.ts#checkSkus` |
| R12 | Phần duyệt chỉ hiện với người quản lý toàn cửa hàng, ở phiếu chờ duyệt hoặc phiếu đã duyệt còn dòng chờ gắn mã; ô chốt điền sẵn số đề nghị, chỉ gửi ô đã đổi; còn ô trống hoặc gõ sai thì chưa duyệt được | `apps/web/src/model/stock/max-review.ts#reviewable` · `apps/web/src/model/stock/max-review.ts#finalCells` |
| R13 | Bối cảnh đăng ký nói rõ tên cửa hàng và người xem phụ trách kho tổng (không giới hạn chi nhánh) hay một chi nhánh | `apps/api/src/dinh-muc/doc.ts#dinhMucBoiCanhAction` |

## Ghi công

- gh:Thuy2k, gh:H-Joyy — làm ra luật trong hoanganh8389/open-pos@104b3075, hoanganh8389/open-ketoan@e387cf7f4

## Lịch sử

- 2026-12-27: 0.4.0, thêm R13 (L4-KHO-R), từ hoanganh8389/open-pos@104b3075:includes/stock-max.
- 2026-12-27: hồi cứu (origin retrospective) từ hoanganh8389/open-pos@104b3075, hoanganh8389/open-ketoan@e387cf7f4; không tính là bằng chứng native (UIU-05b).
- 2026-12-27: 0.2.0, thêm R09 tới R11 cùng hai màn Đăng ký max trên React, từ hoanganh8389/open-pos@104b3075.
- 2026-12-27: 0.3.0, thêm R12 cùng phần duyệt phiếu trên màn Đăng ký max.

## Kiểm chứng

| Quy tắc | Vai | Tệp | Ca |
|---|---|---|---|
| R01 | positive | `apps/api/test/dinh-muc-ton.test.ts` | gửi phiếu chưa đổi định mức; công ty duyệt với số chốt mới đổi; báo cáo tồn hiện định mức và số cần nhập |
| R01 | negative | `apps/api/test/dinh-muc-ton.test.ts` | hai người duyệt cùng lúc chỉ một được; phiếu đã duyệt và ô đã ghi không sửa được cả bằng SQL |
| R02 | positive | `apps/api/test/dinh-muc-ton.test.ts` | hàng mới: công ty đăng ký một lần cho nhiều chi nhánh; dòng có mã ghi ngay khi duyệt, dòng chưa có mã chờ gắn mã rồi mới ghi |
| R02 | negative | `apps/api/test/dinh-muc-ton.test.ts` | chi nhánh không tự duyệt: thu ngân và cả quản lý của một chi nhánh đều 403; định mức không đổi |
| R03 | positive | `apps/api/test/dinh-muc-ton.test.ts` | nháp: sửa được, gửi duyệt sau, chi nhánh tự huỷ; phiếu đã gửi chỉ công ty huỷ; bản cũ không ghi đè bản mới |
| R03 | negative | `packages/retail-kernel/test/dinh-muc-ton.test.ts` | bước theo trạng thái: sửa và huỷ khi chưa duyệt, duyệt khi đã gửi, gắn mã cả khi đã duyệt, phiếu huỷ không làm gì được |
| R04 | positive | `apps/api/test/dinh-muc-ton.test.ts` | bán theo ngày: đủ từng ngày kể cả ngày không bán, tổng và trung bình khớp gợi ý |
| R04 | negative | `apps/api/test/dinh-muc-ton.test.ts` | gợi ý: bán trong 7 ngày gồm hôm nay theo giờ Việt Nam, bỏ đơn huỷ, không trừ hàng trả; mã không bán gợi ý 0; mã bán nhiều đứng trước |
| R05 | positive | `packages/retail-kernel/test/dinh-muc-ton.test.ts` | gợi ý = bán / ngày × số ngày cần đủ hàng, làm tròn lên, có bán thì ít nhất 1, không bán thì 0 |
| R05 | negative | `packages/retail-kernel/test/dinh-muc-ton.test.ts` | gợi ý tính từ tổng bán, không từ số trung bình đã làm tròn: bán 10 trong 7 ngày, đủ 7 ngày ⇒ 10, không phải 11 |
| R06 | positive | `apps/api/test/dinh-muc-ton.test.ts` | lần sau người lập thấy định mức hiện tại; mọi dòng giữ nguyên thì không lập được phiếu; duyệt lần nữa ghi đè |
| R06 | negative | `apps/api/test/dinh-muc-ton.test.ts` | dòng sai: thiếu mã, mã lạ, hai dòng một mã, thiếu số, số âm, số cho chi nhánh khác ⇒ chặn cả phiếu |
| R07 | positive | `apps/api/test/dinh-muc-ton.test.ts` | hàng mới: công ty đăng ký một lần cho nhiều chi nhánh; dòng có mã ghi ngay khi duyệt, dòng chưa có mã chờ gắn mã rồi mới ghi |
| R07 | negative | `apps/api/test/dinh-muc-ton.test.ts` | dòng sai: thiếu mã, mã lạ, hai dòng một mã, thiếu số, số âm, số cho chi nhánh khác ⇒ chặn cả phiếu |
| R08 | positive | `packages/retail-kernel/test/dinh-muc-ton.test.ts` | cần nhập = định mức − tồn, thừa thì âm, chưa có định mức thì để trống |
| R08 | negative | `apps/api/test/dinh-muc-ton.test.ts` | gửi phiếu chưa đổi định mức; công ty duyệt với số chốt mới đổi; báo cáo tồn hiện định mức và số cần nhập |
| R01 | positive | `apps/web/e2e/dang-ky-max.e2e.ts` | hàng có sẵn: chọn chi nhánh trước, tải gợi ý, câu từng dòng, gõ ở bảng xổ, lưu nháp, sửa, gửi, công ty duyệt thì tồn max đổi |
| R07 | positive | `apps/web/e2e/dang-ky-max.e2e.ts` | hàng mới: thêm dòng, chặn dòng thiếu, lưu nháp rồi huỷ; nháp của người khác chỉ xem; tìm, lọc trạng thái, xuất danh sách |
| R09 | positive | `apps/web/e2e/dang-ky-max.e2e.ts` | hàng có sẵn: chọn chi nhánh trước, tải gợi ý, câu từng dòng, gõ ở bảng xổ, lưu nháp, sửa, gửi, công ty duyệt thì tồn max đổi |
| R09 | positive | `apps/web/test/max.test.ts` | gộp: mã đã có giữ số và ghi chú đang gõ; dòng từ gợi ý xoá trắng vẫn còn, dòng tự gõ xoá trắng thì bỏ |
| R09 | negative | `apps/web/test/max.test.ts` | câu từng dòng: trống bỏ qua, sai thì báo, bằng max hiện tại (chưa có là 0) thì bỏ qua, còn lại mới gửi |
| R10 | positive | `apps/api/test/dinh-muc-ton.test.ts` | xem phiếu: tên người lập, phiếu của mình hay của người khác; danh sách có số dòng chờ gắn mã và lúc cập nhật |
| R10 | negative | `apps/web/e2e/dang-ky-max.e2e.ts` | hàng mới: thêm dòng, chặn dòng thiếu, lưu nháp rồi huỷ; nháp của người khác chỉ xem; tìm, lọc trạng thái, xuất danh sách |
| R11 | positive | `apps/api/test/dinh-muc-ton.test.ts` | gợi ý theo danh sách mã: khớp đúng mã, không phân biệt hoa thường, kể cả mã chưa bán, chưa có tồn; mã gần giống hoặc của cửa hàng khác không trả |
| R11 | positive | `apps/web/e2e/dang-ky-max.e2e.ts` | nhập Excel: tệp mẫu, xem trước có dòng lỗi thì chưa nhập được, tệp đúng thì vào phiếu và giữ số đang gõ |
| R11 | negative | `apps/web/test/max.test.ts` | đọc tệp hàng có sẵn: tiêu đề trong 20 dòng đầu, có dấu sao; mã trùng, thiếu, số sai ghi lỗi; mã lạ kiểm theo danh mục; ghi chú và số vào dòng soạn |
| R01 | positive | `apps/web/e2e/duyet-max.e2e.ts` | thu ngân chỉ xem; quản lý chốt số, ô sai thì chưa duyệt được; mất trả lời thì gửi lại đúng số đã chốt, chỉ duyệt một lần |
| R02 | negative | `apps/web/e2e/duyet-max.e2e.ts` | thu ngân chỉ xem; quản lý chốt số, ô sai thì chưa duyệt được; mất trả lời thì gửi lại đúng số đã chốt, chỉ duyệt một lần |
| R03 | positive | `apps/web/e2e/duyet-max.e2e.ts` | quản lý huỷ phiếu đã gửi kèm ghi chú, tồn max không đổi |
| R07 | positive | `apps/web/e2e/duyet-max.e2e.ts` | hàng mới: gắn mã trước khi duyệt thì giữ số đang chốt; duyệt khi còn dòng chưa mã; gắn mã sau duyệt thì ghi ngay |
| R12 | positive | `apps/web/e2e/duyet-max.e2e.ts` | thu ngân chỉ xem; quản lý chốt số, ô sai thì chưa duyệt được; mất trả lời thì gửi lại đúng số đã chốt, chỉ duyệt một lần |
| R12 | positive | `apps/web/test/max-review.test.ts` | chỉ người được duyệt thấy phần duyệt: phiếu chờ duyệt, hoặc đã duyệt mà còn dòng chờ gắn mã |
| R12 | negative | `apps/web/test/max-review.test.ts` | ô trống hoặc gõ sai thì chưa duyệt được, báo mã đầu tiên và số lỗi còn lại; hàng chưa có mã báo bằng tên |
| R13 | positive | `apps/api/test/dinh-muc-ton.test.ts` | danh sách lọc loại, trạng thái, chữ; chi nhánh khác và cửa hàng khác không thấy; bối cảnh nêu chi nhánh và ai duyệt được |

## Nguồn

- `apps/web/src/model/stock/max-review.ts`
- `apps/web/src/controller/stock/useMaxReview.ts`
- `apps/web/src/view/stock/MaxReview.tsx`
- `apps/web/src/model/stock/max.ts`
- `apps/web/src/model/stock/max-import.ts`
- `apps/web/src/controller/stock/useMax.ts`
- `apps/web/src/view/stock/MaxTab.tsx`
- `apps/web/src/view/stock/MaxForm.tsx`
- `apps/web/src/view/stock/MaxDetail.tsx`
- Nguồn hai màn: `hoanganh8389/open-pos@104b3075:react/src/features/thietLap/MaxRequestScreen.tsx`, `hoanganh8389/open-pos@104b3075:react/src/features/thietLap/maxRequest.ts`, `hoanganh8389/open-pos@104b3075:react/src/features/thietLap/MaxSearchDropdown.tsx`, `hoanganh8389/open-pos@104b3075:react/src/features/thietLap/StockMaxImportDialog.tsx`
- `apps/api/src/dinh-muc/ghi.ts`
- `db/migrations/0254_kiot_dinh_muc_ton.sql`
- `apps/api/src/dinh-muc/actions.ts`
- `packages/retail-kernel/src/dinh-muc-ton.ts`
- `apps/api/src/dinh-muc/nap.ts`
- `apps/api/src/ton-kho/nap.ts`
- Nguồn luật: `hoanganh8389/open-pos@104b3075:includes/stock-max/class-tgs-pos-stock-max-sell-speed.php`, `hoanganh8389/open-pos@104b3075:includes/stock-max/class-tgs-pos-stock-max-repository.php`, `hoanganh8389/open-pos@104b3075:react/src/features/thietLap/maxRequest.ts`, `hoanganh8389/open-ketoan@e387cf7f4:apps/api/src/phan-he/mua-hang/ton-max.ts`, `hoanganh8389/open-ketoan@e387cf7f4:modules/mua-hang/domain/src/ton-max.ts`

## Khác hệ cũ

- Bản PHP của OpenPOS có bước "áp dụng" sau khi duyệt; Kiot ghi định mức ngay khi duyệt như đường React nối Kế toán.
- Kế toán nhân số ngày với số trung bình đã làm tròn 3 số lẻ nên có lúc gợi ý thừa 1 (bán 10 trong 7 ngày ra 11). Kiot tính từ tổng bán, ra 10.
- Định mức gắn kho bán (kho của quầy lập đầu tiên) của chi nhánh. Hai chi nhánh dùng chung kho bán thì dùng chung định mức, phiếu duyệt sau ghi đè.
- Chưa có: tự duyệt theo phần trăm lệch, số ngày đo riêng từng mã, định mức kho tổng, nhập Excel ở máy chủ. Kế toán nhận sự kiện, chưa nối thật.
- Màn: OpenPOS gửi phiếu sang Kế toán rồi mới biết mã sai; Kiot kiểm mã ngay lúc xem trước tệp. Kiot đọc trang đầu của tệp, không có ô chọn trang. Bảng xổ khi tìm mã giữ nguyên thứ tự lúc đang gõ, OpenPOS xếp lại sau mỗi phím.
- Không có tab "Phiếu cũ (website)": Kiot không có bảng của website WordPress để xem lại.
- Duyệt: OpenPOS để việc duyệt ở phần mềm kế toán. Kiot duyệt ngay trên màn Đăng ký max nên cửa hàng chưa nối Kế toán vẫn dùng được.
