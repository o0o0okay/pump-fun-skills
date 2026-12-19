# ماژول B — ممیزی خرید و فروش (Swap)

**اسکریپت‌های هدف:** `swap/scripts/{build-buy-bonding-tx,build-sell-bonding-tx,build-buy-amm-tx,build-sell-amm-tx,fetch-coin,print-balances}.mjs` + `swap/scripts/lib/*`
**کد بالادستی:** `@pump-fun/pump-sdk@1.33.0`، `@pump-fun/pump-swap-sdk@1.15.0` (نصب‌شده با `pnpm --frozen-lockfile`).

**وضعیت عملیاتی:** با lockfile مخزن، اسکریپت‌های swap **سالم بارگذاری می‌شوند** (PoC: `node scripts/build-buy-bonding-tx.mjs --help` → exit 0). اما با دستور مستند `npm install` (README.md:84، swap/SKILL.md:76) نسخه‌های 1.37.0/1.20.0 resolve می‌شوند و بارگذاری **می‌شکند** (F-01).

## نتیجه فرضیه‌ها

### B1. ساخت نادرست تراکنش — **NOT EXPLOITABLE (مشاهده‌شده)**
- ترتیب دستورالعمل‌ها در `tx-build.mjs`: `ComputeBudget×2` → (اختیاری) `jitoTipInstruction` → دستورالعمل‌های SDK. `VersionedTransaction` با `compileToV0Message` و blockhash از `"confirmed"` ساخته می‌شود.
- در create از ALT استفاده می‌شود؛ در swap/fees — بدون ALT (لیست خالی) → هیچ account-lookup‌ای در کار نیست.
- خروجی **unsigned** است؛ هیچ امضایی جز mint در create اضافه نمی‌شود (`extraSigners` پیش‌فرض خالی).

### B2. ترکیب ناامن دستورالعمل — **NOT EXPLOITABLE**
- هیچ instruction خارجی/ناشناخته‌ای اضافه نمی‌شود؛ تنها موارد اضافه، ComputeBudget و tip اختیاری Jito هستند (که `SystemProgram.transfer` به یکی از ۸ tip account رسمی Jito در `jito.mjs:7-16` است).
- **بدون امضا/ارسال** در اسکریپت‌ها → «unexpected instructions inserted at signing» منتفی است.

### B3. نبود اعتبارسنجی حساب‌های تراکنش — **NOT EXPLOITABLE در سطح مخزن**
- accountها توسط SDK از PDA و state on-chain مشتق می‌شوند (`bondingCurvePda(mint)`، ATA کاربر با `getAssociatedTokenAddressSync(mint, user, true, tokenProgram)`). مخزن account دستی نمی‌سازد.

### B4. دور زدن slippage — **NOT EXPLOITABLE**
- مقدار `--slippage` (پیش‌فرض ۵٪، بازه 0-100 در `parseSlippagePercent` — PoC P4 مرزها را رد کردن‌ها تأیید کرد) به SDK داده می‌شود و SDK آن را به min-out/max-cost تبدیل می‌کند؛ کنترل نهایی در برنامه on-chain است (خارج از دامنه اما سازگار با الگوی شناخته‌شده pump).
- **نکته مستندات:** `slippage` در SDK **درصد** است نه bps (SKILL.md:214) — اگر integratorی bps بفرستد (مثلاً 500 به‌جای 5) → در بازه 0-100 رد می‌شود یا اگر 50 بفرستد = 50٪ slippage عظیم → ریسک اقتصادی برای خود کاربر (اطلاعاتی/پیکربندی).

### B5/B6. اشتباه محاسباتی مبلغ / precision — **NOT EXPLOITABLE (مشاهده‌شده)**
- `getBuyTokenAmountFromSolAmount`: `inputAmount.mul(vToken).div(vSol.add(inputAmount))` → **floor** (کمترین توکن خروجی).
- دو مرحله‌ای بودن محاسبه (quote → بازمحاسبه `getBuySolAmountFromTokenAmount`) صراحتاً برای تطابق با frontend توضیح داده شده (swap/SKILL.md:186-191).
- `--amount` خرید با `parsePositiveInt` → Number (PoC P1/P2/P8: برش اعشار، تفسیر `1e9` به‌عنوان 1، سقف 2^53) — این‌ها **self-harm/خرابی ورودی**‌اند نه سرقت: مبلغ نادرست → یا تراکنش شکست می‌خورد یا کاربر خودش مبلغ اشتباهی را وارد کرده. حداکثر سناریو: کاربر `--amount 1000000.9` می‌دهد و 1000000 لامپرت اجرا می‌شود (0.0000001 SOL کمتر) — به‌ضرف او نیست.
- فروش: `new BN(string, 10)` با دقت کامل ✓.

### B7. تشخیص نادرست bonding curve در برابر AMM — **NOT EXPLOITABLE (کنترل on-chain)**
- اسکریپت‌های bonding: `decodeBondingCurve` + `if (bondingCurve.complete) throw` (خرید: خط88-93؛ فروش: خط84-87).
- اسکریپت‌های AMM با `--mint`: وجود bonding curve و `complete===true` را چک می‌کنند سپس `canonicalPumpPoolPda(mint)` را مشتق می‌کنند.
- مسیر `fetch-coin` (HTTP) برای تصمیم‌گیری agent است؛ حتی اگر `complete` دروغ بباشد، instructionهای bonding برای سکه فارغ‌تحصیل‌شده on-chain رد می‌شوند (یا بالعکس) → DoS نه سرقت.

### B8. پاسخ RPC کهنه/دستکاری‌شده — **LOW-CONFIDENCE POTENTIAL (P-05)**
- اگر RPC درباره ذخیره‌های منحنی دروغ بگوید: quote غلط ساخته می‌شود ولی on-chain check (min-out) یا شکست می‌خورد یا در محدوده slippage اجرا می‌شود — **سرقت اثبات‌نشد**؛ سناریوی بدتر، تراکنش در قیمت بدترِ درون-محدوده اجرا شود که slippage پذیرفته‌شده توسط کاربر است.
- `getPriorityFeeEstimate` از RPC آمده اما سقف `MAX_PRIORITY_FEE = 5_000_000` microlamports دارد (`compute.mjs:5,41-47`) → محدودسازی خوب.
- ALT: محتوای lookup table از RPC خوانده می‌شود؛ RPC مخرب می‌تواند mapping index→address را در زمان build جابه‌جا کند (کلاسیک) — نیازمند RPC مخرب + استفاده از ALT فقط در create. **اطلاعاتی/خارج از اثبات.**

### B9. Program ID / ارتباط حساب نادرست — **NOT EXPLOITABLE**
- Program IDهای SDK hardcoded و با مستندات یکسان‌اند؛ `tokenProgramIdFromMint` صاحب حساب مینت را از chain می‌خواند و فقط Token/Token-2022 را می‌پذیرد (`coin-resolve.mjs:14-31`) — دقیقاً همان کنترلی که SKILL بر «هرگز به `token_program` از API اعتماد نکنید» تأکید دارد. PoC نشان داد `fetch-coin` خودش این کنترل را ندارد اما خروجی‌اش فقط informational است.

### B10. مدیریت ناامن token extensions — **NOT EXPLOITABLE (مشاهده‌شده)**
- `createV2AndBuyInstructions` در SDK از `TOKEN_2022_PROGRAM_ID` برای ATA استفاده می‌کند؛ اسکریپت‌های swap صاحب مینت را از chain می‌گیرند و همان را passed می‌کنند. برخورد Token-2022/legacy درست انجام می‌شود.

### B11. ناسازگاری simulation و execution — **اطلاعاتی**
- اسکریپت‌ها simulate نمی‌کنند (جز `fetch-distributable-info` که صرفاً نمایشی است). `sendRawTransaction` در نمونه‌های SKILL با `skipPreflight:false` → preflight اجرا می‌شود ✓.

### B12. درج تراکنش/دستورالعمل غیرمنتظره — **NOT EXPLOITABLE** (به B2 مراجعه شود)

### B13. اعتبارسنجی ناکافی خروجی swap — **NOT EXPLOITABLE (در مخزن)**
- خروجی‌ای که مخزن «اعتبارسنجی» می‌کند فقط JSON وضعیت است؛ کنترل واقعی خروجی، min-out داخل instruction و on-chain است.

### B14. replay/ارسال تکراری — **NOT EXPLOITABLE در مخزن**
- اسکریپت‌ها send نمی‌کنند؛ ارسال بر عهده agent/کاربر است. هیچ مکانیزم retry داخلی وجود ندارد که replay ایجاد کند. `sendTransactionToJito` (`jito.mjs:55-84`) با `Promise.allSettled` به همه endpointها می‌فرستد و **اولین پاسخ موفق** را برمی‌گرداند — ارسال همزمان یک تراکنش واحد به چند گره، یک بار اجرا می‌شود (idempotency ذاتی signature) ✓.

### B15. مدیریت نادرست عملیات شکست‌خورده/ناقص — **اطلاعاتی**
- اسکریپت‌ها stateless‌اند؛ شکست = خروجی error و exit 1 بدون اثر جانبی. در `fetch-distributable-info.mjs` شکست simulation فقط warning می‌دهد و صفرها را چاپ می‌کند (خط218-224) — ممکن است agent «صفر» را «قابل توزیع نیست» تفسیر کند (درست) اما `canDistribute:false` هم چاپ می‌شود ✓.

## خلاصه کنترل‌هایی که مهاجم باید دور بزند (و نمی‌تواند)
منبع/مقصد instructionها → SDK+on-chain؛ slippage → SDK+on-chain؛ token program → از state on-chain؛ امضا → کیف پول کاربر؛ ارسال → خارج از مخزن. **متغیرهایی که مهاجم در صورت کنترل ورودی/پاسخ RPC می‌تواند تغییر دهد:** `--pool` (P-06)، quoteها (P-05)، تصمیم coin-state از API (فقط DoS/مسیر اشتباه).

## نتیجه‌گیری ماژول B
هیچ یافته CONFIRMED مالی در ماژول swap وجود ندارد. یافته‌های جانبی: **F-01** (شکست مسیر npm install)، **F-03** (تزریق URL در `fetch-coin`)، P-05/P-06 (بالقوه، کم‌اطمینان).
