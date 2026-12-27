# Bảng điểm Open Kiot so với OpenPOS

<!-- tệp sinh bằng node tools/diem-pos.mjs --write — không sửa tay -->

Mốc 100%: kiểm kê OpenPOS `hoanganh8389/open-pos@104b3075` — 1351 chức năng nhỏ nhất (A: giao diện bán hàng, B: giao diện quản lý, C: máy chủ (REST, AJAX, hook, bảng), D: luật nghiệp vụ). Lượt máy mới nhất: `20261227T044410136Z-b7b6dd71242f038b`.

Cột: **Có test** = test Kiot ghi trong ánh xạ có thật · **Đã chạy** = test đó nằm trong lượt PASS mới nhất · **Có Silk** = chức năng đã gắn sợi Silk. DROP chỉ rời mẫu số khi chủ duyệt.

| Nhóm | Chức năng | Có test | % | Đã chạy | % | Có Silk | % |
|---|---:|---:|---:|---:|---:|---:|---:|
| Bán dự phòng | 21 | 0 | 0 | 0 | 0 | 0 | 0 |
| Bán hàng | 64 | 2 | 3.1 | 2 | 3.1 | 1 | 1.6 |
| Báo cáo | 48 | 0 | 0 | 0 | 0 | 0 | 0 |
| Ca & két | 4 | 3 | 75 | 3 | 75 | 3 | 75 |
| Ca bán | 24 | 7 | 29.2 | 7 | 29.2 | 6 | 25 |
| Chuyển kho | 78 | 0 | 0 | 0 | 0 | 0 | 0 |
| Công cụ dev | 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| Danh mục | 10 | 0 | 0 | 0 | 0 | 0 | 0 |
| Đánh số | 7 | 0 | 0 | 0 | 0 | 0 | 0 |
| Đầu trang | 17 | 0 | 0 | 0 | 0 | 0 | 0 |
| Điểm thành viên | 23 | 0 | 0 | 0 | 0 | 0 | 0 |
| Định mức tồn | 45 | 0 | 0 | 0 | 0 | 0 | 0 |
| Đổi trả | 3 | 0 | 0 | 0 | 0 | 0 | 0 |
| Đơn | 9 | 0 | 0 | 0 | 0 | 0 | 0 |
| Đơn hàng | 32 | 0 | 0 | 0 | 0 | 0 | 0 |
| Đơn online | 47 | 0 | 0 | 0 | 0 | 0 | 0 |
| Đơn vị tính | 9 | 1 | 11.1 | 1 | 11.1 | 0 | 0 |
| Giao dịch thanh toán | 14 | 0 | 0 | 0 | 0 | 0 | 0 |
| Giỏ hàng | 28 | 1 | 3.6 | 1 | 3.6 | 0 | 0 |
| Hệ thống | 74 | 2 | 2.7 | 2 | 2.7 | 0 | 0 |
| Hoá đơn | 16 | 0 | 0 | 0 | 0 | 0 | 0 |
| Hoá đơn điện tử | 71 | 0 | 0 | 0 | 0 | 0 | 0 |
| In bill | 8 | 0 | 0 | 0 | 0 | 0 | 0 |
| Kết nối kế toán | 12 | 0 | 0 | 0 | 0 | 0 | 0 |
| Khách hàng | 62 | 1 | 1.6 | 1 | 1.6 | 1 | 1.6 |
| Kho | 48 | 1 | 2.1 | 1 | 2.1 | 0 | 0 |
| Khung ứng dụng | 54 | 0 | 0 | 0 | 0 | 0 | 0 |
| Khuyến mại | 104 | 1 | 1 | 1 | 1 | 0 | 0 |
| Kiểm hợp lệ | 17 | 1 | 5.9 | 1 | 5.9 | 1 | 5.9 |
| Quỹ | 58 | 7 | 12.1 | 7 | 12.1 | 7 | 12.1 |
| Tab trang | 14 | 0 | 0 | 0 | 0 | 0 | 0 |
| Thanh toán | 101 | 3 | 3 | 3 | 3 | 0 | 0 |
| Thanh toán QR | 41 | 0 | 0 | 0 | 0 | 0 | 0 |
| Thiết lập | 74 | 0 | 0 | 0 | 0 | 0 | 0 |
| Tiền & thuế | 12 | 5 | 41.7 | 5 | 41.7 | 5 | 41.7 |
| Tồn kho | 19 | 0 | 0 | 0 | 0 | 0 | 0 |
| Tổng quan | 13 | 0 | 0 | 0 | 0 | 0 | 0 |
| Trả hàng | 53 | 14 | 26.4 | 14 | 26.4 | 14 | 26.4 |
| Voucher | 8 | 0 | 0 | 0 | 0 | 0 | 0 |
| Xuất điều chỉnh | 8 | 0 | 0 | 0 | 0 | 0 | 0 |
| **Tổng** | **1351** | **49** | **3.6** | **49** | **3.6** | **38** | **2.8** |
