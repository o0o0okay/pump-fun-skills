# فرضیه‌های ردشده / False Positives (دارای شواهد ابطال)

> فهرست صادقانهٔ آنچه در طول ممیزی **به‌عنوان یافته شروع شد و با شواهد رد شد** — و دلیل. هیچ‌کدام به یافته ارتقا نیافته‌اند.

| # | فرضیه اولیه | شواهد ابطال | نتیجه |
|---|------------|-------------|--------|
| 1 | **D13:** رویدادِ موجود در لاگِ تراکنشِ **شکست‌خورده** باعث credit جعلی می‌شود | PoC `aps-test.cjs` T5: تراکنش mock با `meta.err` و رویداد مطابق → `validateInvoicePaymentViaRpc` = **`false`** — کد صراحتاً `if (!kt \|\| kt.meta?.err) continue` دارد (`agent-payments-sdk` dist) | **NOT EXPLOITABLE** |
| 2 | **D12-تکمیلی:** 200 بدون مطابقت باعث credit می‌شود | PoC T8: HTTP 200 با mismatch → `false` (بدون مشورت fallback) | **NOT EXPLOITABLE** |
| 3 | **B11 (F11 قدیمی):** `tipSol * 1e9` خطای floating-point → مبلغ tip نادرست | پنج مورد تست (`0.001`, `1`, `0.1`, `1.05`, `0.000000001`) → همگی integer دقیق؛ `Number.MAX_SAFE_INTEGER/1e9` هم دقیق | **NOT EXPLOITABLE** (فقط نبود سقف → P-04) |
| 4 | **P5 قدیمی:** تبدیل SOL↔lamports کسری `0.29` خطا می‌دهد | PoC `lib-test.mjs` P5: `Math.floor(0.29*1e9)` = `290000000` = مقدار مرجع **دقیق** | **NOT EXPLOITABLE** |
| 5 | **D8-تکمیلی:** اثبات `validateInvoicePayment` صرفاً «وجود تراکنش» است | PoC T7: مبلغ نامتطابق در رویداد → `false`؛ متنابع: match هر ۷ فیلد + event discriminator | **NOT EXPLOITABLE** |
| 6 | **C8-تکمیلی:** بدون `connection` دستور create ممکن است بی‌محابا ادامه یابد | `build-create-coin-tx.mjs:159` (خطای صریح بدون `connection`) — مسیر `POST /agents/create-coin` اصلاً اسکریپت نیست (server-built) | **NOT EXPLOITABLE** (مسیر script) |
| 7 | **F2 قدیمی:** توزیع کارمزد می‌تواند به آدرس دلخواه (غیر creator) برود | dest از sharing-config on-chain (`creator`/`creatorVaultPda`) می‌آید؛ پرداخت‌کننده `user` (سهام‌دار) است و مسیر `createFeeSharingConfig` payer=creator می‌شود (fail-closed اگر `user ≠ creator`) — در کد SDK و IDLها | **NOT EXPLOITABLE** |
| 8 | **F11/D11:** race بین HTTP و RPC باعث credit دوباره می‌شود | کد: `return` در اولین 200-valid (بدون race دو منبع) — PoC T8 | **NOT EXPLOITABLE** (اطلاعاتی) |
| 9 | **H-D1:** باگ حسابداری در `validateInvoicePayment` (مبنا برای D) | مرور کامل source: تطبیق ۷ فیلد + event parsing + فیلتر `meta.err` — هیچ ناهماهنگی مبنایی یافت نشد | **H-D1 رد شد** |
| 10 | **F7 قدیمی:** دستور نصب `npm i -g @pump-fun/pump-skill@latest` کلید باینری خراب تولید می‌کند (نکته: F7 از حذف فایل قدیمی باقی ماند) | صرفاً **historical** — repo آرشیو شده (2026-11-03)؛ از scope «فعال» خارج اما در 00-executive-summary ثبت است | **خارج از scope فعال** |
| 11 | **گم شدن فایل قدیمی `swap/scripts/pumpfun-skill/` (pump-skill)** | `git ls-tree HEAD` = 61 فایل، هیچ `pump-skill` در هیچ commit؛ فایل tracked فعلی: SKILL + 6 اسکریپت + lib | **مدیریت‌شده:** مخزن همین 61 فایل است؛ فایل‌های ناپدیدشدهٔ میانی session به حساب نمی‌آیند |
| 12 | **`bn.js` 5.2.x آسیب‌پذیر است (GHSA-378v-28hj-76wf)** | Range دقیق `>=5.0.0, <5.2.3`؛ نسخه قفل‌شده = **5.2.3** (= اولین نسخه پچ) | **آسیب‌پذیر نیست** |
| 13 | **`@solana/web3.js` قفل‌شده آسیب‌پذیر است** | GHSA-jcxm `>=1.95.6,<1.95.8` و GHSA-8m45 `>=1.90,<1.91.3` — قفل = 1.98.2 (بالاتر از هر دو) | **آسیب‌پذیر نیست** |
| 14 | **S6-S9 (shareholders):** انواع معتبرِ دیگر مثل `0x…`/رشته‌های عددی باید پذیرفته شوند | خودِ PoC S6: `"0x1388"` = 5000 باینری و S9 رشته عددی — پذیرفت؛ این **شواهد F-04** بود، نه ابطال. (ثبت شد تا اشتباهی به‌عنوان «نیازمندی ردشده» خوانده نشود) | **تبدیل به شواهد F-04** |

**نکته روش‌شناختی:** هر یافتهٔ CONFIRMED در 09 با معیار «شواهد مستقیم اجرا یا منبع» نوشته شده؛ هر موردی که فقط «محتمل» بود در 10 مانده است — بدون ارتقا.
