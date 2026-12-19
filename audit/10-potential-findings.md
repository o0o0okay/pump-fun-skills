# یافته‌های بالقوه (POTENTIAL — بدون ارتقا به CONFIRMED)

> هر مورد: فرضیه، شواهد موجود، پیش‌نیازهای باقی‌مانده، و طبقه‌بندی صادق. هیچ‌کدام «تأییدشده» اعلام نشده‌اند.

---

## P-01 — افزایش اعتبار پرداخت بدون پرداخت واقعی در صورت سردرگمی cluster (MEDIUM بالقوه)

- **فرضیه:** merchant با `environment="mainnet"` اما Connection به devnet (یا برعکس) پیکربندی شده باشد؛ برای فاکتور ناموجود API پاسخ non-200 دهد؛ fallback RPC به Connection اشتباه پرداخت رایگان devnet را «معتود» ببیند → credit بدون پرداخت واقعی.
- **شواهد موجود:** PoC T10/T11 (مکانیزم کامل: `environment` فقط میزبان API را عوض می‌کند؛ پرداخت devnet با پارامترهای mainnet → `true`). هیچ بررسی genesis-hash در SDK نیست.
- **پیش‌نیازهای باقی‌مانده:** (۱) رفتار سرور `fun-block.pump.fun` برای invoice-id ناموجود (non-200 به‌جای 200 با فیلدهای خالی) — **UNVERIFIED** (میزبان در sandbox در دسترس نبود)؛ (۲) پیکربندی نادرست Connection توسط integrator.
- **شکست‌دهنده:** اگر سرور برای ناموجود 200+null برگرداند (مسیر بدون throw → بدون fallback → `false`)، پیش‌نیاز (۱) ساقط و این یافته **NOT EXPLOITABLE** می‌شود.
- **طبقه‌بندی:** HIGH-CONFIDENCE POTENTIAL / **MEDIUM** (پیش‌نیازها ناقص‌اند).
- **PoC:** `audit/pocs/aps-test.cjs` (T10, T11).

---

## P-02 — تأیید پرداخت از یک «oracle» واحد (HTTP بدون تأیید on-chain) (اطلاعاتی/Trust-boundary)

- **فرضیه:** در صورت سرقت/سوءاستفاده از `fun-block.pump.fun` (یا MITM پیش از TLS)، `validateInvoicePayment` بدون هیچ‌گونه cross-check روی زنجیره `true` برمی‌گرداند.
- **شواهد:** PoC T9 (پاسخ 200 مطابق → `true` حتی بدون Connection).
- **طبقه‌بندی:** Trust-boundary ذاتی معماری (سرور خودی pump + HTTPS) — نه باگ مخزن. ثبت به‌عنوان اطلاعات.
- **شکست‌دهنده:** اگر integrator پرداخت را جداگانه on-chain verify کند (الگوی «Double-Verification» SKILL:442-455) ریسک از بین می‌رود.

---

## P-03 — کارمزد creator در پنجره میان `create` و `createFeeSharingConfig` قابل برداشت توسط creator است (اطلاعاتی/Upstream)

- **فرضیه:** creator (خودِ کاربر) می‌تواند پیش از ساخت sharing config، `collect_creator_fee` را به `creator_fee_recipient` خودش بزند و سپس با creator-share=10000 sharing بسازد.
- **شواهد:** کد SDKها (مسیر جمع = `creator` در هر حالت) + مستندات upstream. **هیچ اجرایی/استقراری بازبینی نشد** — مخزن فقط تولیدکننده تراکنش است.
- **طبقه‌بندی:** UNVERIFIED (upstream/on-chain) — خارج از scope تأیید ما. creator خودِ ذینفع است (خودزنی/کنترل‌پذیر)، نه سرقت توسط ثالث.
- **شکست‌دهنده:** اگر پنجره عملاً صفر (یک تراکنش) باشد یا قیود program مانع شوند.

---

## P-04 — نبود سقف tip در `--tip-sol` (self-harm اپراتور) (پایین)

- **فرضیه:** `--tip-sol` فقط ≥0 چک می‌شود؛ مقدار بزرگ (مثلاً `1e9`) → `SystemProgram.transfer` مبلغ هنگفت از حساب خودِ اپراتور.
- **شواهد:** `coin-fees/scripts/args.mjs:77-84` و `create-coin/scripts/args.mjs:87-94` (و `build-*` مربوطه) — بدون سقف؛ `Math.floor(tipSol * 1e9)` (نتیجه integer، درست). باگ `tipSol * 1e9` شناور (F11) **رد شد**.
- **طبقه‌بندی:** LOW (self-harm، نه بهره‌برداری بیگانه). اصلاح: سقف معقول (مثلاً ≤1 SOL).

---

## P-05 — اعتماد به محتوای ALT و تخمین priority fee از RPC (اطلاعاتی)

- **فرضیه:** RPC دروغ‌گو → محتوای address lookup table یا `getPriorityFeeEstimate` دستکاری‌شده → رفتار خارج از انتظار.
- **شواهد:** `getAddressLookupTable` و `getPriorityFeeEstimate` مستقیم از `SOLANA_RPC_URL` (`create-coin-tx.mjs:167`, `compute.mjs:58`). تحلیل: مسیر تأیید (confirm) همچنان از همان RPC می‌آید → صدمه به مهاجم محدود به slippage خودش (B8)؛ priority fee تخمینی است با کف/سقف.
- **طبقه‌بندی:** LOW / اطلاعاتی — معماری استاندارد Solana.

---

## P-06 — `--pool` در `collect-fees`/`distribute-fees` به mint گره نخورده است (پایین)

- **فرضیه:** اپراتور mint و `--pool` متفاوت بدهد → تراکنش با مبلغ‌های mint و pool متفاوت ساخته می‌شود و یا رد on-chain می‌شود یا (در صورت ناهماهنگی) رفتار نامشخص.
- **شواهد:** `coin-fees.mjs:197` (`requirePublicKey(args.pool)` بدون binding) و `:287`. SKILL مثال pool را از همان mint می‌گیرد (مستندات درست است؛ اعتبارسنجی کدی نیست).
- **طبقه‌بندی:** LOW — عاملِ اشتباهِ اپراتور، مسیر اجرا هم fail-closed محتمل است. اصلاح: بررسی pool ∈ {creator ATA} یا مشتق‌سازی خودکار.

---

## P-07 — memo یکتای فاکتور با `Math.random()` (پایین/اطلاعاتی)

- **فرضیه:** `Math.random` کافی برای یکتایی کریپتوگرافانه نیست؛ collision عملاً یکسان‌سازی فاکتورهای هم‌پارامتر → ادغام پرداخت (D3).
- **شواهد:** `tokenized-agents/SKILL.md:250`. خودِ PDA پارامترها را هش می‌کند — یعنی ادغام فقط وقتی merchant عمداً/تصادفاً **دقیقاً همان memo+مبلغ+زمان** را بسازد.
- **طبقه‌بندی:** LOW (خطای یکپارچه‌سازی) — راه‌حل: UUID یک‌بارمصرف + ثبت سفارش.

---

## P-08 — ناهمگنی `create-coin/references/METADATA.md` با SKILL (اطلاعاتی)

- **شواهد:** `references/METADATA.md` هنوز دستور `@pump-fun/pump-skill` قدیمی (npm/کلید باینری خراب — F7 قدیمی) را می‌گوید؛ SKILL فعلی درست است.
- **طبقه‌بندی:** اطلاعاتی (سند جانبی — اگرچه بخشی از 61 فایل tracked).

---

## جدول خلاصه

| ID | عنوان | طبقه‌بندی | شدت بالقوه |
|----|-------|-----------|-------------|
| P-01 | credit بدون پرداخت (cluster-confusion) | HIGH-CONFIDENCE POTENTIAL | **MEDIUM** |
| P-02 | oracle واحد HTTP | Trust-boundary | اطلاعاتی |
| P-03 | پنجره کارمزد pre-sharing | UNVERIFIED upstream | اطلاعاتی |
| P-04 | بدون سقف tip | LOW | پایین |
| P-05 | اعتماد به ALT/fee-estimate | LOW | اطلاعاتی |
| P-06 | `--pool` بدون binding | LOW | پایین |
| P-07 | memo با Math.random | LOW | پایین |
| P-08 | ناهمگنی METADATA.md | اطلاعاتی | اطلاعاتی |
