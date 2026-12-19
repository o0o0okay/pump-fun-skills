# Audit Ledger — پروسه ۹ فازی ممیزی (قابل ازسرگیری)

**وضعیت کلی: ✅ تکمیل‌شده (۹/۹ فاز)** — هیچ فازی پرش نخورده؛ هر فاز زیر با «یافته‌های ذخیره‌شده / فرضیه‌های باز / وضعیت git / فایل‌های بازبینی‌شده / تست‌ها / مسدودکننده‌ها / دستور فاز بعد» ثبت است.

| کلید | مقدار |
|------|-------|
| مخزن | `/home/user/pump-fun-skills` (fork: `o0o0okay/pump-fun-skills` ← upstream `pump-fun/pump-fun-skills`) |
| شاخه | `arena/44060689-pump-fun-skills` (نام‌گذاری Arena؛ کار روی همین شاخه) |
| **Commit ممیزی** | **`5410f6a`** (`5410f6a7d8ed2b388c74cd8d6dd5b51fd009fc5f`) — HEAD = upstream main، درخت تمیز |
| تعداد فایل tracked | 61 (بدون `pump-skill/` قدیمی — بخش خطاهای session) |
| تاریخ اجرا | 2026-12-19 (UTC) |
| محیط | Node v22.22.3، npm 10.9.8، corepack pnpm@11.28.8، Linux sandbox |
| allowlist شبکه | github.com, codeload, api.github.com, registry.npmjs.org, pypi.org, files.pythonhosted.org — **pump.fun/cantina در دسترس نبود** |
| محدودیت کاربر | بدون فایل اصلی ویرایش، بدون کلید/بودجه واقعی، بدون تست production، گزارش فارسی، ارتقای بالقوه→تأییدشده ممنوع |

---

## فاز ۱ — شناسایی و انباره
- **یافته‌های ذخیره‌شده:** 61 فایل؛ ۳ skill با `lib/*.mjs` بایت‌به‌بایت یکسان (md5×3)؛ `fetch-coin.mjs` ×3 یکسان؛ `.gitignore` = فقط `node_modules/` (هر سه)؛ ساختار هر ۴ ماژول؛ `README.md` 121 خط.
- **فرضیه‌های باز:** —
- **وضعیت git:** HEAD `5410f6a`، تمیز، فهرست با `git ls-tree` گرفته شد.
- **فایل‌ها:** هر ۶۱ فایل خوانده شد (README، ۴ SKILL، ۲۰ اسکریپت، ۲۴ lib، ۳ package.json، ۳ lockfile، METADATA، SCENARIOS، WALLET_INTEGRATION، dependabot).
- **تست‌ها:** — (خواندنی)
- **مسدودکننده‌ها:** فایل‌های ناپدیدشدهٔ میانی session (`swap/scripts/pumpfun-skill/` و `audit/*.md` اولیه) — **تصمیم:** مرجع فقط HEAD است.
- **دستور فاز بعد:** بازبینی A/B/C/D + shared (فاز ۲–۴).

## فاز ۲ — PoC/محیط ایزوله (سطح ۱–۲)
- **یافته‌ها:** نصب frozen-lockfile ×3 موفق؛ `--help` ×3 شکست → F-01 (coin-fees/create-coin: anchor BN) و F-02 (swap: pump-sdk 1.33 بدون anchor)؛ ریشهٔ F-01 در aps dist سطر ۵ + anchor `Object.defineProperty`؛ `npm install` مسیر SKILL در `swap-npm/` → F-16/F-01 تکرار.
- **فرضیه‌های باز:** بقیهٔ PoC‌ها (سطح ۳–۴).
- **git:** تمیز (تمامی کار در `.audit-scratch/` و `node_modules/` نادیده).
- **تست‌ها:** `pnpm install --frozen-lockfile` ×3 ✓؛ `swap-npm npm install` ✓؛ `--help` ×3 ✗(شکست مستند).
- **مسدودکننده‌ها:** nodejs.org خارج از allowlist → بدون Node دوم.
- **بعد:** سطح ۳.

## فاز ۳ — PoC سطح ۳–۴ (تابعی/ایزوله)
- **یافته‌ها:** `lib-test.mjs` P1–P9 (P5 رد شد → false-positive)، `aps-test.cjs` 10/11 (T4=F-05، T5=D13 رد، T9/T10/T11=P-02/P-01)، `shareholders-test.mjs` (S2–S5 پذیرش → F-04)، `decode-bps.mjs` (6000/3999، bool→1)، `capture-server` + `fetch-coin` (F-03).
- **فرضیه‌های باز:** F-04 سطح on-chain؛ P-01 نیازمند API واقعی؛ مسیر updateFeeShares.
- **تست‌ها:** هر ۶ PoC اجرا شد (خروجی‌ها: `audit/pocs/out-*.txt`)؛ **سطح ۵ اجرا نشد** (عمداً).
- **مسدودکننده‌ها:** `fun-block.pump.fun` خارج از allowlist (رفتار invoice-id ناموجود UNVERIFIED).
- **بعد:** مرور مشترک/Solana.

## فاز ۴ — بازبینی ماژول‌های A–D + مشترک
- **یافته‌ها:** `03-coin-fees-audit.md`، `04-swap-audit.md`، `05-create-coin-audit.md`، `06-tokenized-agents-audit.md`؛ F-01..F-06 + P-01..P-08 نهایی شد؛ D13 رد شد؛ F2 رد شد.
- **فرضیه‌های باز:** P-03 (upstream)، P-05 (RPC) — در 10-potential ثبت.
- **تست‌ها:** — (تحلیل + تکیه بر فاز ۳).
- **بعد:** فاز ۵.

## فاز ۵ — بازبینی اختصاصی Solana
- **یافته:** `07-solana-security-review.md` — PDA/ATA/signer/ALT/compute/Jito/program IDs؛ `create_v2`: `mint` فقط signer ایجاد، `mint_authority` PDA seed `mint-authority` (شواهد F-06)؛ هیچ instruction بعدی mint key نمی‌خواهد؛ از فهرست instructionهای IDL هر دو نسخه استخراج شد.
- **فرضیه‌های باز:** قیود جزئی برنامه‌های بسته (UNVERIFIED — ثبت‌شده).
- **تست‌ها:** —
- **بعد:** فاز ۶.

## فاز ۶ — وابستگی‌ها + CVE
- **یافته:** `08-dependency-review.md`؛ هر ۱۰+ advisory پیگیری‌شده → صفر مورد آسیب‌پذیر در سطح قفل (bn.js: range `<5.2.3`، قفل=5.2.3 ✓؛ web3 1.98.2 > هر دو پچ ✓)؛ skew نسخهها → P-06؛ dependabot با کلیدهای ناقص (`open-pull-requests-limit: 0` بدون `package-ecosystem`) → پیکربندی مرده.
- **فرضیه‌های باز:** —
- **تست‌ها:** `gh api /advisories` (pump-sdk, aps, swap-sdk, web3.js, bn.js, anchor) ✓
- **بعد:** فاز ۷.

## فاز ۷ — اثر و طبقه‌بندی
- **یافته‌ها:** `09-confirmed-findings.md` (F-01..F-06 با معیار شواهد مستقیم)، `10-potential-findings.md` (P-01..P-08)، `11-false-positives.md` (۱۴ رد شده با شواهد).
- **تصمیم کلیدی:** هیچ P-*/D*/B* به CONFIRMED ارتقا نیافت؛ F-04 صرفاً مکانیزم parse/SDK تأیید شد نه بهره‌برداری on-chain.
- **تست‌ها:** —
- **بعد:** فاز ۸.

## فاز ۸ — باگ‌بانتی، scope، ارجاعات
- **یافته:** `13-bounty-eligibility.md` — Cantina `253a4e11` Live، assetها = `pump-public-docs`/اپ‌ها/`*.pump.fun`/devnet programs → **skills در scope نیست**؛ مخزن آرشیو 2026-11-03 (HEAD=5410f6a)؛ SECURITY.md ندارد؛ **ارسال توصیه نمی‌شود**.
- **منابع:** web_search (Cantina/BountyHunt/archived banner)، `gh api` (fork status، advisories).
- **مسدودکننده‌ها:** cantina.xyz/bountyhunt.xyz خارج از allowlist (متن از نتایج جست‌وجو).
- **بعد:** فاز ۹.

## فاز ۹ — گزارش نهایی
- **یافته‌ها:** `00-executive-summary.md` (بازنویسی نهایی با IDهای جدید)، `01-repository-inventory.md`، `02-attack-surface-map.md` (بازنویسی)، `12-poc-results.md`، `14-final-comprehensive-report.md` (۱۲ پرسش نهایی)، این ledger.
- **وضعیت نهایی:** ✅ ۱۶ فایل deliverable کامل در `audit/`.
- **تست‌های اجرا نشده (شفاف):** سطح ۵؛ مسیر `updateFeeShares` end-to-end؛ HTTP واقعی fun-block؛ Node غیر 22.22.3؛ اجرای مجدد `shareholders-test.mjs` پس از try/catch.
- **مسدودکننده‌های باقی:** (۱) دسترسی API پمپ، (۲) اجازهٔ سطح ۵ — هر دو عمداً رعایت شدند.

---

## فهرست فایل‌های deliverable (۱۶)

```
audit/
  00-executive-summary.md        01-repository-inventory.md   02-attack-surface-map.md
  03-coin-fees-audit.md          04-swap-audit.md             05-create-coin-audit.md
  06-tokenized-agents-audit.md   07-solana-security-review.md 08-dependency-review.md
  09-confirmed-findings.md       10-potential-findings.md     11-false-positives.md
  12-poc-results.md              13-bounty-eligibility.md     14-final-comprehensive-report.md
  audit-ledger.md                pocs/ (۵ اسکریپت + ۴ خروجی)
```

**بدون ویرایش هیچ فایل اصلی مخزن** (git status: هیچ tracked تغییر نکرده؛ تمام artifacts در `audit/` و `.audit-scratch/`).
