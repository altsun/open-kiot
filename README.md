# Open-Kiot 2.0

<!-- [2026-12-31 11:32 PM Johnny Chu - Chu Hoàng Anh] README-OWNER-FIRST — viết lại cho chủ cửa hàng: tự chủ, chạy độc lập, cách chọn và bắt đầu; phần chi tiết chuyển sang docs/ -->

**Tiếng Việt** · [English](README.en.md)

_Hệ sinh thái giúp nhiều doanh nghiệp Việt Nam nhất có khả năng tự làm chủ công nghệ._

<!-- [2026-12-27 07:49 PM Johnny Chu - Chu Hoàng Anh] OWNER-LETTER — lời của chủ dự án đặt đầu README (chủ 2026-12-27): tự chủ mã nguồn, dữ liệu, công nghệ; cam kết hỗ trợ miễn phí 100% -->
> Mình phát triển bộ mã nguồn open-ketoan, open-cake, open-kiot và hàng chục ứng dụng khác với mong muốn doanh nghiệp có thể **hoàn toàn tự chủ mã nguồn, dữ liệu, công nghệ và sử dụng AI để tùy chỉnh phần mềm theo nhu cầu của mình.**
>
> Từ bán hàng, CRM, kho, hóa đơn điện tử đến kế toán, tất cả hướng tới vận hành tự động, liền mạch và xuyên suốt trên một lõi kế toán thống nhất.
>
> Nếu cửa hàng hoặc chuỗi bán lẻ nào muốn áp dụng, mình **CAM KẾT hỗ trợ miễn phí 100%** — từ tư vấn, cài đặt đến cập nhật, chỉnh sửa — cho tới khi hệ thống chạy ổn định và sử dụng được trong thực tế thì thôi.
>
> — **Johnny Chu (Chu Hoàng Anh)** · 📞 0931576886 · ✉️ [hoanganh.itm@gmail.com](mailto:hoanganh.itm@gmail.com)

**Phần mềm bán hàng mã nguồn mở cho cửa hàng và chuỗi bán lẻ Việt Nam, và là một mảnh của bộ ERP mã nguồn mở xuyên suốt: khách hàng, bán hàng, kho, hóa đơn và kế toán chạy trên cùng một lõi, ghi về cùng một sổ.**

**Một lần cấu hình. Nhiều ứng dụng độc lập. Một bộ số liệu nhất quán.**

Open-Kiot được thiết kế để chạy độc lập trên hạ tầng của doanh nghiệp. Khi cần, doanh nghiệp có thể kết nối thêm Open Kế Toán hoặc CRM mà không phải thay phần mềm bán hàng.

**[Xem Open Kiot trên Bizcity.vn](https://bizcity.vn/san-pham/open-kiot/)** · **[Bắt đầu cài thử](#bắt-đầu-sử-dụng)**

> **Đang phát triển (31/12/2026), chưa có bản phát hành.** Dùng để thử trên dữ liệu mẫu. Muốn đưa vào cửa hàng thật, liên hệ hỗ trợ trước.

## Khác gì một phần mềm bán hàng thông thường?

<!-- [2027-01-01 12:21 AM Johnny Chu - Chu Hoàng Anh] README-OWNER-FIRST — đoạn đối chiếu theo lời chủ dự án, cùng bản với open-pos -->

Open Kiot hướng tới thay thế hoàn toàn và vượt xa các phần mềm bán hàng SaaS truyền thống, giúp doanh nghiệp không còn phụ thuộc vào nhà cung cấp phần mềm.

- Làm chủ 100% mã nguồn, dữ liệu và hạ tầng công nghệ.
- Chủ động sử dụng AI để tùy chỉnh tính năng, giao diện và quy trình theo nhu cầu riêng của doanh nghiệp.
- Vận hành độc lập hoặc kết nối liền mạch với hệ sinh thái mã nguồn mở: [Open Kế Toán](https://github.com/hoanganh8389/open-ketoan), [Open Cake (CRM)](https://github.com/hoanganh8389/open-cake), quản lý kho, tự động lấy hóa đơn đầu vào, xuất hóa đơn điện tử và tự động hóa kế toán.
- Mở rộng từ một cửa hàng đến hàng trăm cửa hàng trên cùng một hệ thống, đồng bộ và xuyên suốt.

Không chỉ là một phần mềm bán hàng, Open Kiot hướng tới trở thành một phần trong hệ thống quản trị doanh nghiệp mở, tự động hóa và thuộc quyền sở hữu của chính doanh nghiệp.

## Chọn cách sử dụng

| Cách dùng | Bạn được gì | Hiện trạng | Hướng dẫn |
|---|---|---|---|
| **Kiot độc lập** | Hàng hoá, giá, kho, bán, thu tiền, ca két, người dùng ngay trong Kiot | Đã chạy thử với dữ liệu mẫu: bán một đơn, trừ tồn, mở ca, sao lưu và khôi phục | [Dùng độc lập](docs/huong-dan/dung-doc-lap.md) |
| **Kiot + Open Kế Toán** | Hạch toán, công nợ, giá vốn, báo cáo trên một sổ | Đã có mã, test với Kế toán giả lập; mới thử tay một phần với bản Kế Toán dựng riêng. **Chưa nghiệm thu** | [Nối Open Kế Toán](docs/huong-dan/noi-open-ketoan.md) |
| **Kiot + Open Cake / CRM** | Chăm sóc khách, đơn đặt từ CRM | **Chưa có kết nối** (lộ trình P6) | [Chuẩn bị liên thông CRM](docs/huong-dan/noi-crm.md) |

Không bắt buộc cài cả ba. Người dùng, vai và danh mục chỉ dùng chung ở những phạm vi đã ghi trong từng hướng dẫn.

Quầy bán được một mình; khi nối kế toán, chứng từ được gửi sau khi đơn đã lưu, nên kế toán mất kết nối quầy vẫn bán. Sổ cái chỉ có một, ở Open Kế Toán.

## Bắt đầu sử dụng

Cần Node.js 22.12+, Docker, Git và một cửa sổ bash (Linux, macOS, WSL hoặc Git Bash).

```bash
git clone https://github.com/hoanganh8389/open-kiot.git && cd open-kiot
corepack enable pnpm && pnpm install
docker compose up -d --wait db

cp .env.example .env
KEY=kiotdev_$(openssl rand -hex 16)
sed -i.bak "s/^KIOT_DEV_KEY=.*/KIOT_DEV_KEY=$KEY/" .env && rm .env.bak
echo "VITE_KIOT_DEV_KEY=$KEY" > apps/web/.env.local
set -a; . ./.env; set +a

env -u DB_SET_ROLE pnpm api:migrate
env -u DB_SET_ROLE pnpm api:seed
pnpm api:dev
```

Mở thêm một cửa sổ, chạy `pnpm web:dev` rồi vào http://127.0.0.1:5180. Máy tự đăng nhập bằng khoá thử. Lần đầu màn bán báo chưa có quầy: làm tiếp [bước tạo quầy, hàng và bán đơn đầu tiên](docs/huong-dan/dung-doc-lap.md#2-tạo-dữ-liệu-mẫu).

> Khoá thử chỉ dành cho máy của bạn: không mở ra internet, không dùng cho cửa hàng thật.

## Tính năng và tiến độ

- **Đã có màn:** bán tại quầy, nhiều hình thức thu, in phiếu; trả và đổi hàng; ca, két, sổ quỹ; tồn, kiểm kho, chuyển kho; khách, công nợ, khuyến mại.
- **Mới chạy với bản giả lập:** ngân hàng (QR), hoá đơn điện tử, Zalo, bot đơn online.
- **Chưa có:** bán khi mất mạng, kết nối CRM, lệnh tạo tài khoản chủ cửa hàng đầu tiên cho bản thật, thí điểm tại cửa hàng.

Chi tiết: [CHANGELOG](CHANGELOG.md) · [Bảng đối chiếu chức năng](docs/nghiem-thu/POS-PARITY.md) · [Lộ trình](docs/phases/ROADMAP.md) · [Việc còn nợ](docs/phases/NO-PORT-POS.md)

## Tìm hiểu thêm và tham gia

- [Open Kiot trên Bizcity.vn](https://bizcity.vn/san-pham/open-kiot/) và [quầy mô phỏng để xem thử](https://bizcity.vn/demo-open-kiot/) (dữ liệu mẫu, không phải bản cài này).
- [Open Kế Toán](https://github.com/hoanganh8389/open-ketoan) · [Open Cake](https://github.com/hoanganh8389/open-cake) · [Open CRM](https://github.com/hoanganh8389/open-crm) · [Open POS](https://github.com/hoanganh8389/open-pos) · [Open Backend](https://github.com/hoanganh8389/open-backend)
- Dev và trợ lý AI: [Hướng dẫn dev](docs/HUONG-DAN-DEV.md) · [AGENTS.md](AGENTS.md) · [Viết tài liệu nghiệp vụ](AI-DOC-TRUOC-KHI-VIET-TAI-LIEU-NGHIEP-VU/README.md) · [Silk Thread](docs/silk/README.md)
- Góp ý, báo lỗi: [Issues](https://github.com/hoanganh8389/open-kiot/issues)
- [Giấy phép GPL-2.0-or-later](LICENSE): không phí bản quyền; máy chủ, vận hành, AI, đối tác là chi phí theo lựa chọn của bạn.

### Xem thử

Hệ thống chung, đừng nhập dữ liệu thật; dữ liệu có thể được đặt lại; bản demo có thể chạy phiên bản cũ hơn repo. Đây là hệ demo Kế toán và POS của hệ sinh thái, không phải bản cài Open Kiot.

| Kế toán | Đăng nhập |
|---|---|
| <https://ketoan.bizcity.vn/> | Mã đơn vị: otchuong / Email: admin@otchuongmart.local  / Mật khẩu: Otcfa8719fd1c0b! |

| Quản trị kho, POS | Đăng nhập |
|---|---|
| <https://quantri.bizcity.vn/> | Quản trị: admin / Otc-464cb5973c |
