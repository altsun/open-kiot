# Mẫu intake: dùng lại tri thức đã có ở repo khác

<!-- [2026-12-27 10:04 AM Johnny Chu - Chu Hoàng Anh] PHASE-009 G10/G11 — mẫu intake cho open-kiot: tra thư viện, REUSE có ghim version, báo cáo intake vào sổ bằng chứng, kiểm M4 xuyên repo -->

Dùng mẫu này khi một việc của Kiot chạm nghiệp vụ mà open-ketoan (hay repo khác) có thể đã giải. Mục tiêu: **đọc lại thay vì nghiên cứu lại**, và để lại bằng chứng mà máy đếm được (M4 `proven_cross_repo` ở repo nguồn, trụ Business Silk của Universal Inheritance Scoreboard ở Open BA).

Các bước dưới đây đã chạy trọn trên một bản nháp của open-kiot (mục cuối). Chưa có việc thật nào của Kiot đi hết đường này.

## Cần có

| Thứ | Bản | Vì sao |
|---|---|---|
| bizcity-platform | `main` ≥ `3602107` | G10: `intake start` luôn tra thư viện đã ký, kể cả khi sợi của Kiot đã khớp |
| open-silk `@bizcity/testing` | `main` ≥ `e9302cf`, hoặc bản phát hành sau 0.9.15 | G11: `bizcity-evidence run --attach` đưa báo cáo intake vào sổ |
| `.gitignore` | đã có `.bizcity/` và `output/` | sổ cục bộ và tệp báo cáo không làm lượt chạy thành `dirty` |

Gọi thẳng `node <bizcity-platform>/tools/silk.mjs …`. `bizcity tool run intake.start` với bản công cụ ghim cũ không nhận `--library`.

Trong các lệnh dưới, `P` là thư mục bizcity-platform, `EV` là `npx bizcity-evidence` (hoặc `node <open-silk>/packages/testing/bin/bizcity-evidence.mjs` khi bản phát hành chưa có `--attach`).

## 1. Tra trước khi viết mã

```bash
node $P/tools/silk.mjs intake start --repo . --task <MÃ> --ref <phiếu> --target main \
  --query "<ý định nghiệp vụ, một câu>" --decision <REUSE|EVOLVE|CREATE|NO-OP> [--ids <id>] --library $P
```

Đọc dòng `library.search`:

- `ALSO_IN_LIBRARY` / `LIBRARY_ONLY`: repo khác đã có sợi. Đọc nó trước: `node $P/tools/silk.mjs library <owner/repo:id> --library $P --level context`.
- `NOT_FOUND`: không có trong thư viện đã ký. Thư viện chỉ có sợi đã công bố; sợi chưa công bố (vd `open-ketoan:sales.pos-store-day-realtime`) phải đọc thẳng ở repo nguồn.

Commit **riêng** tệp `docs/silk/intake/<MÃ>.json` trước commit mã đầu tiên.

## 2. Chọn quyết định

| Tình huống ở Kiot | Quyết định | Ví dụ |
|---|---|---|
| Luật nghiệp vụ đã có ở repo khác, Kiot làm theo không đổi | `REUSE owner/repo:id` | NI-AT-6 ghi sổ đúng một lần ⇒ `hoanganh8389/open-ketoan:accounting.posting-traceability` |
| Kiot thêm phần riêng lên luật đã có | `EVOLVE` sợi của Kiot + `REUSE` sợi nguồn trong cùng PR | R0-MONEY: `retail.line-money` dựa trên `open-ketoan:sales.pos-line-money` (lúc đó intake không thấy sợi nguồn; G10 sửa chỗ này) |
| Chưa ai có | `CREATE` | SR-K4 `retail.store-cutover` |
| Không chạm luật nghiệp vụ | `NO-OP` | SR-K1 gắn cổng đăng nhập lõi |

Không chép luật của repo khác vào sợi Kiot. Kiot chỉ trỏ tới (`extends` / REUSE).

## 3. Khai trong PR

Dòng cuối mô tả PR, **ghim version** và quy tắc đã dùng (thiếu version thì M4 không tính):

```text
Silk: REUSE hoanganh8389/open-ketoan:accounting.posting-traceability@0.1.1 R02
```

Version là bản trong thư viện đã ký (`silk.mjs library <id>` in ra).

## 4. Chạy test qua sổ

Lượt test phải do máy ghi, trên commit sạch, PASS (R-VR-3): `npx bizcity-test run` hoặc `$EV run --kind test -- <lệnh test>`. Ghi lại `run_id`.

## 5. Ghi báo cáo intake vào sổ

```bash
$EV run --kind acceptance --report off --name intake-<MÃ> --attach output/native-intake-report.json -- \
  node $P/tools/silk.mjs intake report --repo . --task <MÃ> --base <base> --head HEAD --pr <số PR> \
  --contributor <login> --mode native-contributor --runs <run_id test> --compare CLEAR \
  --manual <sợi viết tay>,<lần duyệt>,<lần hỏi lại> --body "<mô tả PR>" --out output/native-intake-report.json
```

Ba số `--manual` khai thật, kể cả 0.

## 6. Công bố sổ cùng repo

Chép nguyên thư mục lượt (không sửa byte nào): `.bizcity/evidence/runs/<run_id>/` → `docs/trust/bien-nhan/runs/<run_id>/`, cả lượt test lẫn lượt acceptance. Mục nghiệm thu nào được lượt đó chứng minh thì ghi `run_id` vào `docs/nghiem-thu/SR-ACCEPTANCE.json`. Open BA chỉ tính `verified` khi biên nhận ở đây hợp lệ.

## 7. Kiểm lại

```bash
node $P/tools/silk.mjs maturity --repo <open-ketoan> --with hoanganh8389/open-kiot=. \
  --evidence hoanganh8389/open-kiot=docs/trust/bien-nhan --library $P --silk <id nguồn> --json
```

Cổng M4 của sợi nguồn phải `PASS`, `proven_cross_repo` ≥ 1. Lý do chặn thường gặp:

| Lý do | Sửa |
|---|---|
| việc không hiện trong `uses` | intake không nêu `owner/repo:id` của sợi nguồn |
| `run … missing, dirty or not PASS` | lượt test chạy khi còn tệp chưa commit / chưa bỏ qua |
| `no verified task report in the ledger` | thiếu bước 5, hoặc sổ chưa đưa vào `--evidence` |
| version rỗng | dòng `Silk: REUSE` thiếu `@<version>` |

Mức chung của sợi vẫn dưới M4 cho tới khi qua M1–M3 (người duyệt, test cho từng quy tắc, check). Đó là đúng luật, không phải lỗi của bước này.

## Đã chạy thử (bản nháp, không tính số thật)

Bản sao open-kiot `306a3e8`, một thay đổi mã giả, platform `3dfcdf9`, open-silk `@bizcity/testing` có `--attach`:

1. `intake start` câu "Ghi sổ qua Accounting Kernel đúng một lần" ⇒ `silk.find` khớp nhầm `retail.store-cutover`, `library.search ALSO_IN_LIBRARY: hoanganh8389/open-ketoan:accounting.posting-traceability`.
2. Lượt test PASS, lượt acceptance PASS có artifact `native-intake-report.json`.
3. `maturity` của open-ketoan: cổng M4 của `accounting.posting-traceability` PASS, `proven_cross_repo` 1, việc `DEMO-AT6` `cross_repo: true`, `version: 0.1.1`.
