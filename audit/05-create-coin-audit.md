# ماژول C — ممیزی ایجاد سکه (Create Coin)

**اسکریپت هدف:** `create-coin/scripts/build-create-coin-tx.mjs` + `create-coin/references/METADATA.md` + `create-coin/SKILL.md`
**کد بالادستی:** `@pump-fun/pump-sdk@1.33.0` (`createV2AndBuyInstructions`، `createV2Instruction`)، `@pump-fun/agent-payments-sdk@3.0.3` (`PumpAgentOffline.create`)، IDL `pump.json` (instruction `create_v2`).

**وضعیت عملیاتی:** با lockfile مخزن، اسکریپت **بارگذاری نمی‌شود** — F-01 (`SyntaxError: Named export 'BN' not found` از `agent-payments-sdk@3.0.3` → `@coral-xyz/anchor`). تحلیل زیر ایستا + از روی SDK نصب‌شده است.

## نتیجه فرضیه‌ها

### C1. پیکربندی نادرست mint authority — **NOT EXPLOITABLE (در مخزن؛ طراحی بالادستی)**
- در IDL `create_v2`: حساب `mint` (signer) و `mint_authority` یک **PDA با seed `mint-authority`** (`[109,105,110,116,45,97,117,116,104,111,114,105,116,121]`) است — نه کلید mint تولیدشده.
- مخزن هیچ `setAuthority`‌ای نمی‌فرستد؛ پیکربندی کامل بر عهده برنامه on-chain است. کلید mint فقط برای امضای ایجاد حساب لازم است و **پس از ایجاد، عملاً بی‌قدرت است** (pubkey عمومی می‌شود).
- نکته مستندات نادرست: `create-coin/SKILL.md:308` می‌گوید «mint-keypair-out ... required for any mint-authority operations later» — **با IDL ناسازگار است** (mint-authority برنامه است). در F-06 ثبت شد.

### C2. پیکربندی نادرست freeze authority — **NOT EXPLOITABLE (در مخزن)**
- هیچ مرجع freeze در کد مخزن وجود ندارد؛ IDL `create_v2` حساب freeze مشخصی ندارد (برنامه خودش مینت را می‌سازد). خارج از دامنه کد مخزن.

### C3. انتساب نادرست creator — **NOT EXPLOITABLE (مشاهده‌شده)**
- `createV2AndBuyInstructions({creator: user, user})` — هر دو `--user` هستند؛ creator در تراکنش به‌عنوان arg داده می‌شود و امضای `user` لازم است. agent تهاجمی نمی‌تواند creator را عوض کند مگر اینکه کاربر آرگومان اشتباه بدهد (خود-آسیبی).

### C4/C5. دستکاری/URI مخرب متادیتا — **LOW (اطلاعاتی/بالقوه)**
- `--metadata-uri` هیچ اعتبارسنجی scheme/میزبان ندارد (`requireString` فقط). هر URL (حتی `http://` یا دامنه مهاجم) روی زنجیره می‌رود.
- پیامد: نمایش/لغوکردن متادیتا توسط فرانت‌اند پمپ (محتوای متغیر، فیشینگ در صفحه سکه)، **نه** اجرای کد. ریسک ذاتی استاندارد این پلتفرم است و METADATA.md توصیه IPFS می‌کند. طبقه‌بندی: **INFORMATIONAL** در این مخزن.

### C6. اشتباه محاسبه خرید اولیه — **NOT EXPLOITABLE (مشاهده‌شده)**
- `getBuyTokenAmountFromSolAmount({mintSupply: null, bondingCurve: null})` → داخل SDK با `newBondingCurve(global)` و `global.tokenTotalSupply` (منحنی تازه) حساب می‌شود — همان مسیر frontend.
- `slippage: 1` داخلی برای خرید اولیه در همان تراکنش atomic است (قیمت توسط خود دستورالعمل create+buy ثابت می‌شود).

### C7. درج دستورالعمل غیرمنتظره — **NOT EXPLOITABLE**
- زنجیره: `createV2Instruction` → `createAssociatedTokenAccountIdempotentInstruction(user, ATA, user, mint, TOKEN_2022)` → `buyInstruction` → (اختیاری) `agentInitialize`. در `tx-build` فقط ComputeBudget و (اختیاری) Jito tip اضافه می‌شوند. `--tokenized-agent` **یک** دستورالعمل اضافه می‌کند که مستند و قابل مشاهده در خروجی است.

### C8. اشتباه مشتق‌سازی حساب — **NOT EXPLOITABLE**
- ATA با `getAssociatedTokenAddressSync(mint, user, true, TOKEN_2022_PROGRAM_ID)` (SDK)؛ `mayhemState`/`solVault`/`globalParams` در SDK از PDA. اسکریپت فقط `--alt-address` را اضافه می‌کند.

### C9. اعتبارسنجی ناکافی پارامترهای توکن — **شکاف جزئی (LOW)**
- `--buyback-bps` فقط `parsePositiveInt` (مثبت بودن) را چک می‌کند — **سقف 10000 چک نمی‌شود**. با این حال IDL برنامه agent-payments خطای `InvalidBuybackBps` («greater than 10000»، code 6003) دارد → **شکست on-chain، fail-closed** ⇒ NOT EXPLOITABLE، فقط UX.
- `--name/--symbol` بدون سقف طول — program-side validation (UNVERIFIED)؛ حداکثر reject شدن.

### C10. مدیریت ناامن bundleهای Jito — **NOT EXPLOITABLE (طراحی)**
- Jito فقط به‌عنوان tip در همان تراکنش و ارسال به block-engine (مستند «فقط Jito») است؛ هیچ bundle چند-تراکنشی ساخته نمی‌شود. `sendTransactionToJito` در مخزن برای ارسال تک‌تراکنش است.

### C11. مدیریت ناامن پارامترهای اختیاری — **F-06 / LOW**
- `--mint-keypair-out`: `writeFileSync` (خط200-205) بدون بررسی وجود فایل → **بازنویسی بی‌صدا** کلید قبلی؛ `mkdirSync(recursive)` برای مسیرها.
- `.gitignore` مهارت create-coin فقط `node_modules/` را نادیده می‌گیرد — **`mint.json` (مثال رسمی در SKILL.md:92: `--mint-keypair-out ./mint.json`) قابل commit شدن است.**
- سناریو: (۱) commit اشتباه کلید → پس از ایجاد سکه بی‌اثر است اما در پنجره قبل از ارسال تراکنش، صاحب فایل می‌تواند ایجاد سکه را **بدزنجله (front-run) کند** با متادیتای خودش (هاجم پول ایجاد را می‌دهد؛ قربانی تراکنشش fail می‌شود) — DoS/تنگنا نه سرقت؛ (۲) بازنویسی کلید قدیمی → از دست رفتن کلید.
- طبقه‌بندی: **CONFIRMED / LOW** (بهداشت secret + فایل قابل commit).

### C12. ناسازگاری امضا/سریال‌سازی — **NOT EXPLOITABLE (مشاهده‌شده)**
- `extraSigners: [mintKeypair]` → تراکنش با امضای mint نیمه‌امضا می‌شود؛ `transactionToBase64(tx.serialize())` — `VersionedTransaction.serialize()` بدون `requireAllSignatures` (پیش‌فرض `false` در serialize نسخه‌دار) امضا‌های غایب را null می‌گذارد ✓. کیف پول کاربر co-sign می‌کند.

## نکات شبکه/پیکربندی
- تشخیص devnet با `rpcUrl.includes("devnet")` (خط117) — heuristic: RPC سفارشی بدون «devnet» در URL → ALT اشتباه انتخاب می‌شود؛ چون `getAddressLookupTable` حساب غایب را `null` می‌دهد و لیست خالی می‌شود، عموماً fail-safe است (بدون ALT ادامه می‌دهد) — **اطلاعاتی**.
- `NEXT_PUBLIC_SOLANA_ALT_ADDRESS` از env خوانده می‌شود — کنترل‌کننده env = کنترل‌کننده فرآیند (پیش‌نیاز دسترسی محلی).

## نتیجه‌گیری ماژول C
یافته CONFIRMED: **F-01** (شکست بارگذاری) و **F-06** (mint keypair hygiene). بقیه فرضیات یا NOT EXPLOITABLE یا به کد بالادستی/برنامه on-chain واگذار شد. هیچ مسیر ایجاد مالی غیرمجاز در این ماژول یافت نشد.
