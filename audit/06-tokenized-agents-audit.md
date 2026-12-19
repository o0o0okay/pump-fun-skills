# ماژول D — ممیزی پرداخت/فاکتور عامل‌های توکنی‌شده (Tokenized Agents / Payments)

**هدف:** `tokenized-agents/{SKILL,SCENARIOS,WALLET_INTEGRATION}.md` (+ نسخه‌های `references/`) و کد واقعی اعتبارسنجی در `@pump-fun/agent-payments-sdk@3.0.3` (و `3.0.2`، `1.0.7` برای مقایسه) — **بازبینی منبع + PoC رفتاری با mock**.
**نکته:** `tokenized-agents/` هیچ اسکریپتی ندارد؛ منطق حساس کاملاً در SDK است.

## معماری اعتبارسنجی (استخراج‌شده از `dist/index.js`)

```
validateInvoicePayment({user, currencyMint, amount, memo, startTime, endTime}):
  invoiceId = getInvoiceIdPDA(mint, currencyMint, amount, memo, startTime, endTime)
  try:
    url = new URL("/agents/invoice-id", environment==="devnet"
                  ? "https://blockchain-client.internal.pump.fun"
                  : "https://fun-block.pump.fun")
    GET url?invoice-id=<b58>&mint=<b58>
    if (response.ok):
      return ۷ بریمیت معادل (user, tokenized_agent_mint, currency_mint,
             amount, memo, start_time, end_time)   # بدون هیچ بررسی cluster/finality
  catch:  # شبکه یا JSON خراب
    (ادامه به fallback)
  return validateInvoicePaymentViaRpc(...):
    if (!connection) throw "Connection is required"        # ← مستندات false می‌گوید! (F-05)
    sigs = connection.getSignaturesForAddress(invoiceId)
    for sig of sigs:
      tx = connection.getTransaction(sig, {maxSupportedTransactionVersion: 0})
      if (!tx || tx.meta?.err) continue                    # ← تراکنش ناموفق فیلتر می‌شود (D13 رد شد)
      parse logs با Anchor EventParser → agentAcceptPaymentEvent
      match ۷ فیلد (user, mint, currency, amount, memo, start, end) → true
    return false
```

## نتیجه فرضیه‌ها

### D1. دور زدن اعتبارسنجی پرداخت — **NOT EXPLOITABLE با کنترل‌های موجود**
- مسیر HTTP هر ۷ فیلد را جداگانه چک می‌کند (PoC T2/T3: تک‌تک mutationها → `false`)؛ مسیر RPC همان ۷ فیلد را از event on-chain چک می‌کند (T7: مبلغ غلط → `false`).
- بدون Connection و بدون پاسخ HTTP معتبر → `false`/استثنا — **credit بدون داده معتبر ممکن نشد**.

### D2. حمله replay — **NOT EXPLOITABLE (طراحی on-chain)**
- Invoice ID PDA قطعی است (PoC T1: برابری با بازتولید مستقل seedهای مستند + program `AgenTMiC2hvxGebTsgmsD4HHBa8WEcqGFf87iwRRxLo7`)؛ برنامه on-chain از پرداخت تکراری همان PDA جلوگیری می‌کند (SKILL.md:246-248). خودِ `validateInvoicePayment` خواندن idempotent است — replayِ آن خسارتی ندارد مگر integrator چند بار credit کند (خطای سمت merchant).

### D3. پذیرش فاکتور تکراری — **NOT EXPLOITABLE در SDK / اطلاعاتی در سمت merchant**
- SDK وضعیت «سفارش» ندارد؛ فقط «این پارامترها پرداخت شده‌اند» را می‌گوید. اگر merchant برای دو سفارش مختلف **یکسان‌سازی memo** کند، یک پرداخت هر دو را `true` می‌کند. SKILL.md:250 صراحتاً «Generate a unique `memo` for each invoice» را اجباری کرده (با `Math.random` — ناکافی رمزنگارانه، P-07). ریسک ادغام، نه باگ SDK.

### D4. اعتبارسنجی نادرست گیرنده — **NOT EXPLOITABLE (مشاهده‌شده)**
- `data.user === user.toBase58()` در HTTP و `ct.user.equals(l)` در RPC — گیرندهِ انتظارِ merchant با پرداخت‌کننده رویداد تطبیق داده می‌شود.

### D5. اعتبارسنجی نادرست مبلغ — **NOT EXPLOITABLE (مشاهده‌شده)**
- `new BN(x.amount).eq(new BN(amount))` (HTTP) و `ct.amount.eq(k)` (RPC) — PoC T3/T7. نکته نوعی: پارامتر `amount` باید `number` باشد (SKILL:412)؛ رشته/کسری → رفتار BN (در تست S4 دیدیم string concat در جاهای دیگر می‌تواند غافلگیر کند) — اینجا `new BN("1000000")` درست کار می‌کند.

### D6. جایگزینی token mint پرداخت — **NOT EXPLOITABLE**
- `currencyMint` در PDA (seedها) و در هر دو مسیر چک می‌شود؛ پرداخت با USDC برای فاکتور wSOL → PDA متفاوت → match نمی‌شود.

### D7. سردرگمی network/cluster — **HIGH-CONFIDENCE POTENTIAL → P-01 (میانی/ MEDIUM بالقوه)**
- **شواهد:** (۱) هیچ بررسی genesis-hash/cluster در SDK وجود ندارد؛ (۲) PoC T10: `environment` فقط میزبان API را عوض می‌کند؛ (۳) PoC T11: با `environment="mainnet"` و Connection دلخواه، fallback RPC پرداختِ «مشهود در آن connection» را `true` می‌کند.
- **سناریوی بهره‌برداری:** merchant اصلی با `new PumpAgent(mint, "mainnet", connectionToDevnet)` (پیکربندی نادرست رایج: env var اشتباه) → فاکتور mainnet پرداخت نشده → HTTP 404 → fallback به connection → مهاجم همان پارامترها را روی **devnet** (رایگان) پرداخت می‌کند → `true` → تحویل خدمت بدون پرداخت واقعی.
- **پیش‌نیازها:** (الف) پاسخ non-200 از API برای فاکتور ناموجود (رفتار طبیعی REST و مطابق متن SKILL:401 «non-200 status» — اما رفتار سرور **UNVERIFIED** چون قابل دسترسی نبود)؛ (ب) پیکربندی نادرست Connection/توسط integrator.
- **طبقه‌بندی:** HIGH-CONFIDENCE POTENTIAL (مکانیزم اثبات‌شده)، شدت **MEDIUM بالقوه** — نه CONFIRMED چون پیش‌نیاز خارجی (پیکربندی + رفتار API) کامل نشد.

### D8. ضعف در تأیید امضا — **NOT EXPLOITABLE در معنای کلاسیک / اطلاعاتی**
- `validateInvoicePayment` اصلاً signature نمی‌گیرد؛ کلید اتصال، PDA قطعی از پارامترهاست. امضا/فیلد on-chain از طریق رویداد event کدگذاری‌شده با program discriminator تأیید می‌شود (نه فقط وجود تراکنش). اعتماد به API جایگزین تأیید مستقیم شده — بخشی از P-02.

### D9. نبود بررسی finality — **LOW-CONFIDENCE POTENTIAL (زیرمجموعه P-01)**
- مسیر HTTP: هیچ مفهوم commitment ندارد (رکورد سمت سرور — رفتار سرور UNVERIFIED).
- مسیر RPC: `getTransaction` با commitment پیش‌فرض Connection (مثلاً `confirmed` روی `new Connection(url)` بدون commitment صریح). تراکنش confirmed می‌تواند در تئوری fork شود (نادر) — بدون `finalized`. طبقه‌بندی: **LOW**، بدون PoC واقعی fork.

### D10. مدیریت ناکافی تأیید — **اطلاعاتی**
- نمونه‌های SKILL از `confirmTransaction(..., "confirmed")` استفاده می‌کنند (قابل قبول برای UX؛ نه settlement نهایی).

### D11. شرایط مسابقه state پرداخت — **NOT EXPLOITABLE (مشاهده‌شده)**
- PoC T8: پاسخ HTTP 200 با mismatch → `false` **بدون** مشورت با fallback (بدون race دو منبع). منابع به‌ترتیب (اول HTTP، در شکست RPC) — نتایج متناقض بین دو منبع ممکن است اما credit فقط از یکی می‌آید.

### D12. اعتماد ناامن به پاسخ RPC/API — **P-02 (اطلاعاتی/بالقوه)**
- PoC T9: پاسخ HTTP مطابق → `true` **بدون هیچ بررسی on-chain و بدون Connection** — یعنی **سلامت کل زنجیره اعتبارسنجی به صداقت TLS و سرور `fun-block.pump.fun`** گره خورده است. اگر API (یا مسیر network تا آن) به دست مهاجم درآید → credit جعلی. کنترل موجود: HTTPS + مالکیت دامنه توسط pump. طبقه‌بندی: trust-boundary ذاتی (طراحی)، نه باگ مخزن.

### D13. اعتبارسنجی تراکنش شکست‌خورده — **FALSE POSITIVE (رد شد — PoC T5)**
- کد صراحتاً `if (!kt || kt.meta?.err) continue` دارد؛ تراکنشِ دارای رویدادِ منطبق ولی `meta.err != null` → `false` برگشت. **فرض اولیه ما (که رویدادِ موجود در log تراکنشِ شکست‌خورده credit می‌شود) با PoC رد شد.**

### D14. برخورد شناسه فاکتور — **NOT EXPLOITABLE در SDK / اطلاعاتی (D3)**
- شناسه = hash پارامترها (PDA)؛ برخورد عملاً یعنی پارامترهای یکسان → همان فاکتور. ریسک فقط عدم‌یکتایی memo توسط merchant.

### D15. نسبت پرداخت به agent اشتباه — **NOT EXPLOITABLE (مشاهده‌شده)**
- `mint` (agent token) در PDA، در query API و در هر دو مسیر match می‌شود؛ پرداخت برای agent دیگر → PDA دیگر → `false`.

## یافته تأییدشده این ماژول: F-05
`validateInvoicePayment` بدون `Connection` و با HTTP non-200، به‌جای `false` (مستندات SKILL.md:401) استثنا پرتاب می‌کند: `Error: Connection is required` (PoC T4). اثر: کد نمونه «Simple Backend Verification» (SKILL:427-440، بدون Connection) می‌تواند exception نگرفته بالا بیاورد؛ بسته به try/catch integrator، یا availability مشکل دارد یا (اگر catch شود و مقدار پیش‌فرض false بماند) امن می‌ماند. طبقه‌بندی **CONFIRMED / LOW**.

## نتیجه‌گیری ماژول D
زنجیره پرداخت از نظر مکانیزم‌های کلاسیک (replay، دستکاری مبلغ/گیرنده/mint، تراکنش ناموفق) **محکم** است و PoCها آن را تأیید کردند. ریسک واقعی، **مرز اعتماد cluster و API** است: P-01 (MEDIUM بالقوه) و P-02 (اطلاعاتی) + F-05 (LOW).
