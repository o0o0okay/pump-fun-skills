# لاگ تست‌ها و PoC‌ها (اجرای واقعی — بدون ادعای نادرست)

**تاریخ اجرا:** 2026-12-19 (UTC) · **محیط:** sandbox، Node **v22.22.3**، npm 10.9.8، `corepack pnpm@11.28.8`، Linux
**محدودیت محیط:** outbound فقط github/npm/pypi — دسترسی مستقیم به `pump.fun`/`fun-block.pump.fun`/`cantina.xyz` **نبود** (HTTPهای واقعی ارزیابی نشدند؛ از mock استفاده شد).

## سطوح

| سطح | توضیح | استفاده‌شده؟ |
|-----|--------|--------------|
| 1 — نصب | `pnpm install --frozen-lockfile`، `npm install` در فضای موقت | ✓ |
| 2 — import/اجرا | `node --help`، import مستقیم ماژول‌ها | ✓ |
| 3 — تابع واحد | تابع‌های SDK/ماژول‌ها با ورودی mock | ✓ |
| 4 — E2E ایزوله | mock HTTP server محلی | ✓ |
| 5 — تراکنش تستی | شبکه تست واقعی | ✗ **انجام نشد** (بدون کلید/شبکه/اجازه — بر اساس قید کاربر: بدون کلید/بودجه واقعی، بدون تست production) |

## نتایج

### PoC-1 — سطح ۱ (نصب): هر سه skill
- **اجرا:** `COREPACK_ENABLE_DOWNLOAD_PROMPT=0 corepack pnpm@11.28.8 install --frozen-lockfile` در `coin-fees/`، `swap/`، `create-coin/`.
- **نتیجه:** هر سه **exit 0** (یکپارچه‌سازی قفل‌شده تکرارپذیر). خطای gyp `bigint-buffer` (`node-gyp rebuild` ناموفق → نسخه prebuilt موجود) — بی‌ضرر (نصب کامل شد).

### PoC-2 — سطح ۲ (اجرا بعد از نصب قفل‌شده): `node <skill>/scripts/<main> --help`
| skill | خروجی | نتیجه |
|-------|--------|-------|
| coin-fees | `SyntaxError: Named export 'BN' not found` (anchor ESM) | **شکست exit 1 — F-01** |
| swap | `TypeError: Cannot read properties of undefined (reading 'isCreatorUsingSharingConfig')` (pump-sdk 1.33 بدون anchor) | **شکست exit 1 — F-02** |
| create-coin | `SyntaxError ... 'BN'` (aps 3.0.3) | **شکست exit 1 — F-01** |

### PoC-3 — `audit/pocs/lib-test.mjs` (سطح ۳): P1–P9
| تست | نتیجه |
|-----|-------|
| P1 — `bnToNumber("1000000.9")` | PASS → 1000000 (بریده، مطابق انتظار floor) |
| P2 — `bnToNumber("1e9")` | PASS → 1 (رشتهٔ اعشاری → 1) |
| P3 — `toNumber` BN 9007199254740993 | PASS (round-trip دقیق با `String(v)` — اولین اجرا با `===` JS رُند کرد؛ اصلاح شد) |
| P4 — `lamportsToSol(1e9)` | PASS → 1 |
| P5 — `solToLamports(0.29)` | **PASS → 290000000 = مرجع** — فرضیهٔ خطای شناور **رد شد** |
| P6 — `resolveTokenProgram` USDC/WSOL | PASS |
| P7 — `resolveTokenProgram` ناشناخته | PASS → throw |
| P8 — bps `9007199254740993` | PASS → کسر 0 (round-trip با `String(v)`) |
| P9 — `requirePublicKey` | PASS (پذیرش/رد درست) |
- خروجی: `audit/pocs/out-lib-test.txt` (هر 9 PASS، exit 0)

### PoC-4 — `audit/pocs/aps-test.cjs` (سطح ۳+۴): AgentPayments SDK 3.0.3 + mock
| تست | نتیجه |
|-----|-------|
| T1 — `getInvoiceIdPDA` برابر با بازتولید مستقل seedها (program `AgenTMiC2hvxGebTsgmsD4HHBa8WEcqGFf87iwRRxLo7`) | PASS |
| T2 — هر ۷ فیلد HTTP، mutation تکی → `false` | PASS (۷/۷) |
| T3 — تغییر مبلغ در رویداد RPC → `false` | PASS |
| T4 — بدون Connection با HTTP non-200 → `false`؟ | **FAIL → `Error: Connection is required` — F-05** (همچنین F-01 را نشان می‌دهد) |
| T5 — تراکنش `meta.err` + رویداد مطابق → `false` | PASS → **D13 رد شد** |
| T6/T7 — هزینه دسترسی/پارامتر کلید RPC → `false`/شکست تمیز | PASS |
| T8 — HTTP 200 با مغایرت → `false` | PASS |
| T9 — HTTP 200 مطابق بدون Connection → `true` | PASS → **P-02** |
| T10 — `environment` فقط میزبان API را عوض می‌کند | PASS → **P-01** |
| T11 — Connection دلخواه: پرداخت «در همان connection» → `true` | PASS → **مکانیزم P-01** |
- خروجی: `audit/pocs/out-aps-test.txt` (۱۰/۱۱ PASS — فقط T4 fail با شواهد)

### PoC-5 — `audit/pocs/capture-server.cjs` + `fetch-coin.mjs` (سطح ۴): تزریق URL
- اجرا: `node audit/pocs/capture-server.cjs 8899` (mock HTTP) + `PUMP_COINS_V2_BASE=http://127.0.0.1:8899/coins-v2` + `node coin-fees/scripts/fetch-coin.mjs --mint "../../admin/config?leak=1"`.
- نتیجه: خروجی **`GET /admin/config?leak=1 HTTP/1.1`** با `Host: 127.0.0.1:8899` — **F-03 تأیید شد**. ۳ درخواست در `audit/pocs/out-capture.txt`.
- بدون تماس با زیرساخت واقعی.

### PoC-6 — `audit/pocs/decode-bps.mjs` (سطح ۳): بایت‌های `update_fee_shares` در SDK 1.33.0
| ورودی | بایت‌های u16 (LE) | جمع |
|-------|-------------------|-----|
| 5000/5000 (سالم) | `8813 8813` | 10000 |
| **6000.5/3999.5** | `7017 6f0f` → **6000/3999** | **9999 — F-04** |
| **true** | `0100` → **1** | — |
- `5000.9+4999.9` → استثنا `InvalidShareTotalError` (جمع ۱۰۰۰۰.۸) — فایل `out-shareholders-test.txt` نسخهٔ ناقص پیش از try/catch است؛ اجرای مجدد انجام نشد (نتایج بالا در همان اجرا معتبرند).
- خروجی: `audit/pocs/out-decode-bps.txt` (exit 0).

### PoC-7 — `npm install` مسیر SKILL (سطح ۱+۲)
- **اجرا:** `swap-npm/` — `npm install` (فقط‌خواندنی؛ `package.json` کپی، `node_modules/` محلی).
- **نتیجه:** نصب → `node node_modules/swap-npm/scripts/swap.mjs --help` → **`SyntaxError: Named export 'BN'`** (pump-sdk **1.37.0** از `^1.33.0`) — **F-16 در هر دو نسخه تکرار شد**.

### سطح ۵ — اجرا نشد
- **هیچ** تراکنش واقعی، ارسال به RPC عمومی pump، ایجاد/برداشت کارمزد، یا پرداخت واقعی انجام **نشد**. تست‌های HTTP فقط به `127.0.0.1` رفتند. **هر ادعای test-pass در این فایل فقط برای موارد بالاست.**

### منابع اجرایی ناموجود (صراحت)
- `fun-block.pump.fun`، `blockchain-client.internal.pump.fun`، `cantina.xyz`، `bountyhunt.xyz` (در sandbox غیرقابل‌دسترس) — نتیجه‌گیری‌ها دربارهٔ آنها فقط از متن/منابع ثبت‌شده در 13 است.
- اجرای مجدد `shareholders-test.mjs` پس از try/catch و **بدون** Nodeهای دیگر (نصب Node جایگزین ممکن نبود).
