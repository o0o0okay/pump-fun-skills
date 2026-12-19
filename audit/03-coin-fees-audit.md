# ماژول A — ممیزی چرخه کارمزد سازنده (Coin Fees)

**اسکریپت‌های هدف:** `coin-fees/scripts/{build-collect-fee-tx,build-distribute-fees-tx,build-sharing-config-tx,fetch-fee-info,fetch-distributable-info}.mjs`
**کد بالادستی بررسی‌شده:** `@pump-fun/pump-sdk@1.37.0` (`src/onlineSdk.ts` خط537، `src/sdk.ts` خط2668/2721/2969)، `@pump-fun/pump-swap-sdk@1.20.0`، IDLهای `pump.json` / `pump_fees.json`.

> ⚠️ پیش‌نیاز عملیاتی: با lockfile خود مخزن، **هیچ‌کدام از اسکریپت‌های coin-fees بارگذاری نمی‌شوند** (F-01 + F-02). تحلیل زیر بر اساس بازبینی ایستا و بارگذاری SDKهای نصب‌شده است.

## نتیجه فرضیه‌ها

### A1. برداشت غیرمجاز کارمزد — **NOT EXPLOITABLE (در سطح این مخزن)**
- مسیر: `build-collect-fee-tx.mjs:149` → `OnlinePumpSdk.collectCoinCreatorFeeInstructions(creator, user)` (`onlineSdk.ts:537`).
- داخل SDK: دو دستورالعمل — `pump.collectCreatorFee()` با `accountsPartial({creator})` و `PUMP_AMM_SDK.collectCoinCreatorFee(...)` که مقصدش `getAssociatedTokenAddressSync(quoteMint, coinCreator, ...)` یعنی **خودِ `creator`** است.
- `user` فقط fee-payer تراکنش است؛ **هیچ پارامتری وجود ندارد که مقصد انتقال را به مهاجم تغییر دهد.**
- طراحی permissionless است (صریحاً در کامنت اسکریپت و SKILL.md:247 «Permissionless — anyone can call this to trigger fee collection to the creator»). crank زدن توسط غریبه = انتقال به خود creator، نه به فراخواننده.
- **نتیجه:** بدون bypass احراز هویتِ کاملِ زنجیره (که موجود نیست)، ادعای برداشت غیرمجاز مطرح نیست.

### A2. احراز هویت نادرست گیرنده کارمزد — **NOT EXPLOITABLE**
- گیرنده همیشه از state on-chain مشتق می‌شود: `effectiveCreator = pool.coinCreator ?? bondingCurve.creator` (`build-collect-fee-tx.mjs:99-101`، `build-distribute-fees-tx.mjs:97`).
- در distribute: `creatorVault: creatorVaultPda(sharingConfigAddress)` و `remainingAccounts = decodeSharingConfig(...).shareholders` (`sdk.ts:2969-2993`) — سهام‌داران از **account ذخیره‌شده on-chain** می‌آیند نه ورودی کاربر.

### A3. دستکاری درصد توزیع سهام‌داران — **CONFIRMED (LOW) به‌صورت شکاف اعتبارسنجی ورودی، نه سرقت — F-04**
- `parseShareholders` (`build-sharing-config-tx.mjs:75-124`): `Number(item.bps)` (خط96) — کسری، بولی (`true→1`)، رشته و هگز (`"0x1388"→5000`) پذیرفته می‌شوند؛ فقط جمع نهایی `=== 10000` چک می‌شود (خط118).
- PoC `audit/pocs/out-shareholders-test.txt`: S2 (`6000.5+3999.5`) و S3 (`9999+true`) پذیرفته شدند.
- در SDK: `updateFeeShares` (`sdk.ts:2721`) فقط `shareBps <= 0` و جمع را چک می‌کند؛ **`Number.isInteger` ندارد**. کدگذاری borsh مقدار کسری را به `u16` **کَف (truncate)** می‌کند:
  - PoC `audit/pocs/out-decode-bps.txt`: `6000.5/3999.5 → ذخیره‌شده 6000/3999` (جمع ۹۹۹۹ به‌جای ۱۰۰۰۰)، `true → 1`.
- پیامد: اگر برنامه on-chain جمع ۱۰۰۰۰ را validate کند (بسیار محتمل — پیام خطای SDK دقیقاً همین قانون را آینه می‌کند) → تراکنش **شکست می‌خورد (fail-closed)**؛ اگر نکند → سهم ۰٫۰۱٪ توزیع نشده در vault می‌ماند. در هر دو حالت حداکثر خسارت ≤ dust و **بدون مسیر سود مهاجم** (خودِ creator دارد پیکربندی خودش را می‌فرستد).
- طبقه‌بندی: **CONFIRMED / LOW** (شکاف اعتبارسنجی، بدون تأثیر مالی جدی). رفع: `Number.isInteger(bps)` در `parseShareholders` و `updateFeeShares`.

### A4. خطای precision اعداد صحیح — **NOT EXPLOITABLE (مشاهده‌شده)**
- جمع bps با اعداد صحیح کوچک‌تر از ۲^۵۳ دقیق است؛ رندینگ quoteها در SDK با `BN.div` (floor) انجام می‌شود (`bondingCurve.ts` نمونه: `inputAmount.mul(virtualTokenReserves).div(...)` ) — جهت رندینگ **به نفع پروتکل/علیه دریافت بیش از حد کاربر** است.
- تنها مصداق precision مشاهده‌شده، همان truncation کسری در A3/F-04 است.

### A5. اعتبارسنجی نادرست آدرس سهام‌داران — **NOT EXPLOITABLE**
- هر آدرس با `new PublicKey(...)` (خط104-108) و تکراری‌ها با `Set` رد می‌شوند (خط111-114)؛ حداکثر ۱۰ نفر (خط84). PoC S6-S9 تأیید کرد.

### A6. نبود بررسی مالکیت/اختیار — **NOT EXPLOITABLE با کنترل‌های موجود**
- CREATE: `createFeeSharingConfig({creator: effectiveCreator})` → SDK `payer: creator` (`sdk.ts:2668-2685`) — اگر `user ≠ creator`، امضای creator لازم می‌آید و تراکنش بدون آن قابل اجرا نیست (fail-closed).
- UPDATE: `updateFeeShares({authority: user})` (خط271-276 اسکریپت) — authority باید امضاکننده باشد؛ on-chain constraint بر عهده برنامه بالادستی (UNVERIFIED اما الگوی استاندارد Anchor و با `UnauthorizedSigner` در IDL سازگار است).

### A7. جایگزینی recipient بین ساخت و امضا — **NOT EXPLOITABLE**
- اسکریپت‌ها اصلاً امضا نمی‌کنند؛ خروجی unsigned است. تغییر recipient نیازمند بازنویسی تراکنش و امضای مجدد توسط کیف پول کاربر دارد → خارج از توانایی مهاجم بدون کنترل کیف پول.

### A8. ادعای تکراری کارمزد — **NOT EXPLOITABLE**
- مکانیزم on-chain: program state (vault balance) پس از collect صفر/کم می‌شود؛ claim مجدد چیزی برای انتقال ندارد. در سطح مخزن، هیچ حالت local cache/idempotency-key وجود ندارد که قابل abuse باشد (اسکریپت‌ها stateless‌اند).

### A9. مقادیر خالی/صفر/boundary — **ناقص اما fail-closed**
- `--amount > 0` در swap/create بررسی می‌شود ✓؛ `bps <= 0` رد می‌شود ✓؛ `--tip-sol=0` پذیرفته می‌شود و transfer صفر می‌سازد (P-04، اطلاعاتی).

### A10. PDA نادرست/ارتباط اشتباه حساب — **NOT EXPLOITABLE**
- همه PDAها از SDK با seedهای مستند ساخته می‌شوند؛ PoC T1 صحت `getInvoiceIdPDA` را اثبات کرد. `feeSharingConfigPda(mint)` مستقل از creator است و `effectiveCreator` فقط برای تشخیص وضعیت به کار می‌رود.

### A11. سردرگمی بین mint / creator / fee recipient — **شکاف جزئی (LOW)**
- در `build-collect-fee-tx.mjs:87-146`: اگر `--creator` **صراحتاً** داده شود، شاخه `else` (چک‌های cashback و sharing-config در خط136-144) **کلاً دور زده می‌شود**. یعنی برای سکه cashback یا sharing، اسکریپت با `--creator` همچنان تراکنش collect می‌سازد.
- تحلیل بهره‌برداری: مقصد باز هم خودِ `creator` است؛ برای سکه‌های sharing، خزانه سازنده انسانی معمولاً خالی است (کارمزد در `creatorVaultPda(sharingConfigPda)` انباشته می‌شود — SKILL.md:256). پس حداکثر پیامد: تراکنش بی‌اثر/شکست on-chain یا جمع‌آوری زودهنگامِ مبلغی که متعلق به خود creator است — **نه سرقت از سهام‌داران توسط مهاجم**. طبقه‌بندی: **LOW** (validation gap)، نه A1.

### A12. فرض نادرست درباره authorization برنامه بالادستی — **UNVERIFIED (upstream)**
- «جمع‌پذیری permissionless» و « distribute permissionless» ادعاهای SDK/مستندات‌اند؛ کد on-chain بسته است و فقط IDL در دسترس. بررسی دقیق constraintها (مثلاً `update_fee_shares` باید جمع ۱۰۰۰۰ و authority را چک کند؛ `distributeCreatorFees` باید remainingAccounts را با config تطبیق دهد) **ممکن نبود** — در `14-final` به‌عنوان محدودیت ثبت شده است.

## کارمزد: سؤالات تکمیلی

- **جمع‌آوری قبل از ایجاد sharing config:** اگر کارمزدهای انباشته قبل از migrate در `creatorVaultPda(creator)` انسانی بمانند و `collect` آن‌ها را به wallet خود creator بفرستد — آیا نقض split جدید است؟ بستگی به رفتار on-chain هنگام `createFeeSharingConfig` (آیا موجودی migrate می‌شود؟) دارد — **UNVERIFIED / P-03**. حتی در بدترین حالت، گیرنده creator است نه مهاجم.
- **آدرس mint در collect اصلاً به instruction نمی‌رسد:** `collectCreatorFee` فقط `creator` را می‌گیرد؛ vault per-creator است (seed بدون mint). `--mint` صرفاً برای استخراج creator به کار می‌رود. سردرگمی A11 ذاتی الگو است اما خسارت‌پذیر نیست.

## نتیجه‌گیری ماژول A
هیچ مسیر برداشت/هدایت غیرمجاز کارمزد در کد این مخزن وجود ندارد؛ یافته‌های قابل ثبت: **F-04 (LOW)**، شکاف `--creator` (A11، LOW)، و P-03 (upstream، کم‌اطمینان). شکست بارگذاری اسکریپت‌ها (F-01/F-02) عملکرد ماژول را عملاً از کار انداخته اما fail-closed است.
