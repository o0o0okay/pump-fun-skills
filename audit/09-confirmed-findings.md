# یافته‌های CONFIRMED (شواهد مستقیم از مخزن + اجرای محلی)

> تعریف: با شواهد مستقیم از منبع یا خروجی اجرای محلی تأیید شده. «Confirmed» به معنای **وجود باگ** است، نه لزوماً بهره‌برداری مالی.

---

## F-01 — شکست کامل مسیر نصب مستندشده `npm install` + ناسازگاری ESM/anchor (کلاس load-breakage)

- **مسیرها:** `swap/SKILL.md:120` (نصب «برای سرور agent»)، `coin-fees/SKILL.md:64-70`، `create-coin/SKILL.md:70-76`، `tokenized-agents/WALLET_INTEGRATION.md:12` — همه `npm install` در خود skill می‌گویند؛ lockfileها آن مسیر را نمی‌بندند.
- **شواهد:** پوشه `swap-npm/` (PoC اجرای `npm install` کامل با `package.json` فقط-خواندنی در `node_modules/swap-npm`)؛ و `out-lib-test.txt`، `out-aps-test.txt` (خطاهای اجرا).
- **کد عامل:** `coin-fees/node_modules/@pump-fun/agent-payments-sdk@3.0.3/dist/index.js` سطر ۵ (`import{BN} from "@coral-xyz/anchor"`) در برابر `@coral-xyz/anchor@0.31.1/dist/index.cjs` که BN را با `Object.defineProperty(exports,"BN",{get(){return jSBN}})` صادر می‌کند — Node v22.22.3 cjs-module-lexer این getter را به‌عنوان named export نمی‌بیند → `SyntaxError: Named export 'BN' not found. Supported exports are: default`.
- **تأیید F-15 در محیط قفل‌شده:** سه skill با پین خودشان (`corepack pnpm@11.28.8 install --frozen-lockfile`) — هر سه `--help` خروجی ۱. coin-fees/create-coin: خطای anchor (aps). swap با **قفل خودش** (بدون anchor named-import): خطای F-02 (پایین).
- **تأیید F-16:** با `npm install` (مسیر SKILL): `@pump-fun/pump-sdk@1.37.0` + `@pump-fun/pump-swap-sdk@1.20.0` نصب می‌شود → همان `SyntaxError` در swap.
- **تأیید F-02:** پین `swap/node_modules` (1.33.0) باز می‌شود، `1.37.0` (در `swap-npm/node_modules`) `isCreatorUsingSharingConfig` را ندارد (grep 0 hit) → `undefined is not a function` در `coin-fees/scripts/coin-fees.mjs:87`.
- **دامنه:** تأییدشده روی Node **v22.22.3** (رضا `^22.13`)، npm 10.9.8، `pnpm@11.28.8`، هر سه سیستم‌عامل با `engines` یکسان (باینری npm).
- **آسیب‌پذیری مالی:** خیر — رشد‌کننده سرویس اولیه در برابر هر مهاجم. تأثیر: **کارایی/در دسترس بودن skillها**؛ coin-fees با پین خودش هم قابل استفاده نیست.
- **PoC:** `.audit-scratch/swap-npm/`، `audit/pocs/{lib-test.mjs,out-lib-test.txt,aps-test.cjs,out-aps-test.txt}`
- **طبقه‌بندی:** CONFIRMED — شدت: **HIGH عملیاتی** (هر دو skill اصلی قابل اجرا نیستند)، صفر تأثیر مالی.
- **ابطال در شواهد:** در صورت وجود مدرک دال بر کارکرد `npm install` (Node 22.x) این یافته رد می‌شود.

---

## F-02 — گم شدن `isCreatorUsingSharingConfig` در پین npm `pump-sdk@1.37.0`

- **مسیر:** coin-fees قفل `^1.33.0` → **1.37.0**؛ گزینه `--creator` (`coin-fees/scripts/coin-fees.mjs:86-88`) → `isCreatorUsingSharingConfig` → TypeError.
- **شواهد:** grep هر دو نسخه؛ `audit/pocs/out-aps-test.txt` (خطای F-01) و `out-lib-test.txt`.
- **اثر:** گزینه `--creator` (درخواست «این creator در sharing config هست؟») کار نمی‌کند؛ در پیکربندی قفل‌شده swap (بدون anchor) هم با `npm install` پنهان می‌شود.
- **طبقه‌بندی:** CONFIRMED — شدت: **MEDIUM**.

---

## F-03 — تزریق مسیر/پارامتر URL از `--mint` در `fetch-coin.mjs`

- **مسیر:** هر ۳ `*/scripts/fetch-coin.mjs:38-39`: `requireString(args.mint)` بدون اعتبارسنجی base58 → template-literal (خط 62/63). قابل جمع‌بندی: `--mint '<JSON>'` یا `../../` یا `?x=`.
- **شواهد:** `audit/pocs/out-capture.txt`: `GET /admin/config?leak=1 HTTP/1.1` با `Host: 127.0.0.1:8899` — با پرچم `PUMP_COINS_V2_BASE` روی mock server محلی؛ ۳ درخواست مشاهده‌شد (`audit/pocs/out-capture.txt`) — بدون دسترسی به زیرساخت واقعی.
- **شدت:** LOW–MEDIUM (توصیفی؛ اجرای اولیه ریسک خودِ operator). خطر عملیاتی زمانی مهم است که agent را از اسکریپت اجرا می‌کند و mint از کاربر می‌آید (توصیه: mint از کاربر تا endpoint).
- **طبقه‌بندی:** CONFIRMED — شدت: **MEDIUM پایین** (بدون بهره‌برداری خودِ اسکریپت).

---

## F-04 — `parseShareholders` بدون اعتبارسنجی مقدار bps → بریده‌شدن u16 در SDK

- **مسیر:** `coin-fees/scripts/parse-shareholders.mjs:43-51` (و کپی‌های create-coin/swap): `parseFloat`/`Boolean()`/پذیرش `"0x…"` و رشته عددی → `bps` در object که `updateFeeSharesInstructions` می‌پذیرد. در `@coral-xyz/anchor@0.31.1`، `borsh.ts` سطر ۱۱: `writer.writeUInt16LE(value)` (یا `BigInt` اگر مقدار BigInt باشد) — **بدون چک دامنه/عددی بودن**.
- **شواهد (PoC):** `audit/pocs/shareholders-test.mjs` + `out-shareholders-test.txt` — آرگومان‌های `6000.5`/`3999.5` (جمع ۱۰۰۰۰) → می‌شوند **6000**/3999 = **9999** (10000.8 → 9999)؛ `true` → 1. خطای `InvalidShareTotalError` (جمع ۱۰۰۰۰.۸) — فایل `out-shareholders-test.txt` نسخهٔ ناقص پیش از try/catch است؛ تلاش مجدد در همان فایل گزارش نشده (بدون اجرای مجدد؛ نتایج پیش‌فرض موجود).
- **مسیر در مخزن:** بین `parse-shareholders.mjs:51` و اسکریپت `coin-fees.mjs:268` (json.parse/`Number(bps)` داخل SDK) — اصلاح‌های محلی (round، 1e9) وجود دارد اما **صفر و «۱۰۰۰۰.۵» و `true` عبور می‌کنند** (P8/ps4). مسیر واقعی به‌روزرسانی از اسکریپت با `--shares` است — **مسیر به‌روزرسانی باید جداً تست شود (unverified: updateFeeShares روی RPC واقعی).**
- **شدت:** MEDIUM پایین (اگر بارگذارنده یا مسیر ناقص‌تر از این مقادیر را به ورودی برساند، بار سهامی ممکن است 9999/10000 بسته به برخورد on-chain — پیامد = کارمزد خارج از هدف).
- **طبقه‌بندی:** CONFIRMED — مکانیزم در سطح parse/SDK (بدون بهره‌برداری on-chain اثبات‌شده).

---

## F-05 — `validateInvoicePayment` بدون Connection استثنا می‌دهد، مستندات `false` می‌گوید

- **مسیر:** `tokenized-agents/SKILL.md:401` («Otherwise it returns `false`») در برابر `agent-payments-sdk@3.0.3` `dist/index.js`: `if(!e) throw new Error("Connection is required")` در fallback.
- **شواهد:** `audit/pocs/out-aps-test.txt` (PoC T4): `err=Error: Connection is required` (این نسخه همچنین F-01 را نشان می‌دهد).
- **اثر:** نمونه «Simple Backend Verification» (SKILL.md:427-440) بدون Connection — اگر HTTP معتبر نباشد، exception پرتاب می‌شود (availability)؛ integrator که try/catch نداشته باشد 500 می‌گیرد. امن‌سازی: در صورت catch + پیش‌فرض false.
- **طبقه‌بندی:** CONFIRMED — شدت: **LOW**.

---

## F-06 — mint-keypair بدون `.gitignore` + جایگزینی خاموش + ادعای نادرست mint-authority در مستندات

- **مسیرها:**
  1. `create-coin/SKILL.md:308`: «Keep `mint-keypair-out` secure; it is required for any mint-authority operations later.» — **ادعا نادرست است** (در جریان V2 که همین SKILL توصیف می‌کند).
  2. `create-coin/scripts/create-coin-tx.mjs:199-201`: اگر فایل mint keypair از قبل وجود داشته باشد، **بدون هشدار** بازنویسی/استفاده می‌شود.
  3. `create-coin/.gitignore`: فقط `node_modules/` — **بدون استثنای `mint.json`/`mint-keypair-out`** → امکان commit تصادفی کلید.
- **شواهد IDL (`pump-sdk` 1.37.0 و 1.33.0 — `src/idl/pump.json`):** در `create_v2`، حساب `mint` فقط به‌عنوان `signer: true` (هنگام ایجاد) لازم است و `mint_authority` یک PDA با seed ثابت `"mint-authority"` (bytes `[109,105,110,116,45,97,117,116,104,111,114,105,116,121]`) است — **نه mint keypair**. فهرست کامل instructionهای IDL (هر دو نسخه) بررسی شد: **هیچ instructionی پس از `create_v2` از mint keypair استفاده نمی‌کند** (نه `close_mint`، نه انتقال mint authority، نه چیز دیگری).
- **نتیجه:** (الف) ادعای SKILL:308 درباره «mint-authority operations later» نادرست است؛ کلید mint پس از ایجاد **قدرت صفر** دارد (mint authority = PDA). (ب) نگهداری/بازنویسی خاموش فایل کلید، بهداشت نامناسب است. (ج) ریسک commit کلید، صرفاً در صورت ارزش کلید (که اینجا صفر است) معنادار می‌شود — پس شدت واقعاً LOW.
- **طبقه‌بندی:** CONFIRMED — شدت: **LOW** (بهداشت کلید/مستندات نادرست).

---

## خلاصه

| ID | یافته | شدت | آسیب مالی؟ |
|----|-------|-----|-----------|
| F-01 | شکست `npm install` + anchor/ESM | HIGH (عملیاتی) | خیر |
| F-02 | گم شدن `isCreatorUsingSharingConfig` در 1.37.0 | MEDIUM | خیر |
| F-03 | تزریق URL از `--mint` | MEDIUM پایین | خیر (بدون بهره‌برداری اسکریپت) |
| F-04 | truncation bps بدون اعتبارسنجی | MEDIUM پایین | ممکن است (مسیر به‌روزرسانی UNVERIFIED) |
| F-05 | استثنا در برابر `false` (validateInvoicePayment) | LOW | خیر |
| F-06 | `.gitignore` mint-keypair + ادعای نادرست مستندات | LOW | خیر (mint-authority PDA) |

**تأکید:** هیچ‌کدام «سرقت از طرف اسکریپت» نیستند؛ آسیب مالی فقط از طریق F-04 (در صورت وجود مسیر به‌روزرسانی) ممکن است رخ دهد — آن هم UNVERIFIED.
