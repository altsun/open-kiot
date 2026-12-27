# Open-Kiot 2.0

<!-- [2026-12-01 09:22 PM Johnny Chu - Chu Hoàng Anh] INIT — repo Open-Kiot bản TypeScript trên OpenSilk; giai đoạn P0 (kiểm kê nguồn, chưa có mã ứng dụng). -->
<!-- [2026-12-08 12:04 AM Johnny Chu - Chu Hoàng Anh] README-STANDARD — chủ 2026-12-07: viết lại theo chuẩn tám mục (opensilk-growth docs/README-STANDARD.vi.md), giọng anh em dev; "Bất biến" và phần kỹ thuật dời xuống sau mục 7; thêm bản tiếng Anh README.en.md -->

**Tiếng Việt** · [English](README.en.md)

<!-- [2026-12-27 07:49 PM Johnny Chu - Chu Hoàng Anh] OWNER-LETTER — lời của chủ dự án đặt đầu README (chủ 2026-12-27): tự chủ mã nguồn, dữ liệu, công nghệ; cam kết hỗ trợ miễn phí 100% -->
> Mình phát triển bộ mã nguồn open-ketoan, open-cake, open-kiot và hàng chục ứng dụng khác với mong muốn doanh nghiệp có thể **hoàn toàn tự chủ mã nguồn, dữ liệu, công nghệ và sử dụng AI để tùy chỉnh phần mềm theo nhu cầu của mình.**
>
> Từ bán hàng, CRM, kho, hóa đơn điện tử đến kế toán, tất cả hướng tới vận hành tự động, liền mạch và xuyên suốt trên một lõi kế toán thống nhất.
>
> Nếu cửa hàng hoặc chuỗi bán lẻ nào muốn áp dụng, mình **CAM KẾT hỗ trợ miễn phí 100%** — từ tư vấn, cài đặt đến cập nhật, chỉnh sửa — cho tới khi hệ thống chạy ổn định và sử dụng được trong thực tế thì thôi.
>
> — **Johnny Chu (Chu Hoàng Anh)** · 📞 0931576886 · ✉️ [hoanganh.itm@gmail.com](mailto:hoanganh.itm@gmail.com)

<!-- [2026-12-27 07:39 PM Johnny Chu - Chu Hoàng Anh] README-ERP — định vị hệ sinh thái một sổ, cập nhật trạng thái theo CHANGELOG và POS-PARITY. -->

<!-- [2026-12-27 07:49 PM Johnny Chu - Chu Hoàng Anh] README-ERP — chủ 2026-12-27: viết lại phần đầu cho chủ doanh nghiệp dễ hiểu, anh em dev dễ làm; nhấn lợi thế nằm trong hệ sinh thái ERP mã nguồn mở xuyên suốt (bảng so sánh, được gì cho chủ cửa hàng và cho dev) -->
**Phần mềm bán hàng mã nguồn mở cho cửa hàng và chuỗi bán lẻ Việt Nam, và là một mảnh của bộ ERP mã nguồn mở xuyên suốt: khách hàng, bán hàng, kho, hóa đơn và kế toán chạy trên cùng một lõi, ghi về cùng một sổ.**

**Một lần cấu hình. Nhiều ứng dụng độc lập. Một bộ số liệu nhất quán.**

### Khác gì một phần mềm bán hàng thông thường?

Nhiều cửa hàng đang dùng mỗi việc một phần mềm: một cái để bán, một cái quản lý khách, một file Excel theo dõi kho, rồi cuối tháng kế toán nhập lại tất cả vào phần mềm kế toán. Số liệu lệch nhau, nhập đi nhập lại, và dữ liệu nằm trên máy chủ của người khác.

Open-Kiot không đứng một mình. Nó được thiết kế để chạy cùng các ứng dụng mã nguồn mở khác như **một hệ thống ERP thống nhất**, với **một sổ kế toán duy nhất cho mỗi pháp nhân** là [Open Kế toán](https://github.com/hoanganh8389/open-ketoan). Open-Kiot là đầu quầy của luồng **từ đơn hàng đến sổ cái** (order-to-ledger), Open Kế toán là phần **kế toán bán lẻ mã nguồn mở** (open source retail accounting); ghép lại thành phần mềm nghiệp vụ liên thông kế toán (accounting-connected business software).

| | Phần mềm bán hàng rời | Open-Kiot trong hệ sinh thái Open |
|---|---|---|
| Dữ liệu và mã nguồn | Nằm ở nhà cung cấp | Nằm trên máy chủ của bạn, bạn giữ cả mã nguồn |
| Kế toán | Xuất file, kế toán nhập lại | Chứng từ bán gửi sang Open Kế toán, ghi vào một sổ cái |
| Khách hàng, kho, hóa đơn | Mỗi thứ một phần mềm, khớp số bằng tay | Cùng chuẩn dữ liệu và chứng từ, liên thông qua API |
| Người dùng và phân quyền | Khai lại ở từng phần mềm | Hướng tới khai một lần; Kiot đã giao được người dùng và vai cho Open Kế toán |
| Sửa theo cách bán của cửa hàng | Phụ thuộc lộ trình của nhà cung cấp | Tự sửa, hoặc nhờ AI sửa trên nền có sẵn |
| Chi phí | Thuê bao theo tháng, theo cửa hàng | Mã nguồn mở GPL-2.0-or-later; tự chịu chi phí máy chủ và vận hành |

### Chủ cửa hàng được gì

- **Quầy bán không phải chờ kế toán.** Giao dịch ghi ở quầy trước, chứng từ gửi sang kế toán sau; kết nối kế toán gián đoạn thì quầy vẫn bán, chứng từ gửi bù khi có kết nối.
- **Số liệu khớp nhau.** Doanh thu, tồn kho, công nợ và giá vốn đi từ cùng chứng từ gốc về cùng một sổ kế toán, không ai phải nhập lại.
- **Dữ liệu là của mình.** Tự cài, tự sao lưu, muốn đổi đơn vị vận hành cũng không mất dữ liệu.
- **Lớn lên không phải đổi phần mềm.** Thêm CRM, kho, hóa đơn điện tử, kế toán khi cần; mỗi ứng dụng chạy độc lập và nối vào cùng hệ.

### Anh em dev được gì

- **Không xây lại phần nền.** Đăng nhập, phân quyền, tách dữ liệu theo đơn vị, chứng từ, danh mục lấy từ lõi [Open Backend](https://github.com/hoanganh8389/open-silk).
- **Luật nghiệp vụ có sẵn, có test.** Tiền từng dòng, trả và đổi hàng, ca bán và két được ghi thành Silk Thread, kiểm bằng bộ test chạy trên PostgreSQL thật.
- **Nối kế toán theo hợp đồng.** Không phải tự viết sổ cái: Open Kế toán là nơi duy nhất ghi sổ, Kiot gửi chứng từ qua hàng đợi có gửi lại và đối soát.
- **Dùng AI có nền móng.** Claude Code, Cursor, Codex đọc AGENTS.md và Silk trước khi viết mã, nên ít đoán, ít sửa đi sửa lại, đỡ tốn token.


### Hệ sinh thái một sổ — từ khách hàng đến báo cáo tài chính

```mermaid
flowchart TD
    CRM["Open Cake / CRM · Khách hàng và đơn"]
    KIOT["Open-Kiot / Open POS · Bán hàng"]
    INV["Open Invoice · Hóa đơn (định hướng)"]
    STOCK["Kho / Mua hàng · Chứng từ nhập xuất"]
    AUDIT["Store Day · Đối soát và chốt ngày (định hướng)"]
    GL["Open Kế toán · Một sổ cái theo pháp nhân"]
    REPORT["Công nợ · Giá vốn · Lãi lỗ · Báo cáo"]
    CRM --> KIOT
    KIOT --> AUDIT
    STOCK --> AUDIT
    KIOT --> INV
    INV --> AUDIT
    AUDIT --> GL
    GL --> REPORT
```

*Kiến trúc đích của hệ sinh thái:* ứng dụng ghi nghiệp vụ tại nguồn; mỗi chứng từ có định danh và trạng thái rõ ràng; Store Day kiểm soát và đối soát trước khi Accounting Kernel ghi sổ. Không app nào tự tạo một sổ kế toán thứ hai. Hóa đơn, danh mục và quyền liên thông theo hợp đồng, không phải nhập đi nhập lại ở từng phần mềm.

**Ví dụ một chuỗi 10 cửa hàng:** khách đặt hàng qua CRM → cửa hàng bán và thu tiền tại Kiot → đối chiếu hàng, tiền, công nợ và chứng từ hóa đơn → chốt ngày → Open Kế toán ghi sổ → chủ doanh nghiệp xem doanh thu, giá vốn và hiệu quả theo chi nhánh từ cùng nguồn số liệu. Đây là luồng mục tiêu, từng tích hợp được nghiệm thu theo [ROADMAP](docs/phases/ROADMAP.md) và [bảng điểm OpenPOS](docs/nghiem-thu/POS-PARITY.md).

> **Tình trạng dự án (27/12/2026):** Open-Kiot 2.0 hiện đang phát triển trên Open Backend 0.9.17. Theo [CHANGELOG](CHANGELOG.md), đã có màn bán, trả/đổi hàng, quản lý kho, quỹ, thu nợ và chuyển kho; có hàng đợi chứng từ gửi Open Kế toán và cơ chế cấp quyền theo trục. Một số tính năng mới có API; tích hợp hóa đơn, CRM và Store Day xuyên suốt vẫn cần nghiệm thu. Xem [bằng chứng tiến độ](docs/nghiem-thu/POS-PARITY.md) trước khi triển khai thực tế.

<!-- [2026-12-14 08:36 PM Johnny Chu - Chu Hoàng Anh] BIZ-SPEC-CORE — trợ lý AI chỉ nhận link gốc vẫn thấy trang dẫn -->
**Mở gì trước theo việc cần làm:**

| Việc cần làm | Mở trước |
|---|---|
| Viết **tài liệu nghiệp vụ**, đặc tả, flow, mockup: bán tại quầy, ca bán, khuyến mại, trả hàng, cuối ngày cửa hàng | [AI-DOC-TRUOC-KHI-VIET-TAI-LIEU-NGHIEP-VU/](AI-DOC-TRUOC-KHI-VIET-TAI-LIEU-NGHIEP-VU/README.md) (bắt buộc, có khuôn 20 mục) |
| Sửa mã, viết module | [AGENTS.md](AGENTS.md) |

Không cần biết code. Dán vào ChatGPT hoặc Claude: *"https://github.com/hoanganh8389/open-kiot — Research repo này để tạo tài liệu nghiệp vụ đối chiếu tiền két cuối ca, theo khuôn 20 mục của repo. Thể hiện flow và mockup, bôi đỏ phần cần bổ sung."*

<!-- opensilk:campaign:start -->
<p align="center"><a href="https://github.com/hoanganh8389/awesome-kill-saas"><img src="https://raw.githubusercontent.com/hoanganh8389/opensilk-growth/main/brand/kill-saas-now.svg" alt="KILL SAAS NOW. 10 minutes. 90% done. If you want." width="720"></a></p>

**KILL SAAS NOW. 10 minutes. 90% done. If you want.**

**Kill one SaaS. Own your business.**

- **Own your customers** — [Open Cake](https://github.com/hoanganh8389/open-cake).
- **Own your sales** — [Open-Kiot](https://github.com/hoanganh8389/open-kiot) & [Open POS](https://github.com/hoanganh8389/open-pos).
- **Own your numbers** — [Open-Kế toán](https://github.com/hoanganh8389/open-ketoan).
- **Own your technology** — [Open Backend](https://github.com/hoanganh8389/open-backend).

**This repo: Kill Retail SaaS. Own Your Sales.**

<sub>Kill means ending a subscription by choice, after you migrate, back up and accept the result. Keep your SaaS if it is the right choice.</sub>
<!-- opensilk:campaign:end -->

<!-- opensilk:value:start -->
> **AI has intelligence. Silks give it experience.**
>
> **Agent Less. Build More.** Why pay AI to solve the same problem twice?
>
> - **Less Rebuilding:** reuse the Open Backend foundation.
> - **Less Rewriting:** reuse capabilities from Open BA.
> - **Less Rediscovery:** reuse business knowledge through Silk Threads.
>
> **This repo — Less Rediscovery:** retail pricing and store selling rules.
>
> [Try AgentLess Skill](https://github.com/hoanganh8389/agentless-skill#quick-start) · [Open Backend](https://github.com/hoanganh8389/open-backend) · [Open BA](https://bizcity.vn/open-library/) · [See the benchmarks](https://github.com/hoanganh8389/opensilk-benchmarks/blob/main/BENCHMARKS.md)
>
> **Open Backend — An open-source, self-hostable, experience-driven backend for developers and AI agents.** Open Neuralese, our open semantic standard for helping AI agents find and reuse business knowledge and capabilities, is a draft today. Correct books. Your own data.
<!-- opensilk:value:end -->

## Nỗi đau và vì sao Dual Trust
<!-- [2026-12-08 12:04 AM Johnny Chu - Chu Hoàng Anh] README-STANDARD — mục 2: bảng hai trục trích nguyên văn opensilk-growth brand/messaging.json › dualTrust.vi; vai của open-kiot theo docs/phases/ROADMAP.md (S-1…S-6) và ADR-0008, ADR-0011 -->

AI hiện nay có thể tạo ra một ứng dụng bán hàng rất nhanh. Nhưng ứng dụng chạy được chưa chắc đã tính đúng tồn kho, công nợ, giá vốn và lợi nhuận.

| Technical Trust · Open Backend Core | Business Trust · Business Specs + Open-Kế Toán |
| --- | --- |
| Bảo mật | Chuẩn nghiệp vụ |
| Toàn vẹn dữ liệu | Đúng số liệu tồn kho |
| Phân quyền | Đúng doanh thu, chi phí |
| An toàn giao dịch | Truy vết chứng từ |
| Khả năng nâng cấp | Đối soát sổ sách |
| Khôi phục hệ thống | Kiểm soát kế toán |
| SelfCheck & SelfFix | Căn cứ báo cáo thuế |

<sub>Mọi phép kiểm đều chạy công khai, anh em xem từng cái trên [Trust Scoreboard](https://github.com/hoanganh8389/open-silk/blob/main/docs/trust/TRUST-SCOREBOARD.md).</sub>

POS là chỗ tiền chạm phần mềm nhiều nhất trong ngày, nên Open-Kiot chia việc rõ:

- **Trục kỹ thuật** lấy từ lõi Open Backend: quyền và vai, tách dữ liệu theo đơn vị bằng RLS, chống gửi lặp theo `Idempotency-Key`, danh mục, chứng từ, ghim bản lõi bằng sha256.
- **Trục nghiệp vụ:** Kiot giữ giao dịch bán của quầy; **Open-Kế Toán là nơi duy nhất ghi sổ**. Tiền không dùng số thực, làm tròn từng dòng, mã thuế và phương thức thanh toán đúng khuôn của Open-Kế Toán ngay từ đầu, nên nối kế toán sau không phải làm lại bảng.


## Tiết kiệm được bao nhiêu
<!-- [2026-12-08 12:04 AM Johnny Chu - Chu Hoàng Anh] README-STANDARD — mục 3: bảng thời gian trích opensilk-growth docs/POSITIONING.vi.md (timeTargets), số đo có ngày + nguồn -->

Thời gian tới bản chạy được đầu tiên của quy trình chính (lưu dữ liệu thật, test nghiệm thu qua):

| Loại phần mềm | Từ đầu (ước tính) | Open Backend, chưa dùng skill (mục tiêu) | Open Backend + skill (mục tiêu) |
| --- | --- | --- | --- |
| Kế toán doanh nghiệp | 4–8 tuần | 1–2 tuần | 1–3 ngày |
| Quản lý kho | 2–4 tuần | 3–5 ngày | 4–8 giờ |
| Cửa hàng cầm đồ | 3–5 tuần | khoảng 1 tuần | 1–2 ngày |
| Cửa hàng thời trang, quần áo | 3–6 tuần | khoảng 1 tuần | 1–2 ngày |
| CRM chăm sóc khách hàng | 2–4 tuần | 3–5 ngày | 4–8 giờ |
| Một file Excel thành ứng dụng | 1–2 tuần | 1–2 ngày | 1–2 giờ |
| Một tài liệu nghiệp vụ thành ứng dụng đơn giản | 1–2 tuần | khoảng 1 ngày | 10 phút |

Không gồm: đào tạo nhân viên, nhập dữ liệu ban đầu, tích hợp ngân hàng/thuế/vận chuyển, rà soát của kế toán viên, triển khai máy chủ, kiểm soát an toàn trước khi vận hành thật.

Mục tiêu cho bản chạy được đầu tiên của luồng chính, kể cả con số "90%" của Open Backend. Phương pháp và các lượt chạy: [opensilk-benchmarks](https://github.com/hoanganh8389/opensilk-benchmarks).

Số đo repo ngày 27/12/2026: **437/1.351 chức năng OpenPOS có test và nằm trong lượt PASS mới nhất (32,3%)**, 360 chức năng gắn Silk (26,6%). Đây là độ phủ theo mốc kiểm kê, không phải tỷ lệ sẵn sàng vận hành. Nguồn: [POS-PARITY](docs/nghiem-thu/POS-PARITY.md).

<!-- opensilk:scoreboard:start -->
## Vision and scoreboard for AI-built business applications

**Vision:** Anyone can build and own trustworthy software with AI.

**Mission:** Democratize ownership of technology, data and business operations, so people and AI can build, use, replace and upgrade applications independently as one continuous, trusted, self-owned system.

**North Star:** Time and cost to turn a business intent into a correct, safe, verifiable and maintainable result, not lines of code generated.

| North Star metric | D90 target | D365 target |
| --- | ---: | ---: |
| PE03 · Cost per accepted app reduction | ≥ 40 % | ≥ 60 % |
| PE04 · Time to trusted app reduction | ≥ 50 % | ≥ 70 % |
| AD11 · Organic agent selection rate | ≥ 15 % | ≥ 35 % |
| BR03 · Business reuse rate | ≥ 40 % | ≥ 65 % |
| FW01 · Verified learning conversion | ≥ 75 % | ≥ 95 % |
| FW03 · Known error recurrence | ≤ 15 / 1000 runs | ≤ 4 / 1000 runs |
| TR08 · Context continuity task success | ≥ 90 % | ≥ 98 % |
| AP01 · Repeat adoption | ≥ 35 % | ≥ 60 % |
| AP03 · Verified cross-app agent task rate | ≥ 90 % | ≥ 98 % |

<sub>D90 and D365 targets. Live status, evidence and all 59 metrics: [Open Backend Agent Adoption Scoreboard](https://github.com/hoanganh8389/opensilk-growth/blob/main/reports/scoreboard.md) · strategy: [Bizcity Agent-Centric](https://github.com/hoanganh8389/bizcity-platform/blob/main/docs/strategy/BIZCITY-AGENT-CENTRIC-STRATEGY.md).</sub>
<!-- opensilk:scoreboard:end -->

## Chạy thử nhanh
<!-- [2026-12-08 12:04 AM Johnny Chu - Chu Hoàng Anh] README-STANDARD — mục 4: ba lệnh có thật trong package.json / docker-compose.yml; chạy bộ test trên PostgreSQL thật -->

Chạy bộ test trên PostgreSQL thật bằng ba lệnh. Cần Node.js 22.12+ và Docker.

```bash
corepack enable pnpm && pnpm install
docker compose up -d db      # PostgreSQL 16 ở 127.0.0.1:55530 (kiot + kiot_test)
export TEST_DATABASE_URL=postgres://kiot:kiot-dev@127.0.0.1:55530/kiot_test   # test không có CSDL mặc định
pnpm test                    # test chạy trên kiot_test
```

Muốn mở API và màn bán hàng trên trình duyệt: xem [Chạy API và web](#chạy-api-và-web) bên dưới.

## Trụ cột đã có

| Nhóm chức năng | Tiến độ ghi trong repo ngày 27/12/2026 |
|---|---|
| Bán tại quầy | Có màn React: tìm/quét hàng, nhiều hóa đơn, nhiều hình thức thanh toán, biên nhận, ghi nợ, QR |
| Khách hàng và công nợ | Tra khách, lịch sử mua, thu nợ; thêm/sửa khách và một số nghiệp vụ ở API |
| Khuyến mại và thành viên | Chương trình giảm giá, quà, combo, mua X tặng Y; điểm thành viên mới có API |
| Trả/đổi hàng | Có màn và luật hoàn tiền, trả quà, chênh lệch thanh toán |
| Kho | Có màn tồn, sổ kho, kiểm kho, phiếu chuyển kho; lô/hạn dùng và FEFO có API, gửi lô sang kế toán chưa xong |
| Ca bán, quỹ tiền | Mở/chốt ca, đếm két, sổ quỹ, phiếu nộp ngân hàng, theo dõi chênh lệch |
| Liên thông kế toán | Có ánh xạ và hàng đợi chứng từ, gửi lại, đối soát ngày; chưa đồng nghĩa nghiệm thu ghi sổ Store Day qua toàn hệ |
| Quản trị và phân quyền | Khung Open Backend, dữ liệu theo tenant, giao trục users/roles cho ERP; workspace scope xuyên ứng dụng là mục tiêu tiếp theo |
| CRM, hóa đơn điện tử, báo cáo tài chính | Lộ trình liên thông; sổ cái và báo cáo tài chính thuộc Open Kế toán |

Nguồn: [CHANGELOG](CHANGELOG.md) · [Scoreboard OpenPOS](docs/nghiem-thu/POS-PARITY.md) · [Roadmap](docs/phases/ROADMAP.md) · [Silk quản trị liên thông](docs/silk/identity.erp-authority-axis.silk.md).

## Skill đi kèm và cách dùng
<!-- [2026-12-08 12:04 AM Johnny Chu - Chu Hoàng Anh] README-STANDARD — mục 6: skill công khai, lệnh cài lấy từ README của từng repo -->

Anh em muốn *build a POS system with Claude Code* (hay Cursor, Codex, Gemini CLI) trên nền có sẵn thay vì từ thư mục trống thì dùng các skill này:

| Skill | Dùng khi | Lệnh / prompt mẫu |
| --- | --- | --- |
| [opensilk-erp-kit](https://github.com/hoanganh8389/opensilk-erp-kit) | anh em làm bán hàng, kho, mua hàng nối kế toán và muốn AI dùng lại cái đã có | `node tools/opensilk.mjs install-skill --project ../my-pos` rồi hỏi agent: "Lập kế hoạch dùng lại danh mục, chứng từ, quyền của Open Backend cho POS cửa hàng của tôi" |
| [opensilk-skills](https://github.com/hoanganh8389/opensilk-skills) | anh em muốn agent biết Open Backend có gì trước khi viết mã | `npx skills add hoanganh8389/opensilk-skills --skill opensilk-start` |
| [Excel to Anything](https://github.com/hoanganh8389/excel-to-anything) | bảng hàng hoá, giá, tồn kho đang nằm trong Excel | `npx -y github:hoanganh8389/excel-to-anything extract hang-hoa.xlsx --out .excel-to-anything` |
| [Screenshot to Anything](https://github.com/hoanganh8389/screenshot-to-anything) | anh em có ảnh chụp phần mềm bán hàng đang dùng và muốn dựng lại màn | `npx skills add hoanganh8389/screenshot-to-anything` rồi: "Dựng lại màn bán hàng theo ảnh chụp này trên Open Backend" |
| [Clone Everything](https://github.com/hoanganh8389/clone-everything) | anh em có một trang mô tả quy trình bán của cửa hàng | `npx skills add hoanganh8389/clone-everything` rồi: "Dựng ứng dụng từ tài liệu nghiệp vụ docs/ban-hang.md" |

## Các repo liên quan

| Ứng dụng / nền tảng | Vai trò trong hệ sinh thái |
|---|---|
| [Open-Kiot](https://github.com/hoanganh8389/open-kiot) / [Open POS](https://github.com/hoanganh8389/open-pos) | Vận hành bán lẻ, quầy, kho, ca bán, thanh toán |
| [Open Kế toán](https://github.com/hoanganh8389/open-ketoan) | Lõi quản trị kế toán, chứng từ, công nợ, giá vốn, sổ cái duy nhất và báo cáo |
| [Open Cake](https://github.com/hoanganh8389/open-cake) / [Open CRM](https://github.com/hoanganh8389/open-crm) | CRM, chăm sóc khách hàng, hội thoại, đơn hàng; Open Cake là hướng web, Open CRM là plugin WordPress có điều kiện cấp phép riêng |
| Open Invoice (định hướng) | Liên thông phát hành, điều chỉnh và theo dõi hóa đơn điện tử theo chứng từ gốc |
| [Open Backend](https://github.com/hoanganh8389/open-silk) | Lõi kỹ thuật dùng chung, phân quyền, chứng từ, đồng bộ, kiểm thử và workspace |
| [Open BA](https://github.com/hoanganh8389/open-ba) | Thư viện nghiệp vụ, Silk và kinh nghiệm triển khai có thể tái sử dụng |
| [Open Setup](https://github.com/hoanganh8389/bizcity-open-setup) | Cấp phát, thiết lập và vận hành hệ thống tự chủ |
| [Open Backend ERP Kit](https://github.com/hoanganh8389/opensilk-erp-kit) · [Benchmarks](https://github.com/hoanganh8389/opensilk-benchmarks) | Skill phát triển bằng AI và bằng chứng đo hiệu quả |

**Không chỉ sở hữu một POS. Sở hữu cả hệ thống phần mềm, dữ liệu và số liệu quản trị của doanh nghiệp mình.**

Anh em muốn dùng thử, góp nghiệp vụ hoặc phát triển tính năng: [mở issue](https://github.com/hoanganh8389/open-kiot/issues) hoặc xem [hướng dẫn dành cho dev](docs/HUONG-DAN-DEV.md).

---

## Phần kỹ thuật

### Bất biến

1. **Kế toán tắt, quầy vẫn bán.** Bán = một transaction PostgreSQL (đơn + dòng + thanh toán + chuyển động kho + outbox); gửi chứng từ sau commit.
2. **Một giao dịch không mất, không nhân đôi.** Khoá chống trùng theo ý định người bấm; `docKey@version` ổn định; nhận chứng từ (`pending`) khác ghi sổ (`posted`).
3. **Tiền không dùng float.** `numeric(18,2)` trong DB, bigint / chuỗi thập phân trong mã, làm tròn từng dòng ([ADR-0011](docs/adr/ADR-0011-dong-co-tien.md)).
4. **Mỗi dữ liệu một chủ.** Không đọc DB chéo; danh mục `local` hoặc `ketoan` theo từng tenant.
5. **Lõi trước.** Dùng năng lực có sẵn của Open Backend; thiếu thì đóng góp lên lõi.

### Đọc gì trước

| Tài liệu | Nội dung |
|---|---|
| [docs/brief/](docs/brief/) | Brief nhiệm vụ gốc |
| [docs/research/00-SOURCE-INDEX.md](docs/research/00-SOURCE-INDEX.md) | Nguồn, commit, giới hạn bằng chứng |
| [docs/research/01-legacy-source-inventory.md](docs/research/01-legacy-source-inventory.md) | Hệ cũ đang chạy thế nào (khác brief ở điểm nào) |
| [docs/research/02-retail-business-canon.md](docs/research/02-retail-business-canon.md) | Luật nghiệp vụ bán lẻ, có bằng chứng |
| [docs/research/03-react-reuse-matrix.md](docs/research/03-react-reuse-matrix.md) | Tái dùng React POS |
| [docs/research/04-gap-analysis.md](docs/research/04-gap-analysis.md) | Open Backend / Ketoan / Cake / Setup đáp ứng gì |
| [docs/research/CONFLICTS.md](docs/research/CONFLICTS.md) | Mâu thuẫn và đề xuất xử lý |
| [docs/adr/](docs/adr/) | ADR-0001…0011 (Chấp nhận 2026-12-01) |
| [docs/phases/CAU-HOI-P0.md](docs/phases/CAU-HOI-P0.md) | **15 câu hỏi chốt P0**, mỗi câu có phương án và đề xuất |
| [docs/phases/ROADMAP.md](docs/phases/ROADMAP.md) · [BACKLOG.md](docs/phases/BACKLOG.md) | Lộ trình P0–P8, từng PR |
| [tests/golden/](tests/golden/) | Kịch bản G01–G30 và fixture vàng |

### Bắt đầu làm

Anh em dev đọc **[docs/HUONG-DAN-DEV.md](docs/HUONG-DAN-DEV.md)** rồi nhận việc ở [BACKLOG §Việc sẵn nhận](docs/phases/BACKLOG.md).

### Chạy API và web

```bash
corepack enable pnpm && pnpm install
docker compose up -d db                 # PostgreSQL 16 ở 127.0.0.1:55530 (kiot + kiot_test)
cp .env.example .env                    # đổi KIOT_DEV_KEY; apps/web/.env.local: VITE_KIOT_DEV_KEY=<cùng khoá>
set -a; . ./.env; set +a
env -u DB_SET_ROLE pnpm api:migrate     # migrate + seed chạy bằng chủ CSDL, không SET ROLE
env -u DB_SET_ROLE pnpm api:seed        # đơn vị giả lập "cua-hang-mau"
pnpm api:dev                            # API http://127.0.0.1:8130 (vai kiot_app, RLS bật)
pnpm web:dev                            # web http://127.0.0.1:5180 — màn bán hàng #/ban-hang và quản trị
TEST_DATABASE_URL=postgres://kiot:kiot-dev@127.0.0.1:55530/kiot_test pnpm test   # test trên kiot_test (PostgreSQL thật)
```

### Kiểm

```bash
pnpm typecheck
pnpm kiem-loi                                                 # ghim lõi open-silk (opensilk.lock.json) + sha256
pnpm core:link ../open-silk                                   # máy dev: chạy Kiot trên bản open-silk cạnh bên (bizcity dev link-core); trả: pnpm core:unlink
node tests/conformance/selfcheck.mjs                          # tài liệu bắt buộc + fixture vàng + thuật toán tiền ADR-0011
node ../bizcity-platform/tools/standard-check.mjs --repo .    # khuôn repo
node ../bizcity-platform/tools/spine-check.mjs --manifest bizcity.app.json
node ../bizcity-platform/tools/users-check.mjs --repo .       # quyền / vai (bizcity.authz.json)
```

### Giấy phép

GPL-2.0-or-later — xem [LICENSE](LICENSE).

<!-- bizcity:silk-value:start -->
## Nghiệp vụ và Silk Thread

Tri thức nghiệp vụ của repo được lập chỉ mục theo Silk ID: quy tắc, mã, test, bằng chứng.

| Chỉ số | Số |
|---|---:|
| Silk ID đã lập chỉ mục | 6 |
| Đã hiện thực (khai theo nguồn) | 1 |
| Hiện thực một phần | 5 |
| Mới có đặc tả | 0 |
| Có báo cáo kiểm thử (tài liệu ghi) | 1 |
| Kiểm chứng bằng run_id | 0 |
| Đã nghiệm thu | 0 |
| Đã giải quyết (kiểm chứng + nghiệm thu) | 0 |

| Silk ID | Nghiệp vụ | Mã | Kiểm | Nghiệm thu |
|---|---|---|---|---|
| [identity.erp-authority-axis](docs/silk/identity.erp-authority-axis.silk.md) | Kiot cài một mình hoặc nối Open Kế toán theo trục quản trị | partial | none | not-recorded |
| [retail.counter-scope](docs/silk/retail.counter-scope.silk.md) | Quầy bán theo chi nhánh và người đứng quầy | partial | none | not-recorded |
| [retail.line-money](docs/silk/retail.line-money.silk.md) | Tiền dòng bán lẻ và hoàn tiền từng phần | implemented | reported | not-recorded |
| [retail.sale-return](docs/silk/retail.sale-return.silk.md) | Phiếu trả hàng tại quầy | partial | none | not-recorded |
| [retail.shift-cash](docs/silk/retail.shift-cash.silk.md) | Ca bán theo quầy và đếm két | partial | none | not-recorded |
| [retail.store-cutover](docs/silk/retail.store-cutover.silk.md) | Một người ghi theo cửa hàng khi chuyển từ Open POS | partial | none | not-recorded |

[Danh mục đầy đủ](docs/silk/README.md) · [Index cho máy](docs/silk/index.json)

**Hiệu quả:** chưa đo. Không suy ra tiết kiệm token hay chi phí từ số sợi.
<!-- bizcity:silk-value:end -->

<!-- opensilk:footer:start -->
---

## [KILL SAAS NOW](https://github.com/hoanganh8389/awesome-kill-saas)

**10 minutes. 90% done. If you want.**

Kill one SaaS. Own your business.

- **Own your customers** — [Open Cake](https://github.com/hoanganh8389/open-cake).
- **Own your sales** — [Open-Kiot](https://github.com/hoanganh8389/open-kiot) & [Open POS](https://github.com/hoanganh8389/open-pos).
- **Own your numbers** — [Open-Kế toán](https://github.com/hoanganh8389/open-ketoan).
- **Own your technology** — [Open Backend](https://github.com/hoanganh8389/open-backend).

Start with 90% done. Aim for up to 90% fewer AI tokens.

Tools of the campaign: [Clone Everything](https://github.com/hoanganh8389/clone-everything) · [Excel to Anything](https://github.com/hoanganh8389/excel-to-anything) · [Screenshot to Anything](https://github.com/hoanganh8389/screenshot-to-anything) · [HTML to Anything](https://github.com/hoanganh8389/html-to-anything) · [AgentLess](https://github.com/hoanganh8389/agentless-skill).

**[Powered by Open Backend](https://github.com/hoanganh8389/open-backend).**

⭐ [Star Open Backend on GitHub](https://github.com/hoanganh8389/open-backend) · [Report an issue](https://github.com/hoanganh8389/open-kiot/issues) — Built in the open by the Open Backend maintainers.

## [Bỏ SaaS chỉ trong 10 phút](https://github.com/hoanganh8389/awesome-kill-saas)

**90% đã xong, nếu bạn muốn.**

Bỏ một SaaS. Làm chủ doanh nghiệp của bạn.

- **Sở hữu khách hàng** — [Open Cake](https://github.com/hoanganh8389/open-cake).
- **Sở hữu bán hàng** — [Open-Kiot](https://github.com/hoanganh8389/open-kiot) & [Open POS](https://github.com/hoanganh8389/open-pos).
- **Sở hữu số liệu** — [Open-Kế toán](https://github.com/hoanganh8389/open-ketoan).
- **Sở hữu công nghệ** — [Open Backend](https://github.com/hoanganh8389/open-backend).

Bắt đầu với 90% đã làm sẵn. Hướng tới giảm đến 90% token AI.

Công cụ của chiến dịch: [Clone Everything](https://github.com/hoanganh8389/clone-everything) · [Excel to Anything](https://github.com/hoanganh8389/excel-to-anything) · [Screenshot to Anything](https://github.com/hoanganh8389/screenshot-to-anything) · [HTML to Anything](https://github.com/hoanganh8389/html-to-anything) · [AgentLess](https://github.com/hoanganh8389/agentless-skill).

**[Powered by Open Backend](https://github.com/hoanganh8389/open-backend).**

⭐ [Star Open Backend trên GitHub](https://github.com/hoanganh8389/open-backend) · [Báo lỗi](https://github.com/hoanganh8389/open-kiot/issues) — Được xây dựng công khai bởi nhóm Open Backend.
<!-- opensilk:footer:end -->

<!-- opensilk:contact:start -->
**Contact · Liên hệ:** Johnny Chu (Chu Hoàng Anh)

📞 0931576886 · ✉️ [hoanganh.itm@gmail.com](mailto:hoanganh.itm@gmail.com) · [x.com/hlvchu](https://x.com/hlvchu) · [x.com/johnnychubiz](https://x.com/johnnychubiz) · [bizcity.vn](https://bizcity.vn)
<!-- opensilk:contact:end -->
