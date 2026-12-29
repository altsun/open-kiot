# Sổ nợ port OpenPOS → Open-Kiot

<!-- [2026-12-29 08:41 PM Johnny Chu - Chu Hoàng Anh] NO-PORT-POS -->

Chủ dự án tạm dừng port, 29/12/2026. Đã xong **1.183 / 1.281** chức năng, còn nợ **98**. Mỗi mục chỉ rời sổ khi [bảng điểm](../nghiem-thu/POS-PARITY.md) tính là đạt. Cách làm tiếp, thứ tự gộp và lưu ý khi cài: [TAM-DUNG-2026-12-28](TAM-DUNG-2026-12-28.md).

| Khoản nợ | Số mục | Trả được khi |
|---|---:|---|
| A. Bán khi mất mạng | 43 | gộp tám PR #305–#312 và hai nhánh dở, chạy đủ test và E2E |
| B. Chờ nhà cung cấp thật | 36 | có tài khoản thử của ngân hàng, hoá đơn điện tử, Zalo, tra mã số thuế, bot đơn online |
| C. Chưa xong mã hoặc thiếu ca kiểm | 15 | xong các nhánh TD-1 đến TD-6 |
| D. Thiếu ca trên màn hình | 4 | viết ca E2E |
| **Tổng** | **98** | |

## Nợ kiểm thử và vận hành

| Mã | Nợ | Ảnh hưởng |
|---|---|---|
| NK-1 | Tám PR #305–#312 đã kiểm trên bản gộp thử ngày 29/12/2026, còn lỗi phải sửa: xem [Lỗi phải sửa](#lỗi-phải-sửa-trước-khi-gộp-tám-pr). Kho IndexedDB chưa thử với máy chủ thật | Chưa được gộp |
| NK-2 | Phần nối Kế toán mới chạy với Kế toán giả lập | Phải thử với Open Kế toán thật trước khi dùng ở cửa hàng |
| NK-3 | CI trên GitHub không khởi động được vì khoá thanh toán | Mọi kiểm tra đang chạy trên máy |
| NK-4 | Ca E2E `duong-cu` từng hỏng một lượt khi máy đứng 42 giây, lượt sau đạt, chưa sửa | Có thể đỏ lại trên máy nặng |
| NK-5 | Đột biến phía máy chủ của phần bán khi mất mạng chưa chạy | Chưa biết ca kiểm có bắt đủ lỗi không |
| NK-6 | 155 chức năng đã có test nhưng chưa gắn sợi Silk | Chưa truy được luật nghiệp vụ từ bảng điểm |
| NK-7 | Kiot còn ở lõi 0.9.17 | Nâng khi `open-backend` phát hành bản mới, trước khi trả các khoản khác |
| NK-8 | Đơn chờ QR có trả một phần tiền mặt: sổ quỹ tính tiền ngay, ca bán chỉ tính khi đơn xong | Lỗi có từ trước, chưa sửa; hai số lệch nhau trong lúc chờ |
| NK-9 | Tám lý do xuất kho (CPMAR, XTA, XTA1.2, XTA_64113, XTA_642, XDT_642, XHH03, XDC) chưa có mục đích xuất bên Kế toán | Chủ dự án chốt nhập tay bên Kế toán; Kiot chặn |

## Lỗi phải sửa trước khi gộp tám PR

<!-- [2026-12-29 11:06 PM Johnny Chu - Chu Hoàng Anh] KIEM-MAT-MANG -->

Tìm ra khi đọc mã trên bản gộp thử vào main `dce994a7`, chưa chạy tái hiện (trừ MM-1). MM-2 đến MM-6 chỉ xảy ra khi cửa hàng bật bán khi mất mạng; công tắc mặc định tắt. Chi tiết và hướng sửa ở bình luận từng PR.

| Mã | Mức | PR | Lỗi |
|---|---|---|---|
| MM-1 | Chặn gộp | #308 | Ca `khuyen-mai-hang.test.ts:28` còn so theo dữ liệu báo giá cũ nên đỏ. Sửa kỳ vọng thì đạt |
| MM-2 | Nặng | #310 | Đơn lệch giá có một dòng được hai chương trình giảm luôn bị từ chối, dù tiền đã thu |
| MM-3 | Nặng | #310, #311 | Đơn lập sau khi chốt ca, trước khi mở ca mới, không thuộc ca nào và quản lý không được báo |
| MM-4 | Vừa | #307 | Một đơn luôn lỗi chặn mọi đơn sau của quầy |
| MM-5 | Vừa | #310, #312 | Đơn đã ghi nhưng mất trả lời: số trên phiếu tạm khách cầm không tra ra đơn |
| MM-6 | Vừa | #312 | Máy đổi sang quầy khác thì đơn chờ của quầy cũ không được gửi và không có cảnh báo |
| MM-7 | Chưa rõ | chưa rõ | Một lượt E2E `doi-hang-duyet:38` trên bản gộp thử: quét hai lần mà tổng tiền vẫn 0 sau 30 giây. Lặp 8 lượt mỗi bên đều đạt. Nếu là lỗi thật thì cửa hàng không bật công tắc cũng gặp |

- **Có thể gộp trước:** #305, #306, và #308 sau khi sửa MM-1. Chạy migration 0286–0289 lúc API Kiot đã dừng.
- **Test trên bản gộp thử:** API 1.115 / 1.117 (hai ca đỏ là MM-1), không cần CSDL 1.016 / 1.016, E2E 340 / 347 trong một lượt đủ. Bảy ca E2E đỏ do hết giờ chờ khi máy tải nặng; chạy riêng thì 5 ca đạt, 2 ca lúc đạt lúc đỏ ở cả main. Chưa có lượt xanh trọn bộ.
- **Còn thiếu:** E2E bán lúc mất mạng trên trình duyệt thật; ca chứng minh tải lại trang còn giữ hàng đợi.
- **Chờ chủ dự án quyết:** quản lý có được tự duyệt đơn mất mạng do chính mình bán không. Mã ở #311 đang cho phép.

## A. Bán khi mất mạng (43)

Thứ tự gộp: #305 → #308 → #306 → #310 → #311 → #307 → #309 → #312. Có PR chưa có nghĩa là mục đã đạt: đối chiếu từng mục sau khi gộp.

| Mục | Khu vực | Chức năng của OpenPOS |
|---|---|---|
| POS-UIA-105 | Bán hàng | Hiện dải cảnh báo mất kết nối máy chủ / đang bán theo danh mục lưu trên máy (kèm giờ đồng bộ cuối) |
| POS-UIA-112 | Bán dự phòng | Bấm "Bán dự phòng" để chuyển đơn đang chờ sang bán dự phòng |
| POS-UIA-113 | Khuyến mại | Hiện ghi chú khuyến mại theo kết quả lưu lúc mất mạng |
| POS-UIA-190 | Bán hàng | Gõ SKU / barcode / tên để tìm trong danh mục trên máy (không dấu) |
| POS-UIA-202 | Bán hàng | Khoá ô tìm khi danh mục đang tải ("Đang tải danh mục…"); hiện lỗi danh mục |
| POS-UIA-213 | Khách hàng | Mất mạng / bán dự phòng: ghi khách theo SĐT (tên không bắt buộc), kế toán khớp khách và tích điểm khi gửi bù |
| POS-UIA-226 | Thanh toán | Sau khi chốt: làm trống hoá đơn (id mới), bỏ số phiếu đã dùng, bù số mới, tải lại tồn / hạn mức / điểm / đơn online |
| POS-UIA-233 | Thanh toán | Lỗi chưa rõ nhiều lần liên tiếp: tự chuyển chế độ dự phòng, gợi ý "Bán dự phòng" |
| POS-UIA-236 | Thanh toán | Chế độ dự phòng: chặn đổi / hoàn hàng, QR, ghi nợ, ship thu hộ, voucher, đổi điểm |
| POS-UIA-267 | Thanh toán | Ghi rõ đơn bán dự phòng / đơn trả lại từ lần gửi trước / số lần gửi lại không tạo trùng |
| POS-UIA-277 | Danh mục | Dùng danh mục lưu trên máy ngay khi mở màn, tải lại khi bootstrap báo phiên bản mới |
| POS-UIA-278 | Danh mục | Đang bán theo bản cũ vì không tải được: thử tải lại mỗi 60 giây |
| POS-UIA-279 | Danh mục | Bản lưu thiếu ô Biến thể / Gửi thuế (bản cũ) thì tải lại dù cùng phiên bản |
| POS-UIA-280 | Danh mục | Ghi giờ đồng bộ khi máy chủ xác nhận bản lưu còn đúng phiên bản |
| POS-UIA-307 | Bán dự phòng | Tự bật chế độ dự phòng khi API kế toán lỗi chưa rõ 3 lần liên tiếp |
| POS-UIA-308 | Bán dự phòng | Hiện dải "Đang bán chế độ dự phòng" / "Còn đơn dự phòng chưa gửi" kèm số đơn chờ gửi |
| POS-UIA-309 | Bán dự phòng | Hiện số phiếu dự trữ còn lại (≤ 10 thì ghi "sắp hết") |
| POS-UIA-310 | Bán dự phòng | Bấm "Gửi lại ngay" để gửi bù đơn dự phòng lên kế toán |
| POS-UIA-311 | Bán dự phòng | Bấm "Tắt dự phòng" (khi không còn đơn chờ) |
| POS-UIA-312 | Bán dự phòng | Bấm "Bật dự phòng" bật tay (ghi "(bật tay)") |
| POS-UIA-313 | Bán dự phòng | Tự gửi bù hàng đợi mỗi 20 giây; báo số đơn đã gửi, còn lại, số đơn chờ quản lý duyệt kèm lý do |
| POS-UIA-314 | Bán dự phòng | Tự thử nối lại máy chủ mỗi 15 giây và khi trình duyệt báo có mạng (dự phòng tự bật, không còn đơn chờ) |
| POS-UIA-315 | Bán dự phòng | Tắt dự phòng thì tính lại khuyến mại bằng Core (bỏ kết quả lưu lúc mất mạng) |
| POS-UIA-316 | Bán dự phòng | Hết phiên khi gửi bù (401): dừng và báo "tải lại trang (F5)" |
| POS-UIA-317 | Bán dự phòng | Gửi bù gặp mã đơn đã có (ORDER_ID_REUSED / IDEMPOTENCY_MISMATCH): tra đơn, có rồi thì coi như đã gửi |
| POS-UIA-318 | Bán dự phòng | Gửi bù dừng khi kế toán vẫn lỗi; đơn bị từ chối hẳn giữ lại để xử lý tay (đếm số lần thử) |
| POS-UIA-319 | Bán dự phòng | Bán dự phòng: dựng đơn tạm trên máy từ đơn đã gửi (đóng băng giá, SL, giảm, quà), tách bill Z, tính tiền thối |
| POS-UIA-320 | Bán dự phòng | Ghi đơn dự phòng vào hàng đợi trên máy (IndexedDB) và về WP (sổ tạm) |
| POS-UIA-321 | Bán dự phòng | Báo hết số phiếu dự trữ (bill in mã tạm DP…) hoặc còn ≤ 10 số |
| POS-UIA-322 | Bán dự phòng | Giữ sẵn dải 50 số phiếu thật trên máy, còn dưới 20 thì xin thêm (kiểm mỗi 2 phút khi có mạng + ca mở) |
| POS-UIA-323 | Bán dự phòng | Lưu thông tin ca bán (bootstrap) xuống máy; F5 lúc mất mạng dùng bản cùng cửa hàng, cùng ngày và bật thẳng dự phòng |
| POS-UIA-324 | Bán dự phòng | Đơn dự phòng chưa gửi: chặn chốt ca, ghép số đơn / tổng tiền vào ghi chú ca (≤ 500 ký tự) |
| POS-UIA-434 | Khuyến mại | Tải hạn mức số lượng quà / hàng được giảm của chương trình, 3 phút một lần; mất mạng dùng số đã lưu |
| POS-UIA-437 | Khuyến mại | Mất mạng: dùng kết quả khuyến mãi đã lưu của đúng giỏ (cùng ngày, ≤ 60 phút, chương trình còn cùng bản); không có thì bán giá thường không quà |
| POS-UIA-438 | Khuyến mại | Tải bản chiếu chính sách bán của cửa hàng khi mở màn bán và 10 phút một lần |
| POS-UIA-439 | Khuyến mại | Hiện câu trên giỏ khi khuyến mại không do Core tính ngay (kết quả lưu lúc HH:MM / chưa tính được) |
| POS-UIB-079 | Ca bán | Chặn chốt khi máy còn đơn bán lúc mất mạng chưa gửi về kế toán: hiện số đơn + tổng tiền, bắt gửi bù hoặc ghi lý do |
| POS-UIB-080 | Ca bán | Gửi bù ngay các đơn mất mạng rồi tải lại số liệu ca |
| POS-SRV-036 | Bán hàng | Nhận đơn bán dự phòng khi API kế toán chết (ghi ngay vào sổ shop) |
| POS-SRV-037 | Bán hàng | Liệt kê đơn dự phòng chưa được bản sao chính thức ghi đè |
| POS-RULE-107 | Khuyến mại | Chương trình bị kẹp hạn mức mà không còn dòng nào thì coi như không áp (bỏ khỏi policyRefs); mất mạng kẹp theo số lưu gần nhất |
| POS-RULE-142 | Đánh số | Id đơn do máy bán sinh: UUID v7 (48 bit thời gian ms + ngẫu nhiên), sắp theo thời gian |
| POS-RULE-148 | Đánh số | Dải số phiếu giữ sẵn trên máy: còn dưới 20 thì xin cho đủ 50; dải hết hạn thì bỏ; gộp dải bỏ trùng, giữ hạn sớm hơn; hết dải mới dùng mã DP… |

## B. Chờ nhà cung cấp thật (36)

Phần lớn đã có mã và test với bản giả lập. Riêng việc gửi thật vào Zalo chưa có mã.

| Mục | Khu vực | Chức năng của OpenPOS |
|---|---|---|
| POS-UIA-296 | Giao dịch thanh toán | Bấm "Chi tiết" mở giao dịch trên cổng merchant VietinBank (tab mới) |
| POS-UIA-361 | Đơn online | Nhắn khách qua bot theo mẫu: Đang chuẩn bị hàng, Gọi khách chưa được, Hết một mặt hàng (nhập tên hàng), Giao trễ |
| POS-UIB-027 | Đơn hàng | Gửi / xem hoá đơn điện tử của đơn (SaleTaxButtons) chỉ khi đơn Hoàn tất |
| POS-UIB-046 | Trả hàng | Gửi / xem hoá đơn điều chỉnh cho phiếu hoàn (ReturnTaxButtons), ẩn khi invoiceHold |
| POS-UIB-175 | Hoá đơn điện tử | Xem nhanh PDF hoá đơn bán / PDF điều chỉnh ngay trong hộp, tải PDF |
| POS-UIB-176 | Hoá đơn điện tử | Gửi email hoá đơn tới một hoặc nhiều email qua portal Viettel (thêm/bỏ ô email) |
| POS-UIB-179 | Hoá đơn điện tử | Tra số Viettel theo mã giao dịch cũ (không tạo HĐ mới); tra hụt mà máy chủ cho nhập tay thì nhập số HĐ |
| POS-UIB-180 | Hoá đơn điện tử | Tra Viettel đền bù: nhập số HĐ đã lập bù, máy tra trên Viettel rồi gắn vào đơn (không gửi lại) |
| POS-UIB-183 | Hoá đơn điện tử | Gửi lại: xem hai bill (bill gửi thuế / bill Z) và người mua, tra MST khoá Tên công ty / Địa chỉ |
| POS-UIB-185 | Hoá đơn điện tử | Gửi lại: lưu cờ nguy cơ cho mọi dòng rồi gửi lại kèm dòng bị loại + người mua; đã có số thì chỉ gửi lại CQT |
| POS-UIB-188 | Hoá đơn điện tử | Nút thuế của đơn bán theo trạng thái: Đã lên thuế · số / Gửi lại CQT · số / PDF / Gửi lại hoá đơn / Hoá đơn điện tử |
| POS-UIB-189 | Hoá đơn điện tử | Nút thuế phiếu hoàn: Chưa đồng bộ thuế / Đơn gốc chưa xuất HĐ / Chưa có phiếu điều chỉnh / Chờ HĐ đơn gốc / Không cần điều chỉnh / Gửi điều chỉnh / Đã lên thuế + PDF |
| POS-UIB-192 | Hoá đơn điện tử | Tra MST: nút Tra cứu + tự tra khi rời ô, có bộ nhớ đệm; tự điền và khoá Tên công ty / Địa chỉ; mã 12 số (CCCD) không tra |
| POS-UIB-198 | Hoá đơn điện tử | Đơn không còn dòng phải khai (toàn bill Z / bỏ hết): in bill, báo Zalo no_tax, không phát hành |
| POS-UIB-201 | Hoá đơn điện tử | Phát hành Viettel + gửi CQT (khoá theo phiếu); lần trước dở dang thì gửi lại kèm đúng dòng đã bỏ |
| POS-UIB-202 | Hoá đơn điện tử | Tự gửi email PDF hoá đơn sau khi phát hành (email trống bỏ qua) |
| POS-UIB-203 | Hoá đơn điện tử | CQT từ chối người mua / MST: mở lại form còn nguyên dữ liệu kèm câu báo để sửa |
| POS-UIB-204 | Hoá đơn điện tử | Báo bill vào nhóm Zalo kế toán (sent / no_tax), không chặn in bill |
| POS-SRV-019 | Hoá đơn điện tử | Xem PDF hoá đơn của phiếu bán |
| POS-SRV-020 | Hoá đơn điện tử | Gửi hoá đơn qua email cho một địa chỉ |
| POS-SRV-021 | Hoá đơn điện tử | Gửi hoá đơn qua cổng email nhiều địa chỉ |
| POS-SRV-022 | Hoá đơn điện tử | Phát hành hoá đơn từ phiếu bán (kèm người mua, loại dòng, ép dưới 24 tháng) |
| POS-SRV-023 | Hoá đơn điện tử | Gửi lại phát hành hoá đơn bị lỗi |
| POS-SRV-024 | Hoá đơn điện tử | Gửi lại hoá đơn (sửa người mua / dòng loại trừ) |
| POS-SRV-026 | Hoá đơn điện tử | Khôi phục số hoá đơn (nhập tay / bù) |
| POS-SRV-032 | Hoá đơn điện tử | Xem PDF hoá đơn điều chỉnh của phiếu hoàn |
| POS-SRV-034 | Hoá đơn điện tử | Xác nhận phát hành hoá đơn điều chỉnh trong hàng chờ |
| POS-SRV-043 | Thanh toán QR | Liệt kê giao dịch thanh toán VietinBank theo ngày (phân trang) |
| POS-SRV-048 | Thanh toán QR | Xem trạng thái thanh toán QR (kèm kiểm sao kê ngân hàng) |
| POS-SRV-228 | Bán hàng | Báo bill bán đã chốt sang Zalo |
| POS-SRV-233 | Khách hàng | Tra MST → tên công ty, địa chỉ, tình trạng |
| POS-SRV-234 | Khách hàng | Lưu đệm kết quả tra MST do trình duyệt gửi về |
| POS-SRV-235 | Thanh toán QR | Kiểm giao dịch VietinBank cho thanh toán |
| POS-SRV-236 | Thanh toán QR | Liệt kê giao dịch VietinBank (AJAX) |
| POS-SRV-237 | Thanh toán QR | Liệt kê giao dịch VietinBank (AJAX) |
| POS-SRV-383 | Hoá đơn điện tử | Ghi/đọc bảng local_viettel_invoice / tgs_viettel_invoice_return_adjustments — hoá đơn Viettel (của plugin khác, POS đọc) |

## C. Chưa xong mã hoặc thiếu ca kiểm (15)

| Mục | Khu vực | Chức năng của OpenPOS | Nợ ở đâu |
|---|---|---|---|
| POS-UIA-055 | Đầu trang | Hiện logo, tên cửa hàng từ vỏ WP (BOOT.header) | TD-4, nhánh `lane4/menu-quy` |
| POS-UIA-059 | Đầu trang | Hiện mega-menu chia cột (Báo cáo, Quỹ - Ngân hàng) theo số cột vỏ WP gửi | TD-4, nhánh `lane4/menu-quy` |
| POS-UIA-083 | Thanh toán | Thanh toán: chặn khi giỏ trống / đang tải / hoá đơn khoá / đang kiểm tồn (nút xám kèm lý do) | TD-1, nhánh `feat/lane1-soat-cheo-3` |
| POS-UIA-221 | Thanh toán | Ngày bán theo giờ máy (bán 23h30 vẫn là ngày đó), không theo UTC | TD-1, nhánh `feat/lane1-soat-cheo-3` |
| POS-UIA-431 | Khuyến mại | Nhập mã giảm giá: tra voucher đổi điểm trước, không có thì coi là mã khuyến mãi | TD-1, nhánh `feat/lane1-soat-cheo-3` |
| POS-UIB-089 | Quỹ | Ẩn cả nhóm menu Quỹ khi tắt mục tiền; ẩn "Quản lý quỹ" khi công tắc sổ quỹ tắt | TD-4, nhánh `lane4/menu-quy` |
| POS-SRV-302 | Thiết lập | Đăng ký giao diện màn chạm bản 2 (mobile-v2) | TD-5, nhánh `lane4/man-cham` |
| POS-SRV-303 | Thiết lập | Bật / tắt chế độ màn chạm trên máy tính qua tham số URL | TD-5, nhánh `lane4/man-cham` |
| POS-SRV-304 | Thiết lập | Ghi lựa chọn kiểu bày màn bán (Đơn giản / Nhiều thông tin) — hỏi một lần | TD-2, nhánh `feat/lane2-kieu-bay` |
| POS-SRV-339 | Thiết lập | Lưu cấu hình tgs_pos_shop_theme (+ _seen, _meo_seeded) — giao diện màn bán | TD-6, chưa có nhánh |
| POS-SRV-340 | Thiết lập | Lưu cấu hình tgs_pos_mobile_v2 / tgs_pos_touch_on_pc — chế độ màn chạm | TD-5, nhánh `lane4/man-cham` |
| POS-SRV-341 | Thiết lập | Lưu cấu hình tgs_pos_pc_ux_choice (+ _meta) — kiểu bày màn bán đã chọn | TD-2, nhánh `feat/lane2-kieu-bay` |
| POS-SRV-345 | Kết nối kế toán | Lưu cấu hình tgs_pos_branch_code — mã chi nhánh khớp sự kiện kế toán | TD-6, chưa có nhánh |
| POS-SRV-350 | Trả hàng | Lưu cấu hình tgs_pos_return_seq / tgs_pos_return_z_seq / tgs_pos_return_seq_inherit_start — dãy số phiếu hoàn | TD-3, nhánh `feat/lane3-ma-thu-chi` |
| POS-SRV-351 | Bán hàng | Lưu cấu hình tgs_pos_sale_code_seq / tgs_pos_return_code_seq / tgs_pos_receipt_code_seq / tgs_pos_payment_code_seq — dãy số cũ | TD-3, nhánh `feat/lane3-ma-thu-chi` |

## D. Đã có test máy chủ, thiếu ca trên màn hình (4)

| Mục | Khu vực | Chức năng của OpenPOS |
|---|---|---|
| POS-UIA-222 | Thanh toán | Dựng đơn gửi kế toán: khách (id / SĐT+tên / khách lẻ), dòng, khuyến mại, quà, điểm, voucher, ghi chú, tổng, phiên bản |
| POS-UIA-443 | Khuyến mại | Dựng dòng đơn gửi máy chủ từ hoá đơn đã tính khuyến mại (dòng quà về kho quà) |
| POS-UIA-444 | Khuyến mại | Khuyến mại theo lô / hạn dùng (lô hạn gần trước) |
| POS-UIB-182 | Hoá đơn điện tử | Gửi lại: chặn ngay nếu đơn có mã Z (HĐ phát hành không thu hồi được) |
