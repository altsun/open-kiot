# ADR-0013 — Giá gốc trước thuế, thuế theo ngày, khuyến mại và quà gửi đủ nguồn

<!-- [2027-01-01 01:26 PM Johnny Chu - Chu Hoàng Anh] P9-GIA — chủ dự án yêu cầu 01/01/2027: khai từ trước thuế theo chuẩn Open Kế toán, không lấy giá cuối đã gồm thuế làm đơn giá gốc -->
<!-- [2027-01-01 01:29 PM Johnny Chu - Chu Hoàng Anh] P9-GIA — chủ dự án duyệt; chưa ai dùng Kiot nên bỏ bước quy giá cũ -->

| | |
|---|---|
| Trạng thái | **Chấp nhận** — 2027-01-01, chủ dự án duyệt. Bảng hạch toán còn chờ kế toán xác nhận (GIA-Q4). Chưa có mã |
| Thay thế | Phần "giá gồm thuế là giá gốc" ở [ADR-0005](ADR-0005-tham-quyen-danh-muc.md) mục 7 và [ADR-0011](ADR-0011-dong-co-tien.md) mục 2, 4 |
| Nguồn đã đọc | `KT` = open-ketoan@b5884113 · `K` = open-kiot@06ff370c |

## Bối cảnh

Kiot đang lưu giá đã gồm thuế (`K:db/migrations/0203_kiot_gia_thue.sql`). Thuế đổi từ 8% lên 10% thì giá khách trả đứng yên, còn doanh thu tự giảm. Giá và thuế là hai quyết định khác nhau nhưng đang nằm trong một con số.

Open Kế toán hôm nay **mới đạt một phần** chuẩn mong muốn:

| Phần | Kế toán hôm nay | Kiot hôm nay |
|---|---|---|
| Mặt hàng | `item_id` cố định; phân loại thuế **có ngày hiệu lực** (`KT:db/migrations/0065_mat_hang_dinh_danh.sql:73-77`) | Có `item_id` riêng; mã thuế **không** có ngày |
| Mức thuế | 8% có hạn tới 31/12/2026 (`KT:packages/kernel/src/modules/tax-codes/loai-thue-co-dinh.ts:31`) | Năm mã, không có hạn |
| **Giá bán** | **Cũng lưu giá đã gồm thuế** (`KT:db/migrations/0002_goc_danh_muc.sql:806`) | Như vậy |
| Tính tiền ở máy bán | Từ giá gồm thuế (`KT:modules/pos/api/domain/order.ts:51`) | Cùng công thức |
| Ghi sổ | Doanh thu trước thuế, thuế ghi riêng (`KT:packages/kernel/src/modules/posting/rules/sale.rule.ts:10-11`) | Gửi đúng hai số này |
| Nguồn khuyến mại trên dòng | Nhận `policyRef`, `itemId` (`KT:docs/contracts/BIZCITY-LEDGER-INTAKE-v1.md:69`, `:87`) | **Chưa gửi** cả hai |

Vì vậy phải sửa ở Kế toán cùng lúc. Chỉ sửa Kiot thì hai bên giữ hai loại giá.

## Quyết định

1. **Năm lớp, không trộn.** Mỗi lớp có chủ và ngày hiệu lực riêng:

| Lớp | Giữ gì | Chủ khi đã nối | Chủ khi chạy một mình |
|---|---|---|---|
| Mặt hàng | `item_id`, tên, đơn vị, nhóm, loại thuế theo ngày | Kế toán | Kiot, cùng khuôn |
| Giá | **Giá trước thuế** theo bảng giá, đơn vị, ngày | Kế toán | Kiot, cùng khuôn |
| Thuế | Mức theo loại thuế và ngày | Kế toán | Bộ mức đi kèm phần mềm, có hạn |
| Khuyến mại, voucher, điểm, quà | Chương trình có phiên bản, nguồn quà | Theo ma trận ở [P9, trang 21](../phases/P9-QUAN-TRI-CUA-HANG/21-DINH-DANH-VA-THAM-QUYEN.md) | Kiot |
| Dòng đơn đã bán | Ảnh chụp mọi số lúc bán, không tính lại | Kiot | Kiot |

2. **Giá trước thuế là số gốc; giá khách trả là số tính ra.** Giá khách trả = giá trước thuế × (1 + mức thuế tại ngày bán), rồi làm tròn theo luật của bảng giá. Quầy, tem và bill vẫn hiện giá đã gồm thuế cho khách.
3. **Giá niêm yết là một bản phát hành**, lưu kèm giá trước thuế, mức thuế và luật làm tròn đã dùng. Thuế đổi thì hệ thống lập bản mới để người có quyền xem và duyệt; không đổi giá trên kệ trong im lặng.
4. **Không có giá trị mặc định ngầm.** Nhập giá hoặc tệp phải nói rõ "trước thuế" hay "đã gồm thuế". Người dùng được gõ giá đã gồm thuế; phần mềm quy về trước thuế và lưu cả hai.
5. **Giữ 6 số lẻ cho giá trước thuế.** Thử quy đổi 45.360 tổ hợp giá, thuế, số lượng tới 5.000: 6 số lẻ không lệch đồng nào; 4 số lẻ bắt đầu lệch 1 đồng ở dòng 1.000 đơn vị.
6. **Làm tròn từng dòng như cũ** (ADR-0011 mục 3). Tổng khách trả bằng tổng các dòng; thuế là phần chênh.
7. **Trả hàng theo ảnh chụp của đơn gốc**, cả giá lẫn mức thuế.
8. **Kiot không chọn tài khoản.** Kiot gửi sự việc và nguồn: `itemId`, mã và phiên bản chương trình, loại giảm, nguồn quà, hình thức thu. Kế toán định khoản.

## Hạch toán theo từng trường hợp

Cột "Kế toán hôm nay" là đọc mã và tài liệu, chưa chạy. Cột "Cần" chờ kế toán xác nhận.

| Trường hợp | Kế toán hôm nay | Cần ở Kiot |
|---|---|---|
| Bán thường | Nợ phải thu / Có doanh thu (trước thuế); Nợ phải thu / Có thuế đầu ra; Nợ giá vốn / Có kho | Đã đủ số, thêm `itemId` |
| Giảm giá theo chương trình | Trừ trong tiền hàng; có thể tách tài khoản chiết khấu trên dòng | Gửi `policyRef` và tiền giảm **trước thuế** |
| Quà tặng | Cờ quà; giá vốn vào chi phí khuyến mại theo quy tắc. Chính sách quà: giá bán 0 **không** tự suy ra giá vốn 0 hay thuế 0 (`KT:docs/rules/RULE-COMBO.md`, R-COMBO-6, 9) | Gửi nguồn quà và chương trình; không tự quyết thuế |
| Voucher của hãng | Là hình thức thu, hãng trả lại | Đang làm vậy |
| Voucher của cửa hàng | Chia vào dòng như giảm giá | Gửi rõ loại để không lẫn với voucher hãng |
| Đổi điểm | Đang coi như giảm giá. Thiết kế ghi doanh thu chờ phân bổ (3387) đã soạn, **chưa thấy mã** (`KT:docs/nghiem-thu/ban-hang/NT-BH-091-hach-toan-diem-3387.md`) | Chờ Kế toán chốt |
| Hàng không lên hoá đơn | Cả tiền vào doanh thu, không tách thuế | Đang làm vậy; kế toán cần xem lại khi đổi giá gốc |

## Thứ tự làm

| # | Nơi | Việc | Xong khi |
|---|---|---|---|
| KT-MOI-E-1 | open-ketoan | Bảng giá có loại giá, giá trước thuế, ngày hiệu lực, bản niêm yết; đường phát giá trả cả hai số | Máy bán cũ vẫn nhận đúng giá đang dùng |
| KT-MOI-E-2 | open-ketoan | Module bán và bảng giá tự động tính từ giá trước thuế | Bộ mẫu chung cho cùng kết quả từng đồng |
| GIA-1 | Kiot | Mức thuế có ngày; thêm cột giá trước thuế, chưa dùng để bán | Số bán không đổi |
| GIA-2 | Kiot | Dữ liệu mẫu và bộ thử khai lại từ giá trước thuế. Kiot chưa ai dùng nên **không** có bước quy giá cũ | Không còn dữ liệu mẫu nào ghi giá gồm thuế làm giá gốc |
| GIA-3 | Kiot | Máy tính tiền, khuyến mại, gói bán mất mạng dùng giá gốc mới | Bộ mẫu chung với KT-MOI-E-2 đạt |
| GIA-4 | Kiot | Gửi `itemId`, `policyRef`, nguồn quà, tiền giảm trước thuế | Kế toán thật nhận đủ |
| GIA-5 | Kiot | Màn giá, nhập tệp, duyệt giá niêm yết; gỡ đường ghi giá cũ | Không còn nơi nào ghi giá không rõ loại |

GIA-1 và GIA-2 không chờ Kế toán. Từ GIA-3 phải chốt công thức chung trước.

**Chuyển đổi:** Kiot chưa có cửa hàng dùng thật (chủ dự án, 01/01/2027), nên đổi thẳng, không giữ hai kiểu giá song song. Kế toán và máy bán cũ thì có thể đang dùng: KT-MOI-E-1 vẫn phải giữ đường giá cũ. Cửa hàng chuyển từ hệ cũ sang sau này quy giá lúc nạp, theo mức thuế đang áp khi giá được lập.

## Hệ quả

- Lon đang bán 430.000 đồng gồm 8% có giá gốc 398.148,148148. Sang 10%, giá tính ra là **437.963**, làm tròn 500 thành **438.000**. Nghĩa là theo mô hình này, giá khách trả tăng khoảng 1,85% trừ khi cửa hàng chủ động hạ giá gốc.
- Chạm khoảng 34 tệp mã và migration của Kiot, cả phần bán mất mạng. Làm xong trước khi có cửa hàng đầu tiên dùng thật thì rẻ nhất.
- Đổi công thức ở cả hai repo; lệch nhau thì chứng từ báo sai thuế dòng (`IN-SUM-003`).

## Câu hỏi

| Mã | Câu hỏi | Đề xuất | Chặn |
|---|---|---|---|
| GIA-Q1 | Duyệt mô hình giá gốc trước thuế cho cả Kiot và Kế toán? | **Đã duyệt 01/01/2027** | — |
| GIA-Q2 | Thuế lên 10% thì giá trên kệ tăng theo hay giữ? | **Đã duyệt 01/01/2027:** lập bảng giá mới để cửa hàng duyệt từng nhóm hàng | — |
| GIA-Q3 | Làm tròn giá niêm yết tới bao nhiêu? | 500 đồng, như bảng giá tự động của Kế toán | GIA-3 |
| GIA-Q4 | Kế toán xác nhận bảng hạch toán ở trên: quà, voucher cửa hàng, điểm, hàng không lên hoá đơn | Kế toán duyệt từng dòng | GIA-4 |
