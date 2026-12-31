# Dùng Open-Kiot độc lập

<!-- [2026-12-31 11:32 PM Johnny Chu - Chu Hoàng Anh] README-OWNER-FIRST — hướng dẫn chạy một mình, đã chạy thử 31/12/2026 trên dữ liệu mẫu -->

Đã chạy 31/12/2026 trên `open-kiot@850c1bd1` (Windows, Git Bash, Node 24.15, pnpm 9.15.9, PostgreSQL 16 trong Docker), dữ liệu mẫu, cổng đổi để khỏi đụng dịch vụ đang chạy. Đây là thử trên máy dev, **chưa phải** nghiệm thu ở cửa hàng.

Không cần tài khoản BizCity, không cần khoá Open Kế toán, không cấu hình CRM.

## 1. Cài

Làm đúng mục [Bắt đầu sử dụng](../../README.md#bắt-đầu-sử-dụng) trong README. Kết quả mong đợi: `api:migrate` báo đã áp migration và cài module `kiot`; `api:seed` in `Đơn vị dev: 1`; API ở http://127.0.0.1:8130, web ở http://127.0.0.1:5180.

## 2. Tạo dữ liệu mẫu

Trong một cửa sổ bash khác, tại thư mục repo, dán cả khối (cần API đang chạy):

```bash
API=http://127.0.0.1:8130
KEY=$(grep '^KIOT_DEV_KEY=' .env | cut -d= -f2)
post() { curl -sS -X POST "$API$1" -H "x-api-key: $KEY" -H 'content-type: application/json' -H "idempotency-key: mau-$RANDOM-$RANDOM" -d "$2"; echo; }
post /api/v1/kiot/quay '{"code":"Q1","name":"Quay 1","kho":"KHO1"}'
ITEM=$(post /api/v1/catalog/item '{"code":"SUA900","name":"Sua bot 900g","uom":"Lon"}' | node -pe 'JSON.parse(require("fs").readFileSync(0)).data.item_id')
post /api/v1/catalog/item/$ITEM/codes '{"kind":"barcode","code":"8930000000017"}'
post /api/v1/kiot/hang-ban "{\"item_id\":\"$ITEM\",\"tax_code\":\"R08\"}"
post /api/v1/kiot/gia "{\"item_id\":\"$ITEM\",\"unit\":\"Lon\",\"kho\":\"\",\"gia\":\"430000\"}"
post /api/v1/kiot/ton-kho/kiem-ke "{\"kho\":\"KHO1\",\"lines\":[{\"item_id\":\"$ITEM\",\"counted\":\"20\"}]}"
```

Mỗi dòng trả `"ok":true`. Trên web, các mục tương ứng nằm ở **Quản trị**: Mặt hàng, Kho, Quầy bán, Người đứng quầy, Thuế suất mặt hàng, Giá bán. Quầy chưa gán người đứng thì ai cũng bán được; muốn giới hạn thì thêm ở **Người đứng quầy**.

## 3. Bán một đơn

1. Vào **Bán hàng**, chọn quầy `Quay 1`.
2. Bấm **Mở ca**, nhập tiền đầu ca, xác nhận.
3. Ở ô **Tìm sản phẩm** gõ `8930000000017` rồi Enter. Dòng hàng hiện giá 430.000, tồn 20.
4. Bấm F7 (tiền mặt), nhập **Khách đưa** 500000, Enter.

Mong đợi: phiếu `HD-…-0001`, tổng 430.000, thuế 8% là 31.852, trả lại 70.000. Màn **Đơn hàng** có một dòng; màn **Kho** còn 19. Vì chưa nối kế toán, màn **Quản trị › Gửi Kế toán** trống.

**Lỗi hay gặp**

| Thấy gì | Vì sao, làm gì |
|---|---|
| "Ngoài khung giờ bán hàng (06:30 – 22:15)" | Đúng luật mặc định. Đổi ở **Thiết lập › Khung giờ bán** |
| "Bạn chưa được gán quầy nào" | Chưa có quầy: làm mục 2 |
| API không lên, báo `KIOT_DEV_KEY` | Khoá phải là `kiotdev_` + ít nhất 24 chữ hoặc số |
| Cổng 55530, 8130 hay 5180 đang dùng | Đặt `DB_PORT`, `PORT` (và sửa cổng trong `.env`), `KIOT_WEB_PORT`, `KIOT_API_ORIGIN` |
| Màn **Kết nối Kế toán** báo `INTERNAL_ERROR` | Lỗi đã biết khi đăng nhập bằng khoá thử (`/api/v1/auth/me` trả 500); bán một đơn mẫu vẫn chạy |

Đơn sai thì dùng **Hoàn hàng**; không xoá dòng trong CSDL.

## 4. Dữ liệu ở đâu, sao lưu, khôi phục

Toàn bộ dữ liệu nằm trong PostgreSQL của bạn (volume Docker `kiot_kiot-db`).

```bash
docker compose exec -T db pg_dump -U kiot -Fc kiot > kiot-sao-luu.dump
docker compose exec -T db createdb -U kiot kiot_khoi_phuc
docker compose exec -T db pg_restore -U kiot -d kiot_khoi_phuc < kiot-sao-luu.dump
docker compose exec -T db psql -U kiot -d kiot_khoi_phuc -c "select sale_no, total from kiot_sale"
```

Khôi phục vào CSDL mới để kiểm trước, không đè CSDL đang dùng. Nếu đã nối Kế toán, giữ thêm `BIZCITY_SECRETS_KEY` cùng bản sao lưu.

## 5. Trước khi dùng thật

Chưa có lệnh tạo tài khoản chủ cửa hàng đầu tiên, và khoá thử bị cấm khi `NODE_ENV=production`. Chưa có bản phát hành, chưa thí điểm. Hãy [liên hệ hỗ trợ](../../README.md). Chi phí máy chủ, sao lưu và vận hành do bạn chọn.

Muốn nối hệ ERP sau này: [Open Kế toán](noi-open-ketoan.md) · [CRM](noi-crm.md).

Nguồn: `open-kiot@850c1bd1`: `apps/api/src/dev-auth.ts`, `apps/api/src/khung-gio/actions.ts`, `apps/web/e2e/may-chu.ts` (cách gieo dữ liệu), `docs/HUONG-DAN-DEV.md`.
