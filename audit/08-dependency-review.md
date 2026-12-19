# ممیزی وابستگی‌ها (Dependency Review)

## ۱. نمودار وابستگی (هر سه skill با `package-lock.json` v3 قفل شده)

| skill | قفل | مستقیم |
|-------|-----|--------|
| coin-fees | 412 بسته | `@pump-fun/agent-payments-sdk ^1.0.7` → **1.0.7**، `@pump-fun/pump-sdk ^1.33.0` → **1.37.0**، `bn.js ^5.2.2`، `@solana/web3.js ^1.98.2`، `spl-token ^0.4.13`، `typescript ^6.0.4` (dev) |
| swap | 204 بسته | `@pump-fun/pump-sdk ^1.33.0` → **1.33.0**، `@pump-fun/pump-swap-sdk ^1.15.0` → **1.15.0**، `bn.js ^5.2.2`، `@solana/web3.js ^1.98.2`، `spl-token ^0.4.13` |
| create-coin | 184 بسته | `@pump-fun/agent-payments-sdk ^3.0.3` → **3.0.3**، `@pump-fun/pump-sdk ^1.33.0` → **1.33.0**، `@pump-fun/pump-swap-sdk ^1.15.0` → **1.15.0** + همان سه‌تای بالا |
| tokenized-agents | **بدون package.json** | فقط `references/*.md` → بدون وابستگی‌های نصب‌شدنی |

- سقف‌ها: `engines.node: ^22.13`، `packageManager: pnpm@11.28.8`، `pnpm-workspace.yaml` (`nodeLinker: hoisted`، `minimumReleaseAge: 10080` بدون تعمیم به `@pump-fun/*`، `blockExoticSubdeps: true`، `allowBuilds` فقط `bigint-buffer`/`bufferutil`/`utf-8-validate`) — سخت‌گیری‌های خوب supply-chain.

## ۲. Skew نسخه‌ها بین skillها (یافته P-06 سطح پایین)

| کپکیج | coin-fees | swap | create-coin |
|-------|-----------|------|-------------|
| pump-sdk | **1.37.0** | 1.33.0 | 1.33.0 |
| pump-swap-sdk | **1.20.0** | 1.15.0 | 1.15.0 |
| aps | **1.0.7** | — | **3.0.3** |

- `^1.33.0` هنگام `npm install` از پین **1.33.0 عبور می‌کند** و با 1.37.0 جایگزین می‌شود → قفل coin-fees (آپدیت‌شده‌ترین) قبلاً همین کار را کرده و شکسته شده (F-01)، و swap با `npm install` (بدون قفل) هم تکرار شد (PoC F-16).
- `aps` 1.0.7 (در مسیر coin-fees) در برابر 3.0.3 (create-coin): دو API متفاوت (`createFeeSharingConfig` 5-آرگومانی در 1.0.7 در برابر ساختار انتخابی در 3.x) — SKILLها برای هر یک جدا دستور داده‌اند؛ اما **یک کاربر با یک workspace و npm ممکن است نسخهٔ ناخواسته دریافت کند**.

## ۳. بررسی CVE/Advisory (GitHub Advisory Database، 2026-12-19)

| پکیج | نسخه قفل | Advisory | نتیجه |
|-------|---------|----------|-------|
| `@pump-fun/pump-sdk` (همه نسخه‌ها) | 1.33.0/1.37.0 | 0 | ✓ |
| `@pump-fun/pump-swap-sdk` | 1.15.0/1.20.0 | 0 | ✓ |
| `@pump-fun/agent-payments-sdk` | 1.0.7/3.0.3 | 0 | ✓ |
| `@solana/web3.js` | **1.98.2** | GHSA-jcxm-7wvp-g6p5 (`>=1.95.6,<1.95.8`، محصول بسته)، GHSA-8m45-2rjm-j347 (`>=1.90.0,<1.91.3`) | ✓ هر دو **پایین‌تر از** نسخه قفل |
| `bn.js` | 5.2.3 (transitive) | GHSA-378v-28hj-76wf (`>=5.0.0,<5.2.3` — خالی‌شدن `toString` در `Array` با `constructor === Object`) | ✓ **نسخه قفل = نخستین نسخه پچ (5.2.3) → در دامنه آسیب‌پذیر نیست** (range دقیقاً `<5.2.3` است) |
| `@coral-xyz/anchor` (transitive) | 0.31.1 | 0 | ✓ از نظر CVE |
| `spl-token` | 0.4.13 (تقریباً 1.98) | 0 | ✓ |

**هر ۱۰+ advisory موجود پیگیری‌شده (pump-sdk/aps/swap-sdk/web3/bn.js/anchor) — هیچ مورد آسیب‌پذیر در سطح قفل‌شده وجود ندارد.** مکانیزم‌های شکست مشاهده‌شده (F-01) به‌روزرسانی نیست — تضاد انتظار API است.

## ۴. Dependabot

`.github/dependabot.yml`: ۳ ورودی weekly (coin-fees/swap/create-coin) با `open-pull-requests-limit: 0` (فقط security updates). مشکل: **این ورودی‌ها هرگز پیکربندی نشده‌اند** چون ورودی‌ها به `package-ecosystem: npm` و `directory`/`open-pull-requests-limit` نیاز دارند — در حال حاضر Dependabot **بالایه فعال نیست** (تأیید: `open-pull-requests-limit` تنها کلید معتبرِ npm نیست؛ ورودی `package-ecosystem` ندارد). اثر: به‌روزرسانی امنیتی خودکار وجود ندارد. (طبقه‌بندی: configuration finding — اگرچه repo آرشیو شده.)

## ۵. Supply-chain

- `@pump-fun/*` از npmjs.org با قفل SHA-512 در lockfile — هر سه `pnpm install --frozen-lockfile` **موفق** (PoC اولیه) — یکپارچه‌سازی قابل تکرار.
- lifecycle scripts بندها: `bigint-buffer` (gyp نصب ناموفق `node-gyp rebuild` — باینری پیش‌ساختهٔ prebuild درست کار می‌کند)، `bufferutil`/`utf-8-validate` (بیلد اختیاری) — هیچ postinstall از پکیج‌های خودی نشد؛ `pnpm-workspace.yaml` فقط همین‌ها را allow کرده.
- `minimumReleaseAge` برای `@pump-fun/*` اعمال نمی‌شود (استثنا خودِ `packages:`) — آگاهانه برای SDKهای مرتبط با ریسک کمتر مخزن خودی؛ ثبت می‌شود.
- **باینری‌ها/داده‌های بسته‌بندی‌شده:** IDLهای JSON داخل پکیج‌ها (محلی، قابل بازبینی) — بدون باینری باینری مشکوک؛ tarballها lifecycle script ندارند (تأیید `npm view`).

## ۶. یافته‌های مرتبط

- **F-01 (CONFIRMED)**: ریشه دقیقاً در زنجیره وابستگی aps@3.x → `@coral-xyz/anchor@0.31.1` (CJS getter) با مصرف‌کنندهٔ ESM (Node 22.22.3) — «dependency incompatibility».
- **P-06**: skew نسخه بین skillها + عبور `npm install` از پین 1.33.0.
- **Dependabot ناقص**: `open-pull-requests-limit: 0` بدون `package-ecosystem`/`directory` — پیکربندی نامعتبر.
