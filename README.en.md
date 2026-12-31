# Open-Kiot 2.0

<!-- [2026-12-31 11:32 PM Johnny Chu - Chu Hoàng Anh] README-OWNER-FIRST — rewritten for store owners: ownership, standalone use, how to choose and start; details moved to docs/ -->

[Tiếng Việt](README.md) · **English**

_An ecosystem that empowers as many Vietnamese businesses as possible to become capable of owning and controlling their technology._

<!-- [2026-12-27 07:49 PM Johnny Chu - Chu Hoàng Anh] OWNER-LETTER — lời của chủ dự án đặt đầu README (chủ 2026-12-27): tự chủ mã nguồn, dữ liệu, công nghệ; cam kết hỗ trợ miễn phí 100% -->
> I build open-ketoan, open-cake, open-kiot and dozens of other applications so that businesses can **fully own their source code, data and technology, and use AI to customize the software to their own needs.**
>
> From sales, CRM, inventory and e-invoicing to accounting, everything aims to run automatically, seamlessly and end to end on one unified accounting core.
>
> If any store or retail chain wants to adopt it, I **COMMIT to 100% free support** — from consulting and installation to updates and changes — until the system runs stably and is usable in real operations.
>
> — **Johnny Chu (Chu Hoàng Anh)** · 📞 0931576886 · ✉️ [hoanganh.itm@gmail.com](mailto:hoanganh.itm@gmail.com)

**Open-source point-of-sale software for Vietnamese stores and store chains, and one piece of an end-to-end open-source ERP: customers, sales, inventory, invoicing and accounting run on one core and post to one ledger.**

**Configure once. Independent applications. Consistent numbers.**

Open-Kiot is designed to run on its own on your infrastructure. When you need them, you can connect Open Kế toán (accounting) or a CRM without replacing your point of sale.

**[Open Kiot on Bizcity.vn](https://bizcity.vn/san-pham/open-kiot/)** · **[Try it locally](#get-started)**

> **In development (31 December 2026), no release yet.** Use it to try things out on sample data. Contact us before putting it into a real store.

## How is it different from a regular POS?

<!-- [2027-01-01 12:22 AM Johnny Chu - Chu Hoàng Anh] README-OWNER-FIRST — đoạn đối chiếu theo lời chủ dự án, cùng bản với open-pos -->

Open Kiot aims to fully replace, and go far beyond, traditional SaaS point-of-sale software, so that a business no longer depends on its software vendor.

- Own 100% of the source code, data and technology infrastructure.
- Use AI on your own terms to adapt features, screens and processes to your business.
- Run it on its own or connect it seamlessly to the open-source ecosystem: [Open Kế toán](https://github.com/hoanganh8389/open-ketoan) (accounting), [Open Cake (CRM)](https://github.com/hoanganh8389/open-cake), stock management, automatic collection of input invoices, e-invoice issuing and accounting automation.
- Grow from one store to hundreds on the same system, in sync from end to end.

More than point-of-sale software, Open Kiot aims to be part of an open, automated business management system that the business itself owns.

## Choose how to use it

Guides are in Vietnamese.

| Setup | What you get | Status | Guide |
|---|---|---|---|
| **Kiot on its own** | Items, prices, stock, sales, payments, shifts, users inside Kiot | Tried on sample data: one sale, stock deducted, shift opened, backup and restore | [Standalone](docs/huong-dan/dung-doc-lap.md) |
| **Kiot + Open Kế toán** | Posting, receivables, cost of goods, reports in one ledger | Code and tests against a simulator; only partly tried by hand against a private Open Kế toán instance. **Not accepted** | [Connect accounting](docs/huong-dan/noi-open-ketoan.md) |
| **Kiot + Open Cake / CRM** | Customer care, orders from the CRM | **No connector yet** (roadmap phase P6) | [Preparing for CRM](docs/huong-dan/noi-crm.md) |

You do not need all three. Users, roles and catalogs are shared only in the scope each guide states.

The till works on its own; when accounting is connected, documents are sent after the sale is saved, so the till keeps selling if accounting is unreachable. There is one ledger, in Open Kế toán: accounting-connected business software, order-to-ledger, with open source retail accounting.

## Get started

You need Node.js 22.12+, Docker, Git and a bash shell (Linux, macOS, WSL or Git Bash).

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

In a second window run `pnpm web:dev` and open http://127.0.0.1:5180. The browser signs in with the trial key. The first screen says there is no counter yet: continue with [creating a counter, an item and your first sale](docs/huong-dan/dung-doc-lap.md#2-tạo-dữ-liệu-mẫu).

> The trial key is for your own machine only: never expose it to the internet or use it for a real store.

## Features and progress

- **Screens available:** counter sales, several payment methods, receipts; returns and exchanges; shifts, cash drawer, cash book; stock, counts, transfers; customers, debt, promotions.
- **Simulator only so far:** bank (QR), e-invoicing, Zalo, online-order bot.
- **Not yet:** selling while offline, CRM connector, a command to create the first owner account for a real installation, store pilot.

Details (Vietnamese): [CHANGELOG](CHANGELOG.md) · [Feature parity board](docs/nghiem-thu/POS-PARITY.md) · [Roadmap](docs/phases/ROADMAP.md) · [Open debt](docs/phases/NO-PORT-POS.md)

## Learn more and join

- [Open Kiot on Bizcity.vn](https://bizcity.vn/san-pham/open-kiot/) and the [simulated counter](https://bizcity.vn/demo-open-kiot/) (sample data, not this installation).
- [Open Kế toán](https://github.com/hoanganh8389/open-ketoan) · [Open Cake](https://github.com/hoanganh8389/open-cake) · [Open CRM](https://github.com/hoanganh8389/open-crm) · [Open POS](https://github.com/hoanganh8389/open-pos) · [Open Backend](https://github.com/hoanganh8389/open-backend)
- Developers and AI assistants (Build a POS system with Claude Code, or any agent, on an existing base for AI-built business applications): [Developer guide](docs/HUONG-DAN-DEV.md) · [AGENTS.md](AGENTS.md) · [Writing business specifications](AI-DOC-TRUOC-KHI-VIET-TAI-LIEU-NGHIEP-VU/README.md) · [Silk Threads](docs/silk/README.md)
- Feedback and bugs: [Issues](https://github.com/hoanganh8389/open-kiot/issues)
- [License GPL-2.0-or-later](LICENSE): no license fee; servers, operations, AI and partners cost what you choose.

### Try the demo

A shared system: do not enter real data; data may be reset; the demo may run an older version than the repository. These are the ecosystem accounting and POS demos, not an Open Kiot install.

| Accounting | Sign in |
|---|---|
| <https://ketoan.bizcity.vn/> | Tenant code: otchuong / Email: admin@otchuongmart.local  / Password: Otcfa8719fd1c0b! |

| Stock and POS administration | Sign in |
|---|---|
| <https://quantri.bizcity.vn/> | Admin: admin / Otc-464cb5973c |
