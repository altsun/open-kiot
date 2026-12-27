---
silk: bizcity_silk_thread@1
id: retail.stock-report
title: Báo cáo tồn, sổ kho và thẻ kho
intent: Mọi con số tồn trên báo cáo đọc từ đúng một sổ chuyển động của Kiot: tồn đầu cộng các cột trong kỳ luôn bằng tồn cuối, thẻ kho luỹ kế tới đúng số dư, người xem chỉ thấy kho thuộc phạm vi của mình.
keywords: [bao-cao-ton, so-kho, the-kho, ton-dau, ton-cuoi, phat-sinh, stock-ledger]
version: 0.1.1
language: vi
repo: hoanganh8389/open-kiot
commit: 151e4f469262ef125865fd0de5c864118d5ab724
updated: 2026-12-27
origin: retrospective
spec: proposed
implementation: partial
verification: none
acceptance: not-recorded
sharing: repo
related: [retail.stock-transfer, retail.counter-scope]
contributors: [gh:Thuy2k, gh:H-Joyy]
---

<!-- sinh bằng silk.mjs new (việc L4-TON); trạng thái để mức thấp nhất, nâng khi có bằng chứng -->

# Silk — Báo cáo tồn, sổ kho và thẻ kho

## Ý định

Mọi con số tồn trên báo cáo đọc từ đúng một sổ chuyển động của Kiot: tồn đầu cộng các cột trong kỳ luôn bằng tồn cuối, thẻ kho luỹ kế tới đúng số dư, người xem chỉ thấy kho thuộc phạm vi của mình.

## Quy tắc hiện hành

| ID | Quy tắc | Nguồn |
|---|---|---|
| R01 | Tồn đầu cộng các cột trong kỳ bằng tồn cuối; huỷ đơn, hoàn xuất và bỏ nhận trừ ngược đúng cột đã ghi, lý do lạ vào cột Khác chứ không mất | `packages/retail-kernel/src/bao-cao-ton.ts#ledgerLine` |
| R02 | Thẻ kho liệt kê từng chuyển động cũ tới mới, luỹ kế từ tồn đầu tới đúng số dư; mở được chứng từ gốc của dòng khi chứng từ đó đã ghi vào kho đang xem | `packages/retail-kernel/src/bao-cao-ton.ts#runningStock` · `apps/api/src/ton-kho/chung-tu.ts#chungTuAction` |
| R03 | Ngày của chuyển động tính theo giờ Việt Nam; kỳ bỏ trống là hôm nay; từ ngày sau đến ngày thì báo lỗi, không tự đảo | `apps/api/src/ton-kho/nap.ts#tongTheoKy` · `apps/api/src/ton-kho/bao-cao.ts` |
| R04 | Báo cáo tồn có mọi mã còn tồn khác 0 hoặc đang trên đường tới kho, kể cả mã đã ngừng dùng; phần đang đi là số xuất trừ số đã nhận còn hiệu lực | `apps/api/src/ton-kho/nap.ts#tonHienTai` |
| R05 | Tồn đọc theo ĐVT tỉ lệ lớn nhất kèm phần lẻ theo ĐVT nhỏ nhất, số âm giữ dấu; số lượng không qua số thực | `packages/retail-kernel/src/bao-cao-ton.ts#saleQty` · `packages/retail-kernel/src/bao-cao-ton.ts#stockUnitOf` |
| R06 | Phạm vi là các kho có quầy của chi nhánh, tách dòng theo kho; kho tổng không gắn quầy chỉ người không bị giới hạn chi nhánh xem được; báo cáo không mang giá vốn | `apps/api/src/ton-kho/nap.ts#phamVi` |
| R07 | Hàng có ghi trong kỳ mà các cột bù trừ về 0 vẫn nằm trong danh sách kiểm đặc biệt | `packages/retail-kernel/src/bao-cao-ton.ts#movedSummary` · `apps/api/src/ton-kho/bao-cao.ts#phatSinhAction` |

## Ghi công

- gh:Thuy2k, gh:H-Joyy — làm ra luật trong hoanganh8389/open-pos@104b3075

## Lịch sử

- 2026-12-27: đọc lại sau L4-XUAT-DC: phiếu xuất điều chỉnh có cột riêng Xuất ĐC (trước đây luôn 0), luật R01 giữ nguyên.
- 2026-12-27: hồi cứu (origin retrospective) từ hoanganh8389/open-pos@104b3075; không tính là bằng chứng native (UIU-05b).

## Kiểm chứng

| Quy tắc | Vai | Tệp | Ca |
|---|---|---|---|
| R01 | positive | `apps/api/test/ton-kho-bao-cao.test.ts` | sổ kho hôm nay: tồn đầu, từng cột, tồn cuối; phiếu huỷ trừ lại cột xuất nội bộ, không thành nhập |
| R01 | negative | `packages/retail-kernel/test/bao-cao-ton.test.ts` | mỗi lý do vào đúng cột; huỷ đơn, hoàn chuyển trừ ngược cột đã ghi; tồn đầu + các cột = tồn cuối |
| R01 | positive | `packages/retail-kernel/test/xuat-dieu-chinh.test.ts` | sổ kho: phiếu vào cột Xuất ĐC, huỷ phiếu trừ lại đúng cột đó, không lẫn với kiểm kê |
| R02 | positive | `apps/api/test/ton-kho-bao-cao.test.ts` | thẻ kho: từng lần ghi có số phiếu, luỹ kế tới tồn cuối, tồn đầu cuối từng kho khớp sổ kho và số dư |
| R02 | negative | `apps/api/test/ton-kho-bao-cao.test.ts` | chứng từ gốc của dòng thẻ kho: đơn bán, phiếu trả, phiếu chuyển, kiểm kê; phiếu không ghi vào kho đang xem ⇒ 404 |
| R03 | positive | `apps/api/test/ton-kho-bao-cao.test.ts` | chuyển động 23:30 và 00:30 giờ Việt Nam thuộc hai ngày |
| R03 | negative | `apps/api/test/ton-kho-bao-cao.test.ts` | kỳ trong quá khứ chỉ thấy tồn lúc đó; kỳ gồm ngày nhập đầu thì tồn đầu 0; ngày ngược, ngày không có ⇒ 400 |
| R04 | positive | `apps/api/test/ton-kho-bao-cao.test.ts` | hàng đang về mà kho chưa có tồn vẫn có dòng; bán hết thì hết dòng |
| R04 | negative | `apps/api/test/ton-kho-bao-cao.test.ts` | mặt hàng đã ngừng dùng mà còn tồn vẫn nằm trong báo cáo, sổ kho, thẻ kho |
| R05 | positive | `packages/retail-kernel/test/bao-cao-ton.test.ts` | ĐVT đọc tồn = tỉ lệ lớn nhất; giá suy từ thùng làm tròn đồng |
| R05 | negative | `packages/retail-kernel/test/bao-cao-ton.test.ts` | SL theo ĐVT bán: đủ thùng, lẻ, âm, chỉ ĐVT nhỏ nhất (golden open-pos) |
| R06 | positive | `apps/api/test/ton-kho-bao-cao.test.ts` | báo cáo tồn: mỗi mã × kho một dòng, kho của quầy trước; đang về, giá theo ĐVT nhỏ nhất, quy ra thùng; không số vốn |
| R06 | negative | `apps/api/test/ton-kho-bao-cao.test.ts` | kho tổng chỉ người không giới hạn chi nhánh; chi nhánh khác, không quyền ⇒ 403; nhiều chi nhánh phải chọn; cửa hàng khác không thấy |
| R07 | positive | `apps/api/test/ton-kho-bao-cao.test.ts` | phát sinh: chỉ mã có ghi trong kỳ, kèm tóm tắt |
| R07 | negative | `packages/retail-kernel/test/bao-cao-ton.test.ts` | tóm tắt phát sinh: chỉ cột khác 0; ghi rồi bù trừ hết vẫn báo đã qua tay |

## Nguồn

- `packages/retail-kernel/src/bao-cao-ton.ts`
- `apps/api/src/ton-kho/chung-tu.ts`
- `apps/api/src/ton-kho/nap.ts`
- `apps/api/src/ton-kho/bao-cao.ts`
- Nguồn luật: `hoanganh8389/open-pos@104b3075:functions/class-tgs-pos-bctk-sales-service.php` (ledger, moved_skus, stock_card, doc_detail), `hoanganh8389/open-pos@104b3075:react/src/api/khoKetoan.ts`, `hoanganh8389/open-pos@104b3075:react/src/api/khoTheoKho.ts`

## Khác hệ cũ

- OpenPOS đọc tồn từ `local_ledger` cộng chuyển kho toàn chuỗi; Kiot chỉ đọc `kiot_stock_move` và `kiot_stock_balance`, nên huỷ đơn và hoàn xuất trừ ngược cột thay vì hiện thành nhập.
- Màn React mới của OpenPOS đã bỏ cột hàng đang đi; Kiot giữ vì tồn chuyển kho cần nó.
- Kho dùng chung cho hai chi nhánh hiện nguyên tồn ở cả hai báo cáo; không chia theo chi nhánh.
- Chưa có: cột tồn tối đa và cần nhập (theo lát định mức tồn), xuất Excel, lô và hạn dùng. Cột Nhập, Xuất trả, Xuất điều chỉnh luôn 0 vì Kiot chưa có chứng từ sinh ra chúng.
