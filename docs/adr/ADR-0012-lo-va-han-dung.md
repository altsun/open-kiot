# ADR-0012 — Lô và hạn dùng trong sổ kho của Kiot

<!-- [2026-12-27 02:40 PM Johnny Chu - Chu Hoàng Anh] L4-LO — đề xuất, trước khi viết mã; trạng thái và bảng lát sửa ở L4-LO-1. -->

| | |
|---|---|
| Trạng thái | Điều phối chấp nhận 2026-12-27 theo uỷ quyền kế thừa nghiệp vụ; chủ dự án chưa xem riêng, đổi lại được trước khi cửa hàng thật dùng lô |
| Dựa trên | [ADR-0009](ADR-0009-tham-quyen-ton-kho.md) §3 (lô chính thức thuộc Kế toán) · [ADR-0010](ADR-0010-chuyen-doi-tung-shop.md) §1 (một người ghi mỗi cửa hàng) |
| Mở khoá cho | hàng sắp hết hạn (POS-SRV-145), chọn lô ở đề nghị điều chuyển (POS-UIB-289, 310), khuyến mại theo lô / hạn (POS-UIA-444, POS-RULE-067, 072, 075, 076) |

## Bối cảnh

Kiot chỉ biết tồn theo (kho, mặt hàng). Hai nguồn đang làm khác nhau:

| | Open POS (PHP cũ) | Open Kế toán (máy bán React đang dùng) |
|---|---|---|
| Lô là gì | mỗi đơn vị hàng một mã định danh, trạng thái còn / hết (`open-pos@104b3075:functions/class-tgs-pos-global-products.php:907`); hoặc mã con theo hạn dùng (`functions/ajax/class-tgs-pos-ajax-product.php:1365`) | số lô + hạn dùng, có số lượng (`open-ketoan@e387cf7f4:db/migrations/0098_lo_hang.sql`) |
| Chọn lô khi bán | thu ngân quét mã từng đơn vị | máy chủ tự lấy hạn gần trước, thu ngân không chọn (NT-BH-064 C3) |
| Lô quá hạn | vẫn liệt kê | hàng bán bỏ qua; chuyển, điều chỉnh, huỷ vẫn lấy (NT-BH-125) |
| Thiếu tồn lô | không áp dụng | phần thiếu vào "lô không số", không chặn bán |
| Đọc | — | `bizcity_read.lot_on_hand` (0232), `document_lots` (0186), `GET /api/v1/lots/suggest` |

## Quyết định

1. **Theo mô hình của Kế toán** (số lô + hạn dùng + số lượng). Không đưa sang mã định danh từng đơn vị; POS-SRV-214, 217, 218 vì vậy vẫn là chưa đạt và vẫn nằm trong danh sách phải làm.
2. **Sổ lô chính thức vẫn ở Kế toán.** Kiot chỉ giữ **phân lô vận hành**: mỗi chuyển động kho của Kiot lấy từ lô nào. Kiot không ghi `item_lots`, `inventory_lot_moves` của Kế toán. Phân lô chỉ sinh ra cùng chuyển động kho, nên theo đúng cổng một người ghi của các phiếu bán, trả, chuyển, xuất điều chỉnh. Kiểm kê (`kiot.stock.count`) trước đây không qua cổng này; từ L4-LO-1, đếm theo lô bị chặn khi hệ cũ đang ghi, trừ lần đếm đầu kỳ làm trước khi cắt chuyển. Đếm tổng chưa qua cổng, giữ như cũ.
3. **Hai bảng, một hàm ghi.** `kiot_lot` (mặt hàng, số lô, hạn dùng — duy nhất theo bộ ba) và `kiot_lot_move` (chuyển động kho, lô, số lượng có dấu, cách chọn), chỉ thêm. Mọi nơi ghi `kiot_stock_move` gọi cùng một hàm phân lô, trong cùng giao dịch và sau khi đã khoá dòng `kiot_stock_balance`. Khoá đó đã nối đuôi các phiếu cùng kho, cùng mặt hàng, nên hai phiếu không cùng lấy một lô. Một test quét mã nguồn báo khi có nơi ghi kho mới mà không phân lô.
4. **Không lưu "lô không số".** Phần không lô = số dư kho − tổng các lô. Không có con số thứ hai để lệch, và không cần chuyển dữ liệu cũ.
5. **Cửa hàng không quản lô không đổi hành vi.** Không có công tắc: mặt hàng chưa từng có lô thì hàm không ghi dòng nào, toàn bộ tồn là phần không lô. Kết quả bán, trả, chuyển, đếm và chứng từ gửi Kế toán giữ nguyên từng chữ; đây là điều kiện nghiệm thu của lát đầu, chạy trên bộ test hiện có.
6. **Luật chọn lô** dùng lại sợi `inventory.fefo-picking` (R01–R05):
   - dòng ghi sẵn lô thì lấy đúng lô đó; ghi số lô mà trống hạn thì lấy các lô cùng số, hạn gần trước;
   - không ghi thì hạn gần trước, cùng hạn lô vào trước đứng trước, lô không hạn sau cùng, rồi mới tới phần không lô;
   - hàng **bán** bỏ lô có hạn trước ngày chứng từ, hết hạn đúng ngày bán vẫn bán được; chuyển, điều chỉnh, huỷ vẫn lấy lô quá hạn;
   - thiếu lô thì phần thiếu là phần không lô. Chặn hay cho bán âm vẫn chỉ theo chính sách tồn của cửa hàng.
7. **Hàng quay lại về đúng lô đã đi.** Huỷ đơn đảo đúng các lô của đơn. Khách trả: lô xuất trước trả trước, trong phạm vi còn trả được. Trả hàng lỗi sang kho khác vẫn giữ lô.
8. **Chuyển kho mang lô.** Lô chốt lúc xuất. Mỗi lần nhận, trả phần thiếu, bỏ nhận lấy theo thứ tự lô đã xuất, trừ phần đã xử lý; nên tổng từng lô ở kho gửi + trên đường + kho nhận không đổi.
9. **Lô vào Kiot từ ba cửa:** đếm tồn có ghi lô, nhận chuyển kho, và ảnh tồn lô đọc từ Kế toán lúc cắt chuyển. Kiot không có phiếu nhập mua.
10. **Gửi Kế toán:** chỉ gửi `lotNo`, `expDate` khi lô được chọn có chủ ý (người lập chọn, hoặc khuyến mại theo lô). Còn lại để trống cho Kế toán tự chọn theo cùng luật (ADR-0009 §3). Dòng nhiều lô tách theo `lineKey`, `lineKey~2`… như module `pos`; tổng tiền, thuế, giảm bằng đúng dòng gốc.

## Phương án đã bỏ

- **Kiot không giữ lô, hỏi Kế toán mỗi lần bán:** bán hàng phụ thuộc Kế toán đang chạy, và lô của đơn chưa ghi sổ không được trừ nên hai đơn liền nhau cùng nhận một lô cận hạn.
- **Trigger tự phân lô trong cơ sở dữ liệu:** không sót nơi ghi, nhưng luật chọn lô nằm ngoài lõi bán lẻ, không có test thuần, và trigger không biết lô người lập đã chọn.
- **Cờ bật / tắt theo cửa hàng:** thêm một trạng thái phải kiểm; mục 4 và 5 làm cho cờ không cần thiết.

## Hệ quả

- Lô Kiot tự chọn có thể khác lô Kế toán tự chọn khi hai bên không cùng dữ liệu (chứng từ về muộn, nhập mua chưa về Kiot). Đối soát tồn theo lô chỉ cảnh báo, không tự sửa.
- Mặt hàng chỉ còn lô quá hạn vẫn bán được và phần không lô thành âm, giống Kế toán hiện nay. Màn hình phải báo.
- Khác Kế toán một điểm: lô có số nhưng không hạn được lấy trước phần không lô; Kế toán xếp hai loại này theo ngày nhập.

## Lát thực hiện

| Lát | Việc | Chủ |
|---|---|---|
| L4-LO-1 | bảng, luật chọn lô ở lõi, đếm tồn có lô, chuyển kho mang lô, xuất điều chỉnh, tồn theo lô; hàng sắp hết hạn và chọn lô ở đề nghị điều chuyển làm ở PR sau | Lane 4 |
| L4-LO-2 | bán, huỷ, trả, đổi gọi hàm phân lô (`ban-hang/ghi.ts`, `lap-phieu-tra.ts`) | Lane 4, chỉ thêm lời gọi; cùng PR với L4-LO-1 |
| L4-LO-3 | ảnh tồn lô lúc cắt chuyển; gửi `lotNo`, `expDate` | Lane 3 |
| L4-LO-4 | khuyến mại theo lô / hạn | Lane 2 |

LO-1 và LO-2 phải cùng có mặt trước khi một cửa hàng thật ghi lô: chỉ có LO-1 thì hàng bán không trừ lô và tồn lô sẽ cao hơn tồn kho.

## Phải xác minh

- `docs/contracts/BIZCITY-LEDGER-INTAKE-v1.md` của Kế toán liệt kê `lotNo`, `expDate` cho dòng hàng bán / mua nhưng không cho dòng `transfer`, `stock_adjustment`, trong khi `docs/nghiep-vu/16-lo-hang.md` nói dòng phiếu kho có hai trường này. Phải thử trên Kế toán thật trước L4-LO-3.
- Kế toán chưa có cách nhận biết lô cách ly / thu hồi (`BIZCITY-INVENTORY-v1` còn là dự thảo); ADR này không bao gồm.
