# Open-Kiot 2.0

<!-- [2026-12-08 12:04 AM Johnny Chu - Chu Hoàng Anh] README-STANDARD — owner 2026-12-07: English edition of the README, same eight sections and voice as README.md (Vietnamese stays the primary document) -->

[Tiếng Việt](README.md) · **English**

<!-- [2026-12-27 07:49 PM Johnny Chu - Chu Hoàng Anh] OWNER-LETTER — lời của chủ dự án đặt đầu README (chủ 2026-12-27): tự chủ mã nguồn, dữ liệu, công nghệ; cam kết hỗ trợ miễn phí 100% -->
> I build open-ketoan, open-cake, open-kiot and dozens of other applications so that businesses can **fully own their source code, data and technology, and use AI to customize the software to their own needs.**
>
> From sales, CRM, inventory and e-invoicing to accounting, everything aims to run automatically, seamlessly and end to end on one unified accounting core.
>
> If any store or retail chain wants to adopt it, I **COMMIT to 100% free support** — from consulting and installation to updates and changes — until the system runs stably and is usable in real operations.
>
> — **Johnny Chu (Chu Hoàng Anh)** · 📞 0931576886 · ✉️ [hoanganh.itm@gmail.com](mailto:hoanganh.itm@gmail.com)

<!-- [2026-12-27 07:39 PM Johnny Chu - Chu Hoàng Anh] README-ERP — định vị hệ sinh thái một sổ, cập nhật trạng thái theo CHANGELOG và POS-PARITY. -->

<!-- [2026-12-27 07:49 PM Johnny Chu - Chu Hoàng Anh] README-ERP — owner 2026-12-27: opening rewritten for business owners and developers; leads with the end-to-end open-source ERP ecosystem (comparison table, what owners and developers get) -->
**Open-source point-of-sale software for Vietnamese stores and store chains, and one piece of an end-to-end open-source ERP: customers, sales, inventory, invoicing and accounting run on one core and post to one ledger.**

**Configure once. Independent applications. Consistent numbers.**

### How is it different from a regular POS?

Many stores run one tool per job: one to sell, one for customers, an Excel file for stock, and at month end the accountant types it all again into the accounting software. The numbers drift apart, data is entered twice, and it all lives on somebody else's servers.

Open-Kiot does not stand alone. It is designed to run with the other open-source applications as **one unified ERP**, with **one authoritative accounting ledger per legal entity**: [Open Kế toán](https://github.com/hoanganh8389/open-ketoan). Open-Kiot is the till end of the **order-to-ledger** flow and Open Kế toán is the **open source retail accounting** end; together they make accounting-connected business software.

| | Standalone POS software | Open-Kiot in the Open ecosystem |
|---|---|---|
| Data and source code | Held by the vendor | On your own server, and you keep the source code |
| Accounting | Export a file, the accountant re-enters it | Sales documents go to Open Kế toán and post to one ledger |
| Customers, stock, invoices | One tool each, reconciled by hand | Shared data and document standards, connected through APIs |
| Users and permissions | Set up again in every tool | Aim: set up once; Kiot already delegates users and roles to Open Kế toán |
| Changing it to fit how you sell | Depends on the vendor's roadmap | Change it yourself, or have AI change it on an existing foundation |
| Cost | Monthly subscription per store | Open source, GPL-2.0-or-later; you pay for your own servers and operations |

### What store owners get

- **The till never waits for accounting.** A sale is recorded at the till first and the accounting document is sent after; if the accounting connection drops, the till keeps selling and the documents are delivered later.
- **Numbers that agree.** Revenue, stock, receivables and cost of goods come from the same source documents into the same ledger, with no re-entry.
- **Your data stays yours.** Install it yourself, back it up yourself, change who runs it without losing data.
- **Grow without switching software.** Add CRM, inventory, e-invoicing and accounting when you need them; each application runs on its own and joins the same system.

### What developers get

- **No rebuilding the foundation.** Sign-in, permissions, per-tenant data isolation, documents and catalogs come from the [Open Backend](https://github.com/hoanganh8389/open-silk) core.
- **Business rules already written and tested.** Line money, returns and exchanges, shifts and the cash drawer are written as Silk Threads and checked by tests on real PostgreSQL.
- **Accounting through a contract.** You do not write a ledger: Open Kế toán is the only place that posts, and Kiot sends documents through a queue with retries and reconciliation.
- **AI development on a foundation.** Claude Code, Cursor and Codex read AGENTS.md and the Silks before writing code, so they guess less, rework less and spend fewer tokens.


### One-ledger ecosystem — from customers to financial reports

```mermaid
flowchart TD
    CRM["Open Cake / CRM · Customers and orders"]
    KIOT["Open-Kiot / Open POS · Sales"]
    INV["Open Invoice · Invoicing (planned)"]
    STOCK["Inventory / Purchasing · Documents"]
    AUDIT["Store Day · Day-end reconciliation (target)"]
    GL["Open Kế toán · One ledger per legal entity"]
    REPORT["Receivables · COGS · Profit · Reports"]
    CRM --> KIOT
    KIOT --> AUDIT
    STOCK --> AUDIT
    KIOT --> INV
    INV --> AUDIT
    AUDIT --> GL
    GL --> REPORT
```

*Target ecosystem architecture:* applications record business transactions at source; every document has a stable identity and explicit status; Store Day reconciles and controls transactions before the Accounting Kernel posts them. No application creates a second accounting ledger. Invoices, catalogs and permissions are connected through contracts rather than repeatedly entered in separate systems.

**Example: a ten-store chain:** CRM order → sell and collect payment in Kiot → reconcile stock, payments, receivables and invoice documents → close the store day → post in Open Kế toán → review revenue, cost of goods and branch performance from consistent numbers. This is the target workflow; each integration is accepted against the [roadmap](docs/phases/ROADMAP.md) and [OpenPOS parity scoreboard](docs/nghiem-thu/POS-PARITY.md).

> **Project status (2026-12-27):** Open-Kiot 2.0 is under development on Open Backend 0.9.18. The [CHANGELOG](CHANGELOG.md) records sales, returns/exchanges, inventory, cash-book, debt collection and stock-transfer screens, an accounting document delivery queue and authority-axis permissions. Some features are API-only; full invoicing, CRM and Store Day integration still needs acceptance. See the [progress evidence](docs/nghiem-thu/POS-PARITY.md) before operational deployment.

<!-- [2026-12-14 08:36 PM Johnny Chu - Chu Hoàng Anh] BIZ-SPEC-CORE — entry for assistants that only get the repo link -->
**Where to start:**

| You want to | Open first |
|---|---|
| Get a **business specification**, flow or mockup: counter sales, shifts, promotions, returns, store day-end | [AI-DOC-TRUOC-KHI-VIET-TAI-LIEU-NGHIEP-VU/](AI-DOC-TRUOC-KHI-VIET-TAI-LIEU-NGHIEP-VU/README.md) (required; 20-section template, [English edition](https://github.com/hoanganh8389/open-silk/blob/main/skills/business-specification/TEMPLATE.md)) |
| Change the code | [AGENTS.md](AGENTS.md) |

No code needed. Paste into ChatGPT or Claude: *"https://github.com/hoanganh8389/open-kiot — research this repo and write a business specification to cash count at shift close, using the repo's 20-section template. Show the flow and mockups, and mark what is missing in red."*

<!-- opensilk:campaign:start -->
<p align="center"><a href="https://github.com/hoanganh8389/awesome-kill-saas"><img src="https://raw.githubusercontent.com/hoanganh8389/opensilk-growth/main/brand/kill-saas-now.svg" alt="KILL SAAS NOW. 10 minutes. 90% done. If you want." width="720"></a></p>

**KILL SAAS NOW. 10 minutes. 90% done. If you want.**

**Kill one SaaS. Own your business.**

- **Own your customers** — [Open Cake](https://github.com/hoanganh8389/open-cake).
- **Own your sales** — [Open-Kiot](https://github.com/hoanganh8389/open-kiot) & [Open POS](https://github.com/hoanganh8389/open-pos).
- **Own your numbers** — [Open-Kế toán](https://github.com/hoanganh8389/open-ketoan).
- **Own your technology** — [OpenSilk](https://github.com/hoanganh8389/open-silk).

**This repo: Kill Retail SaaS. Own Your Sales.**

<sub>Kill means ending a subscription by choice, after you migrate, back up and accept the result. Keep your SaaS if it is the right choice.</sub>
<!-- opensilk:campaign:end -->

<!-- opensilk:value:start -->
> **AI has intelligence. Silks give it experience.**
>
> **Agent Less. Build More.** Why pay AI to solve the same problem twice?
>
> - **Less Rebuilding:** reuse the OpenSilk foundation.
> - **Less Rewriting:** reuse capabilities from Open BA.
> - **Less Rediscovery:** reuse business knowledge through Silk Threads.
>
> **This repo — Less Rediscovery:** retail pricing and store selling rules.
>
> [Try AgentLess Skill](https://github.com/hoanganh8389/agentless-skill#quick-start) · [OpenSilk](https://github.com/hoanganh8389/open-silk) · [Open BA](https://bizcity.vn/open-library/) · [See the benchmarks](https://github.com/hoanganh8389/opensilk-benchmarks/blob/main/BENCHMARKS.md)
>
> **OpenSilk — The open-source Neuralese framework for accumulating real-world business expertise for AI-built, accounting-connected software.** Open Neuralese, our open semantic standard for helping AI agents find and reuse business knowledge and capabilities, is a draft today. Correct books. Your own data.
<!-- opensilk:value:end -->

## The pain, and why Dual Trust

AI can build a sales app very fast. But an app that runs is not necessarily correct about stock, debt, cost of goods and profit.

| Technical Trust · Open Backend Core | Business Trust · Business Specs + Open-Kế Toán |
| --- | --- |
| Security | Business standards |
| Data integrity | Correct stock figures |
| Permissions | Correct revenue and expenses |
| Transaction safety | Document traceability |
| Upgradability | Ledger reconciliation |
| System recovery | Accounting controls |
| SelfCheck & SelfFix | Basis for tax reports |

<sub>Every check runs in the open: see each one on the [Trust Scoreboard](https://github.com/hoanganh8389/open-silk/blob/main/docs/trust/TRUST-SCOREBOARD.md).</sub>

A POS is where money touches software most often in a day, so Open-Kiot splits the work clearly:

- **Technical side** comes from the Open Backend core: roles and permissions, per-tenant isolation with row-level security, duplicate-submit protection with `Idempotency-Key`, catalog, documents, and the core version pinned by sha256.
- **Business side:** Kiot owns the till's sales; **Open-Kế Toán is the only place that posts to the ledger**. Money never uses floats, rounding is per line, and tax codes and payment methods follow Open-Kế Toán's shapes from day one, so connecting accounting later does not mean redoing tables.


## How much time you save

Time to a first working version of the main workflow (real persistence, acceptance tests passing):

| Software | From scratch (estimate) | Open Backend, no skill (target) | Open Backend + skill (target) |
| --- | --- | --- | --- |
| Business accounting | 4–8 weeks | 1–2 weeks | 1–3 days |
| Inventory management | 2–4 weeks | 3–5 days | 4–8 hours |
| Pawn shop | 3–5 weeks | about 1 week | 1–2 days |
| Fashion and clothing store | 3–6 weeks | about 1 week | 1–2 days |
| CRM and customer care | 2–4 weeks | 3–5 days | 4–8 hours |
| One Excel file into an app | 1–2 weeks | 1–2 days | 1–2 hours |
| One business document into a simple app | 1–2 weeks | about 1 day | 10 minutes |

Not included: staff training, initial data entry, bank/tax/shipping integrations, accountant review, server deployment, safety controls before real operations.

Targets for the first working version of the main workflow, Open Backend's "90%" included. Method and runs: [opensilk-benchmarks](https://github.com/hoanganh8389/opensilk-benchmarks).

Recorded on 2026-12-27: **437/1,351 OpenPOS capabilities have tests included in the latest passing runs (32.3%)**, with 360 mapped to Silk (26.6%). This is parity evidence, not production readiness. Source: [POS-PARITY](docs/nghiem-thu/POS-PARITY.md).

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

<sub>D90 and D365 targets. Live status, evidence and all 59 metrics: [OpenSilk Agent Adoption Scoreboard](https://github.com/hoanganh8389/opensilk-growth/blob/main/reports/scoreboard.md) · strategy: [Bizcity Agent-Centric](https://github.com/hoanganh8389/bizcity-platform/blob/main/docs/strategy/BIZCITY-AGENT-CENTRIC-STRATEGY.md).</sub>
<!-- opensilk:scoreboard:end -->

## Quick start

Run the test suite (money engine, permissions, catalog, sales schema) on real PostgreSQL in three commands. You need Node.js 22.12+ and Docker.

```bash
corepack enable pnpm && pnpm install
docker compose up -d db      # PostgreSQL 16 on 127.0.0.1:55530 (kiot + kiot_test)
export TEST_DATABASE_URL=postgres://kiot:kiot-dev@127.0.0.1:55530/kiot_test   # tests have no default database
pnpm test                    # tests run on kiot_test
```

To open the API and the sales screen in a browser, see [Run the API and web](#run-the-api-and-web) below.

## Pillars already in place

| Capability | Repository status on 2026-12-27 |
|---|---|
| Counter sales | React screen: search/scan, multiple carts, split payments, receipts, credit sales, QR |
| Customers and receivables | Customer lookup, purchase history, debt collection; customer editing and some flows are API-only |
| Promotions and loyalty | Discounts, gifts, bundles, buy X get Y; loyalty points are API-only |
| Returns and exchanges | Screens and refund, gift-return and payment-difference rules |
| Inventory | Stock views, stock ledger, stock counts, transfers; batches/expiry and FEFO are API-only, accounting batch sync incomplete |
| Shifts and cash | Open/close shifts, cash counts, cash book, bank deposits, discrepancies |
| Accounting integration | Document mapping and delivery queue, retries, daily reconciliation; this is not yet full Store Day posting acceptance |
| Management and permissions | Open Backend, tenant isolation, ERP user/role authority; cross-app workspace scope is a next target |
| CRM, electronic invoices, financial reports | Integration roadmap; financial ledger and reports belong to Open Kế toán |

Sources: [CHANGELOG](CHANGELOG.md) · [OpenPOS scoreboard](docs/nghiem-thu/POS-PARITY.md) · [Roadmap](docs/phases/ROADMAP.md) · [Authority-axis Silk](docs/silk/identity.erp-authority-axis.silk.md).

## Skills and how to use them

If you want to build a POS system with Claude Code (or Cursor, Codex, Gemini CLI) on a foundation instead of a blank folder, use these:

| Skill | Use it when | Command / sample prompt |
| --- | --- | --- |
| [opensilk-erp-kit](https://github.com/hoanganh8389/opensilk-erp-kit) | you build sales, stock or purchasing tied to accounting and want the agent to reuse what exists | `node tools/opensilk.mjs install-skill --project ../my-pos`, then ask: "Plan how to reuse Open Backend's catalog, documents and permissions for my store POS" |
| [opensilk-skills](https://github.com/hoanganh8389/opensilk-skills) | you want the agent to know what Open Backend has before it writes code | `npx skills add hoanganh8389/opensilk-skills --skill opensilk-start` |
| [Excel to Anything](https://github.com/hoanganh8389/excel-to-anything) | your items, prices and stock live in Excel | `npx -y github:hoanganh8389/excel-to-anything extract items.xlsx --out .excel-to-anything` |
| [Screenshot to Anything](https://github.com/hoanganh8389/screenshot-to-anything) | you have screenshots of the POS you use today and want to rebuild its screens | `npx skills add hoanganh8389/screenshot-to-anything`, then: "Rebuild this checkout screen on Open Backend from the screenshot" |
| [Clone Everything](https://github.com/hoanganh8389/clone-everything) | you have one page describing how your store sells | `npx skills add hoanganh8389/clone-everything`, then: "Build the app from the business document docs/sales.md" |

## Related repositories

| Application / foundation | Role in the ecosystem |
|---|---|
| [Open-Kiot](https://github.com/hoanganh8389/open-kiot) / [Open POS](https://github.com/hoanganh8389/open-pos) | Retail operations, tills, stock, shifts and payments |
| [Open Kế toán](https://github.com/hoanganh8389/open-ketoan) | Management accounting, documents, receivables, cost of goods, authoritative ledger and reporting |
| [Open Cake](https://github.com/hoanganh8389/open-cake) / [Open CRM](https://github.com/hoanganh8389/open-crm) | CRM, customer care, conversations and orders; web and WordPress variants; the WordPress plugin has separate license terms |
| Open Invoice (planned) | Issue, adjust and track electronic invoices against source documents |
| [Open Backend](https://github.com/hoanganh8389/open-silk) | Shared technical foundation, permissions, documents, synchronization, testing and workspaces |
| [Open BA](https://github.com/hoanganh8389/open-ba) | Reusable business knowledge, Silk Threads and implementation experience |
| [Open Setup](https://github.com/hoanganh8389/bizcity-open-setup) | Provision and operate self-owned systems |
| [Open Backend ERP Kit](https://github.com/hoanganh8389/opensilk-erp-kit) · [Benchmarks](https://github.com/hoanganh8389/opensilk-benchmarks) | AI development skills and efficiency evidence |

**Own more than a POS. Own your entire business software, data and financial numbers.**

To try the project, contribute business knowledge or develop a feature, [open an issue](https://github.com/hoanganh8389/open-kiot/issues) or see the [developer guide](docs/HUONG-DAN-DEV.md).

---

## Technical details

### Invariants

1. **Accounting offline, the till still sells.** A sale is one PostgreSQL transaction (order + lines + payments + stock moves + outbox); documents are sent after commit.
2. **No sale is lost or duplicated.** The dedup key follows the cashier's intent; `docKey@version` is stable; a document received (`pending`) is not the same as posted (`posted`).
3. **Money never uses floats.** `numeric(18,2)` in the database, bigint / decimal strings in code, rounding per line ([ADR-0011](docs/adr/ADR-0011-dong-co-tien.md)).
4. **Every piece of data has one owner.** No cross-database reads; the catalog is `local` or `ketoan` per tenant.
5. **Core first.** Use what Open Backend already has; contribute to the core when it is missing.

### Read first (documents are in Vietnamese)

| Document | Content |
|---|---|
| [docs/brief/](docs/brief/) | original task brief |
| [docs/research/00-SOURCE-INDEX.md](docs/research/00-SOURCE-INDEX.md) | sources, commits, limits of the evidence |
| [docs/research/02-retail-business-canon.md](docs/research/02-retail-business-canon.md) | retail business rules, with evidence |
| [docs/research/04-gap-analysis.md](docs/research/04-gap-analysis.md) | what Open Backend / Ketoan / Cake / Setup already cover |
| [docs/adr/](docs/adr/) | ADR-0001…0011 (accepted 2026-12-01) |
| [docs/phases/ROADMAP.md](docs/phases/ROADMAP.md) · [BACKLOG.md](docs/phases/BACKLOG.md) | roadmap P0–P8, PR by PR |
| [docs/HUONG-DAN-DEV.md](docs/HUONG-DAN-DEV.md) | developer handbook |
| [tests/golden/](tests/golden/) | scenarios G01–G30 and golden fixtures |

### Run the API and web

```bash
corepack enable pnpm && pnpm install
docker compose up -d db                 # PostgreSQL 16 on 127.0.0.1:55530 (kiot + kiot_test)
cp .env.example .env                    # change KIOT_DEV_KEY; apps/web/.env.local: VITE_KIOT_DEV_KEY=<same key>
set -a; . ./.env; set +a
env -u DB_SET_ROLE pnpm api:migrate     # migrate + seed run as the database owner, no SET ROLE
env -u DB_SET_ROLE pnpm api:seed        # mock tenant "cua-hang-mau"
pnpm api:dev                            # API http://127.0.0.1:8130 (role kiot_app, RLS on)
pnpm web:dev                            # web http://127.0.0.1:5180 — sales at #/ban-hang and administration
TEST_DATABASE_URL=postgres://kiot:kiot-dev@127.0.0.1:55530/kiot_test pnpm test   # tests on kiot_test (real PostgreSQL)
```

### Checks

```bash
pnpm typecheck
pnpm kiem-loi                                                 # open-silk core pin (opensilk.lock.json) + sha256
pnpm core:link ../open-silk                                   # dev machine: run Kiot on a sibling open-silk checkout; undo: pnpm core:unlink
node tests/conformance/selfcheck.mjs                          # required docs + golden fixtures + ADR-0011 money algorithm
node ../bizcity-platform/tools/standard-check.mjs --repo .    # repo layout
node ../bizcity-platform/tools/spine-check.mjs --manifest bizcity.app.json
node ../bizcity-platform/tools/users-check.mjs --repo .       # permissions / roles (bizcity.authz.json)
```

### License

GPL-2.0-or-later, see [LICENSE](LICENSE).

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
- **Own your technology** — [OpenSilk](https://github.com/hoanganh8389/open-silk).

Start with 90% done. Aim for up to 90% fewer AI tokens.

Tools of the campaign: [Clone Everything](https://github.com/hoanganh8389/clone-everything) · [Excel to Anything](https://github.com/hoanganh8389/excel-to-anything) · [Screenshot to Anything](https://github.com/hoanganh8389/screenshot-to-anything) · [HTML to Anything](https://github.com/hoanganh8389/html-to-anything) · [AgentLess](https://github.com/hoanganh8389/agentless-skill).

**[Powered by OpenSilk](https://github.com/hoanganh8389/open-silk).**

⭐ [Star OpenSilk on GitHub](https://github.com/hoanganh8389/open-silk) · [Report an issue](https://github.com/hoanganh8389/open-kiot/issues) — Built in the open by the OpenSilk maintainers.

## [Bỏ SaaS chỉ trong 10 phút](https://github.com/hoanganh8389/awesome-kill-saas)

**90% đã xong, nếu bạn muốn.**

Bỏ một SaaS. Làm chủ doanh nghiệp của bạn.

- **Sở hữu khách hàng** — [Open Cake](https://github.com/hoanganh8389/open-cake).
- **Sở hữu bán hàng** — [Open-Kiot](https://github.com/hoanganh8389/open-kiot) & [Open POS](https://github.com/hoanganh8389/open-pos).
- **Sở hữu số liệu** — [Open-Kế toán](https://github.com/hoanganh8389/open-ketoan).
- **Sở hữu công nghệ** — [OpenSilk](https://github.com/hoanganh8389/open-silk).

Bắt đầu với 90% đã làm sẵn. Hướng tới giảm đến 90% token AI.

Công cụ của chiến dịch: [Clone Everything](https://github.com/hoanganh8389/clone-everything) · [Excel to Anything](https://github.com/hoanganh8389/excel-to-anything) · [Screenshot to Anything](https://github.com/hoanganh8389/screenshot-to-anything) · [HTML to Anything](https://github.com/hoanganh8389/html-to-anything) · [AgentLess](https://github.com/hoanganh8389/agentless-skill).

**[Powered by OpenSilk](https://github.com/hoanganh8389/open-silk).**

⭐ [Star OpenSilk trên GitHub](https://github.com/hoanganh8389/open-silk) · [Báo lỗi](https://github.com/hoanganh8389/open-kiot/issues) — Được xây dựng công khai bởi nhóm OpenSilk.
<!-- opensilk:footer:end -->

<!-- opensilk:contact:start -->
**Contact · Liên hệ:** Johnny Chu (Chu Hoàng Anh)

📞 0931576886 · ✉️ [hoanganh.itm@gmail.com](mailto:hoanganh.itm@gmail.com) · [x.com/hlvchu](https://x.com/hlvchu) · [x.com/johnnychubiz](https://x.com/johnnychubiz) · [bizcity.vn](https://bizcity.vn)
<!-- opensilk:contact:end -->
