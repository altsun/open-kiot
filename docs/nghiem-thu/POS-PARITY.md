# Bảng điểm Open Kiot so với OpenPOS

<!-- tệp sinh bằng node tools/diem-pos.mjs --write — không sửa tay -->

Mốc 100%: kiểm kê OpenPOS `hoanganh8389/open-pos@104b3075` — 1351 chức năng nhỏ nhất (A: giao diện bán hàng, B: giao diện quản lý, C: máy chủ (REST, AJAX, hook, bảng), D: luật nghiệp vụ). Lượt máy mới nhất: `20261227T082826246Z-cc0dad65a7afe433`, trình duyệt `20261227T083630171Z-f79520c37a39e827`.

Cột: **Có test** = test Kiot ghi trong ánh xạ có thật; chức năng giao diện phải có test ở `apps/web` · **Chờ màn** = máy chủ xong, chưa có màn, không tính đạt · **Đã chạy** = test đó nằm trong lượt PASS mới nhất · **Có Silk** = chức năng đã gắn sợi Silk. DROP chỉ rời mẫu số khi chủ duyệt.

| Nhóm | Chức năng | Có test | % | Đã chạy | % | Chờ màn | Có Silk | % |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Bán dự phòng | 21 | 2 | 9.5 | 2 | 9.5 | 0 | 2 | 9.5 |
| Bán hàng | 64 | 17 | 26.6 | 17 | 26.6 | 0 | 2 | 3.1 |
| Báo cáo | 48 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Ca & két | 4 | 4 | 100 | 4 | 100 | 0 | 4 | 100 |
| Ca bán | 24 | 16 | 66.7 | 16 | 66.7 | 0 | 16 | 66.7 |
| Chuyển kho | 78 | 29 | 37.2 | 29 | 37.2 | 0 | 29 | 37.2 |
| Công cụ dev | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Danh mục | 10 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Đánh số | 7 | 1 | 14.3 | 1 | 14.3 | 0 | 1 | 14.3 |
| Đầu trang | 17 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Điểm thành viên | 23 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Định mức tồn | 45 | 42 | 93.3 | 42 | 93.3 | 0 | 42 | 93.3 |
| Đổi trả | 3 | 1 | 33.3 | 1 | 33.3 | 0 | 1 | 33.3 |
| Đơn | 9 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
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
| Kho | 48 | 30 | 62.5 | 30 | 62.5 | 0 | 29 | 60.4 |
| Khung ứng dụng | 54 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Khuyến mại | 104 | 53 | 51 | 53 | 51 | 0 | 52 | 50 |
| Kiểm hợp lệ | 17 | 1 | 5.9 | 1 | 5.9 | 0 | 1 | 5.9 |
| Quỹ | 58 | 17 | 29.3 | 17 | 29.3 | 0 | 17 | 29.3 |
| Tab trang | 14 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Thanh toán | 101 | 25 | 24.8 | 25 | 24.8 | 0 | 15 | 14.9 |
| Thanh toán QR | 41 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Thiết lập | 74 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Tiền & thuế | 12 | 5 | 41.7 | 5 | 41.7 | 0 | 5 | 41.7 |
| Tồn kho | 19 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Tổng quan | 13 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Trả hàng | 53 | 22 | 41.5 | 22 | 41.5 | 0 | 22 | 41.5 |
| Voucher | 8 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Xuất điều chỉnh | 8 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| **Tổng** | **1351** | **307** | **22.7** | **307** | **22.7** | **0** | **261** | **19.3** |
