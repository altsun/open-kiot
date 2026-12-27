# Bảng điểm Open Kiot so với OpenPOS

<!-- tệp sinh bằng node tools/diem-pos.mjs --write — không sửa tay -->

Mốc 100%: kiểm kê OpenPOS `hoanganh8389/open-pos@104b3075` — 1351 chức năng nhỏ nhất (A: giao diện bán hàng, B: giao diện quản lý, C: máy chủ (REST, AJAX, hook, bảng), D: luật nghiệp vụ). Lượt máy mới nhất: `20261227T095625668Z-b9d927c3db4f637f`, trình duyệt `20261227T101430672Z-6122d54df82b9239`.

Cột: **Có test** = test Kiot ghi trong ánh xạ có thật; chức năng giao diện phải có test ở `apps/web` · **Chờ màn** = máy chủ xong, chưa có màn, không tính đạt · **Đã chạy** = test đó nằm trong lượt PASS mới nhất · **Có Silk** = chức năng đã gắn sợi Silk. DROP chỉ rời mẫu số khi chủ duyệt.

| Nhóm | Chức năng | Có test | % | Đã chạy | % | Chờ màn | Có Silk | % |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Bán dự phòng | 21 | 2 | 9.5 | 2 | 9.5 | 0 | 2 | 9.5 |
| Bán hàng | 64 | 17 | 26.6 | 17 | 26.6 | 0 | 2 | 3.1 |
| Báo cáo | 48 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Ca & két | 4 | 4 | 100 | 4 | 100 | 0 | 4 | 100 |
| Ca bán | 24 | 16 | 66.7 | 16 | 66.7 | 0 | 16 | 66.7 |
| Chuyển kho | 78 | 46 | 59 | 46 | 59 | 0 | 46 | 59 |
| Công cụ dev | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Danh mục | 10 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Đánh số | 7 | 1 | 14.3 | 1 | 14.3 | 0 | 1 | 14.3 |
| Đầu trang | 17 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Điểm thành viên | 23 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Định mức tồn | 45 | 42 | 93.3 | 42 | 93.3 | 0 | 42 | 93.3 |
| Đổi trả | 3 | 1 | 33.3 | 1 | 33.3 | 0 | 1 | 33.3 |
| Đơn | 9 | 2 | 22.2 | 2 | 22.2 | 0 | 2 | 22.2 |
| Đơn hàng | 32 | 9 | 28.1 | 9 | 28.1 | 0 | 3 | 9.4 |
| Đơn online | 47 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Đơn vị tính | 9 | 1 | 11.1 | 1 | 11.1 | 0 | 0 | 0 |
| Giao dịch thanh toán | 14 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Giỏ hàng | 28 | 10 | 35.7 | 10 | 35.7 | 0 | 2 | 7.1 |
| Hệ thống | 74 | 2 | 2.7 | 2 | 2.7 | 0 | 0 | 0 |
| Hoá đơn | 16 | 3 | 18.8 | 3 | 18.8 | 0 | 3 | 18.8 |
| Hoá đơn điện tử | 71 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| In bill | 8 | 3 | 37.5 | 3 | 37.5 | 0 | 1 | 12.5 |
| Kết nối kế toán | 12 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Khách hàng | 62 | 14 | 22.6 | 14 | 22.6 | 0 | 14 | 22.6 |
| Kho | 48 | 31 | 64.6 | 31 | 64.6 | 0 | 30 | 62.5 |
| Khung ứng dụng | 54 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Khuyến mại | 104 | 54 | 51.9 | 54 | 51.9 | 0 | 53 | 51 |
| Kiểm hợp lệ | 17 | 1 | 5.9 | 1 | 5.9 | 0 | 1 | 5.9 |
| Quỹ | 58 | 47 | 81 | 47 | 81 | 0 | 47 | 81 |
| Tab trang | 14 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Thanh toán | 101 | 25 | 24.8 | 25 | 24.8 | 0 | 15 | 14.9 |
| Thanh toán QR | 41 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Thiết lập | 74 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Tiền & thuế | 12 | 5 | 41.7 | 5 | 41.7 | 0 | 5 | 41.7 |
| Tồn kho | 19 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Tổng quan | 13 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Trả hàng | 53 | 24 | 45.3 | 24 | 45.3 | 0 | 24 | 45.3 |
| Voucher | 8 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Xuất điều chỉnh | 8 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| **Tổng** | **1351** | **360** | **26.6** | **360** | **26.6** | **0** | **314** | **23.2** |
