---
silk: bizcity_silk_thread@1
id: retail.stock-report
title: Báo cáo tồn, sổ kho và thẻ kho
intent: Mọi con số tồn trên báo cáo đọc từ đúng một sổ chuyển động của Kiot: tồn đầu cộng các cột trong kỳ luôn bằng tồn cuối, thẻ kho luỹ kế tới đúng số dư, người xem chỉ thấy kho thuộc phạm vi của mình.
keywords: [bao-cao-ton, so-kho, the-kho, ton-dau, ton-cuoi, phat-sinh, stock-ledger]
version: 0.3.0
language: vi
repo: hoanganh8389/open-kiot
commit: 7c56cf3c4a8d13b50ed526e78297f031b18d0b37
updated: 2026-12-27
origin: retrospective
spec: proposed
implementation: partial
verification: none
acceptance: not-recorded
sharing: repo
related: [retail.stock-transfer, retail.counter-scope]
contributors: [gh:Thuy2k, gh:H-Joyy]
---

<!-- sinh bằng silk.mjs new (việc L4-TON); trạng thái để mức thấp nhất, nâng khi có bằng chứng -->

<!-- [2026-12-28 01:34 AM Johnny Chu - Chu Hoàng Anh] L1-TON-GIO — đọc lại và ghim ba3156393: giỏ của màn bán dùng lại hộp Tồn cửa hàng cùng vùng, luật không đổi -->

# Silk — Báo cáo tồn, sổ kho và thẻ kho

## Ý định

Mọi con số tồn trên báo cáo đọc từ đúng một sổ chuyển động của Kiot: tồn đầu cộng các cột trong kỳ luôn bằng tồn cuối, thẻ kho luỹ kế tới đúng số dư, người xem chỉ thấy kho thuộc phạm vi của mình.

## Quy tắc hiện hành

| ID | Quy tắc | Nguồn |
|---|---|---|
| R01 | Tồn đầu cộng các cột trong kỳ bằng tồn cuối; huỷ đơn, hoàn xuất và bỏ nhận trừ ngược đúng cột đã ghi, lý do lạ vào cột Khác chứ không mất | `packages/retail-kernel/src/bao-cao-ton.ts#ledgerLine` |
| R02 | Thẻ kho liệt kê từng chuyển động cũ tới mới, luỹ kế từ tồn đầu tới đúng số dư; mở được chứng từ gốc của dòng khi chứng từ đó đã ghi vào kho đang xem | `packages/retail-kernel/src/bao-cao-ton.ts#runningStock` · `apps/api/src/ton-kho/chung-tu.ts#chungTuAction` |
| R03 | Ngày của chuyển động tính theo giờ Việt Nam; kỳ bỏ trống là hôm nay; từ ngày sau đến ngày thì báo lỗi, không tự đảo | `apps/api/src/ton-kho/nap.ts#tongTheoKy` · `apps/api/src/ton-kho/bao-cao.ts` |
| R04 | Báo cáo tồn có mọi mã còn tồn khác 0 hoặc đang trên đường tới kho, kể cả mã đã ngừng dùng; phần đang đi là số xuất trừ số đã nhận còn hiệu lực | `apps/api/src/ton-kho/nap.ts#tonHienTai` |
| R05 | Tồn đọc theo ĐVT tỉ lệ lớn nhất kèm phần lẻ theo ĐVT nhỏ nhất, số âm giữ dấu; số lượng không qua số thực | `packages/retail-kernel/src/bao-cao-ton.ts#saleQty` · `packages/retail-kernel/src/bao-cao-ton.ts#stockUnitOf` |
| R06 | Phạm vi là các kho có quầy của chi nhánh, tách dòng theo kho; kho tổng không gắn quầy chỉ người không bị giới hạn chi nhánh xem được; báo cáo không mang giá vốn | `apps/api/src/ton-kho/nap.ts#phamVi` |
| R07 | Hàng có ghi trong kỳ mà các cột bù trừ về 0 vẫn nằm trong danh sách kiểm đặc biệt | `packages/retail-kernel/src/bao-cao-ton.ts#movedSummary` · `apps/api/src/ton-kho/bao-cao.ts#phatSinhAction` |
| R08 | Dòng báo cáo tồn mang mã phụ đang dùng và tên nhóm hàng của danh mục; mã chưa có thì để trống, không loại khỏi báo cáo | `apps/api/src/ton-kho/nap.ts#tenHang` |
| R09 | Danh sách kiểm đặc biệt lấy lại cả tồn lẫn mã phát sinh ngay lúc bấm; lấy không được thì không xuất tệp và màn nói rõ đang hiện số cũ | `apps/web/src/view/stock/ReportTab.tsx` · `apps/web/src/controller/useFresh.ts` |
| R10 | Ô tìm mã: Enter tới trước kết quả (máy quét) thì chờ kết quả của đúng chữ đó, không lấy dòng của lần gõ trước | `apps/web/src/view/stock/Finder.tsx` |
| R11 | Tệp Excel gồm đúng các dòng đang lọc; mã giữ số 0 đầu, chữ không thành thẻ HTML hay công thức, ô số mang giá trị gốc | `apps/web/src/model/stock/sheet.ts` · `apps/web/src/model/stock/rows.ts` |
| R12 | Máy bán xem được tồn của các chi nhánh khác cùng vùng: kho bán của từng chi nhánh, ĐVT nhỏ nhất, còn hàng đứng trước, chỉ số lượng, không giá; chi nhánh chưa khai vùng thì không thấy ai; chỉ người đứng được quầy của chi nhánh mới xem | `apps/api/src/ton-kho/cung-vung.ts#tonCungVungAction` · `db/migrations/0265_kiot_vung_ban.sql` |

## Ghi công

- gh:Thuy2k, gh:H-Joyy — làm ra luật trong hoanganh8389/open-pos@104b3075

## Lịch sử

- 2026-12-27: 0.3.0, thêm R12 (L4-TON-VUNG), từ hoanganh8389/open-pos@104b3075:react/src/features/stock/StockOthersDialog.tsx.
- 2026-12-27: L4-MAN-TON thêm R08 tới R11 cùng ba màn React; R01, R02, R06 có thêm bài kiểm trên màn.
- 2026-12-27: đọc lại sau L4-XUAT-DC: phiếu xuất điều chỉnh có cột riêng Xuất ĐC (trước đây luôn 0), luật R01 giữ nguyên.
- 2026-12-27: hồi cứu (origin retrospective) từ hoanganh8389/open-pos@104b3075; không tính là bằng chứng native (UIU-05b).

## Kiểm chứng

| Quy tắc | Vai | Tệp | Ca |
|---|---|---|---|
| R01 | positive | `apps/api/test/ton-kho-bao-cao.test.ts` | sổ kho hôm nay: tồn đầu, từng cột, tồn cuối; phiếu huỷ trừ lại cột xuất nội bộ, không thành nhập |
| R01 | negative | `packages/retail-kernel/test/bao-cao-ton.test.ts` | mỗi lý do vào đúng cột; huỷ đơn, hoàn chuyển trừ ngược cột đã ghi; tồn đầu + các cột = tồn cuối |
| R01 | positive | `packages/retail-kernel/test/xuat-dieu-chinh.test.ts` | sổ kho: phiếu vào cột Xuất ĐC, huỷ phiếu trừ lại đúng cột đó, không lẫn với kiểm kê |
| R02 | positive | `apps/api/test/ton-kho-bao-cao.test.ts` | thẻ kho: từng lần ghi có số phiếu, luỹ kế tới tồn cuối, tồn đầu cuối từng kho khớp sổ kho và số dư |
| R02 | negative | `apps/api/test/ton-kho-bao-cao.test.ts` | chứng từ gốc của dòng thẻ kho: đơn bán, phiếu trả, phiếu chuyển, kiểm kê; phiếu không ghi vào kho đang xem ⇒ 404 |
| R03 | positive | `apps/api/test/ton-kho-bao-cao.test.ts` | chuyển động 23:30 và 00:30 giờ Việt Nam thuộc hai ngày |
| R03 | negative | `apps/api/test/ton-kho-bao-cao.test.ts` | kỳ trong quá khứ chỉ thấy tồn lúc đó; kỳ gồm ngày nhập đầu thì tồn đầu 0; ngày ngược, ngày không có ⇒ 400 |
| R04 | positive | `apps/api/test/ton-kho-bao-cao.test.ts` | hàng đang về mà kho chưa có tồn vẫn có dòng; bán hết thì hết dòng |
| R04 | negative | `apps/api/test/ton-kho-bao-cao.test.ts` | mặt hàng đã ngừng dùng mà còn tồn vẫn nằm trong báo cáo, sổ kho, thẻ kho |
| R05 | positive | `packages/retail-kernel/test/bao-cao-ton.test.ts` | ĐVT đọc tồn = tỉ lệ lớn nhất; giá suy từ thùng làm tròn đồng |
| R05 | negative | `packages/retail-kernel/test/bao-cao-ton.test.ts` | SL theo ĐVT bán: đủ thùng, lẻ, âm, chỉ ĐVT nhỏ nhất (golden open-pos) |
| R06 | positive | `apps/api/test/ton-kho-bao-cao.test.ts` | báo cáo tồn: mỗi mã × kho một dòng, kho của quầy trước; đang về, giá theo ĐVT nhỏ nhất, quy ra thùng; không số vốn |
| R06 | negative | `apps/api/test/ton-kho-bao-cao.test.ts` | kho tổng chỉ người không giới hạn chi nhánh; chi nhánh khác, không quyền ⇒ 403; nhiều chi nhánh phải chọn; cửa hàng khác không thấy |
| R07 | positive | `apps/api/test/ton-kho-bao-cao.test.ts` | phát sinh: chỉ mã có ghi trong kỳ, kèm tóm tắt |
| R07 | negative | `packages/retail-kernel/test/bao-cao-ton.test.ts` | tóm tắt phát sinh: chỉ cột khác 0; ghi rồi bù trừ hết vẫn báo đã qua tay |
| R08 | positive | `apps/api/test/ton-kho-bao-cao.test.ts` | báo cáo tồn kèm mã phụ đang dùng và nhóm hàng của danh mục; mặt hàng chưa có thì để trống |
| R08 | negative | `apps/web/test/stock.test.ts` | nhóm hàng đếm mã chứ không đếm dòng, xếp theo tiếng Việt; chọn nhiều nhóm lấy hợp; mã chưa có nhóm chỉ hiện khi không chọn |
| R09 | positive | `apps/web/e2e/kho.e2e.ts` | kiểm đặc biệt lấy số mới, chỉ mã có phát sinh, tải danh sách kiểm; kiểm tổng lấy tồn mới nhất rồi xuất đủ mã; không có dòng thì báo |
| R09 | negative | `apps/web/e2e/kho.e2e.ts` | kiểm đặc biệt lấy số mới, chỉ mã có phát sinh, tải danh sách kiểm; kiểm tổng lấy tồn mới nhất rồi xuất đủ mã; không có dòng thì báo |
| R10 | negative | `apps/web/e2e/kho.e2e.ts` | thẻ kho: chưa chọn thì nhắc; tìm theo tên hoặc mã; tồn đầu, từng lần ghi, tồn lũy kế khớp tồn cuối; mở phiếu gốc; F5 giữ mã; Excel |
| R11 | positive | `apps/web/e2e/kho.e2e.ts` | sổ kho theo mặt hàng: cột trong kỳ, đổi kỳ, chọn kho, lọc cột, Excel; bấm dòng mở thẻ kho của đúng mã |
| R11 | negative | `apps/web/test/stock.test.ts` | mã giữ số 0 đầu, tên hàng không thành thẻ HTML hay công thức, ô số mang giá trị gốc |
| R01 | positive | `apps/web/e2e/kho.e2e.ts` | sổ kho theo mặt hàng: cột trong kỳ, đổi kỳ, chọn kho, lọc cột, Excel; bấm dòng mở thẻ kho của đúng mã |
| R02 | positive | `apps/web/e2e/kho.e2e.ts` | thẻ kho: chưa chọn thì nhắc; tìm theo tên hoặc mã; tồn đầu, từng lần ghi, tồn lũy kế khớp tồn cuối; mở phiếu gốc; F5 giữ mã; Excel |
| R06 | positive | `apps/web/e2e/kho.e2e.ts` | báo cáo tồn: chọn chi nhánh một lần, mỗi mã một dòng theo kho với đủ cột; lọc cột, chọn kho, chọn nhóm hàng; tổng và số mặt hàng theo phần đang hiện |
| R12 | positive | `apps/api/test/ton-cung-vung.test.ts` | chỉ chi nhánh khác cùng vùng, kho bán của từng chi nhánh, còn hàng đứng trước; hết hàng vẫn hiện 0; người của một chi nhánh vẫn xem được; không có giá |
| R12 | negative | `apps/api/test/ton-cung-vung.test.ts` | quầy của chi nhánh khác, thiếu quyền 403; quầy lạ 404; thu ngân không khai được vùng; cửa hàng khác không thấy |
| R12 | positive | `apps/web/e2e/ton-cung-vung.e2e.ts` | bấm số tồn mở hộp cửa hàng cùng vùng: chưa khai vùng thì nói rõ; có vùng thì còn hàng đứng trước, không giá; lỗi mạng thử lại được; đóng thì con trỏ về nút |
| R12 | positive | `apps/web/e2e/ton-gio.e2e.ts` | giỏ hàng: bấm số tồn mở hộp Tồn cửa hàng cùng vùng theo ĐVT nhỏ nhất, còn hàng đứng trước, không giá vốn; đóng thì về nút, giỏ giữ nguyên |

## Nguồn

- `packages/retail-kernel/src/bao-cao-ton.ts`
- `apps/api/src/ton-kho/chung-tu.ts`
- `apps/api/src/ton-kho/nap.ts`
- `apps/api/src/ton-kho/bao-cao.ts`
- `apps/web/src/model/stock/rows.ts`
- `apps/web/src/view/stock/ReportTab.tsx`
- Màn: `hoanganh8389/open-pos@104b3075:react/src/features/khoTonXuat/StockReportPage.tsx`, `StockLedgerPage.tsx`, `StockCardPage.tsx`, `khoRows.ts` cùng thư mục
- Nguồn luật: `hoanganh8389/open-pos@104b3075:functions/class-tgs-pos-bctk-sales-service.php` (ledger, moved_skus, stock_card, doc_detail), `hoanganh8389/open-pos@104b3075:react/src/api/khoKetoan.ts`, `hoanganh8389/open-pos@104b3075:react/src/api/khoTheoKho.ts`
- `apps/api/src/ton-kho/cung-vung.ts`
- `apps/web/src/view/stock/StockElsewhere.tsx`

## Khác hệ cũ

- OpenPOS đọc tồn từ `local_ledger` cộng chuyển kho toàn chuỗi; Kiot chỉ đọc `kiot_stock_move` và `kiot_stock_balance`, nên huỷ đơn và hoàn xuất trừ ngược cột thay vì hiện thành nhập.
- Màn React mới của OpenPOS đã bỏ cột hàng đang đi; Kiot giữ vì tồn chuyển kho cần nó.
- Kho dùng chung cho hai chi nhánh hiện nguyên tồn ở cả hai báo cáo; không chia theo chi nhánh.
- Kiểm đặc biệt của OpenPOS đánh dấu theo mã nên mã có phát sinh ở một kho thì hiện ở mọi kho; Kiot đánh dấu theo từng kho.
- Tệp Excel là bảng HTML đuôi .xls, không phải .xlsx.
- Chưa có: lô và hạn dùng trên báo cáo. Cột Nhập và Xuất trả luôn 0 vì Kiot chưa có chứng từ sinh ra chúng.
- Tồn cửa hàng cùng vùng: OpenPOS lấy vùng từ cấp cha của danh mục chi nhánh bên Kế toán và có công tắc bật; Kiot khai vùng ở màn Vùng bán, chưa khai là tắt.
