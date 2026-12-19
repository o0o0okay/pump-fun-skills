# نقشه سطح حمله (Attack Surface Map)

## ۱. اجزای قابل فراخوانی عمومی (Publicly Callable)

| مؤلفه | نحوه فراخوانی | کنترل ورودی |
|-------|----------------|-------------|
| `swap/scripts/build-buy-bonding-tx.mjs` | CLI | `requirePublicKey` + `parsePositiveInt` برای amount ✓ |
| `swap/scripts/build-sell-bonding-tx.mjs` | CLI | `BN(string,10)` + بررسی `>0` ✓ |
| `swap/scripts/build-buy-amm-tx.mjs` / `build-sell-amm-tx.mjs` | CLI | `--pool` یا `--mint` (فقط یکی) — **بدون ارتباط pool↔mint هنگام `--pool`** |
| `swap/scripts/fetch-coin.mjs` | CLI | فقط `requireString` — **بدون اعتبارسنجی base58** (F-03) |
| `swap/scripts/print-balances.mjs` | CLI | `requirePublicKey` ✓ (wallet و mint هر دو) |
| `coin-fees/scripts/build-collect-fee-tx.mjs` | CLI | `--creator` اختیاری؛ شاخه `--creator` **چک‌های cashback/sharing را دور می‌زند** (خط87) |
| `coin-fees/scripts/build-distribute-fees-tx.mjs` | CLI | بدون `--creator`؛ state از chain |
| `coin-fees/scripts/build-sharing-config-tx.mjs` | CLI | `parseShareholders` (خط75-124) — **بدون `Number.isInteger`** (F-04) |
| `coin-fees/scripts/fetch-fee-info.mjs` / `fetch-distributable-info.mjs` | CLI | فقط‌خواندنی؛ `SIMULATION_SIGNER` hardcoded |
| `create-coin/scripts/build-create-coin-tx.mjs` | CLI | `--metadata-uri` بدون اعتبارسنجی scheme؛ `--mint-keypair-out` بازنویسی بدون بررسی (F-06) |
| `tokenized-agents` (بدون اسکریپت) | مستندات/الگوی کد برای integratorها | `validateInvoicePayment` در SDK |
| `POST /agents/*` روی `fun-block.pump.fun` | توسط agent/ integrator | خارج از کد مخزن — مرز اعتماد P-02 |

## ۲. ورودی‌های کنترل‌شده توسط مهاجم (در صورت نفوذ به جریان agent)

1. **آرگومان‌های CLI** — به‌ویژه `--mint` در `fetch-coin` (بدون اعتبارسنجی)، `--pool` در اسکریپت‌های AMM، `--shareholders` JSON، `--tip-sol`، `--metadata-uri`.
2. **پاسخ RPC** — state حساب‌ها، `blockhash`، محتوای Address Lookup Table، `getPriorityFeeEstimate` (سقف‌گذاری شده: کف 100k، سقف 5M microlamports در `compute.mjs`).
3. **پاسخ HTTP API** — `coins-v2` (تصمیم `complete`/`pump_swap_pool`/`bonding_curve`)؛ API اعتبارسنجی پرداخت (P-01/P-02).
4. **متغیرهای محیطی** — `SOLANA_RPC_URL` (کل state و بلوک‌هش از آن می‌آید)، `PUMP_COINS_V2_BASE` (میزبان URL)، `NEXT_PUBLIC_SOLANA_ALT_ADDRESS`.
5. **محتوای `SKILL.md`** — ورودی prompt برای agent (خارج از دامنه کد، اما مرز اعتماد واقعی).

## ۳. نقشه داده‌جریان به‌تفکیک عملیات مالی

### ۳.۱ خرید/فروش (Swap)
```
--amount/--slippage/--mint/--pool → args.mjs
  → tokenProgramIdFromMint(mint)            [RPC: owner مینت = Token/Token-2022 ✓]
  → fetchGlobal + fetchFeeConfig            [RPC]
  → decodeBondingCurve + بررسی complete     [on-chain truth ✓]
  → getBuyTokenAmountFromSolAmount (floor)  [SDK]
  → getBuySolAmountFromTokenAmount          [SDK — تطبیق با frontend]
  → PUMP_SDK.buyInstructions(slippage)      [SDK: min-out از slippage]
  → buildAndPartialSignTx                   [بدون امضا؛ tip فقط با flag]
  → base64 → کیف پول → send
```
نقطه‌های مرزی: اگر RPC دروغ بگوید → تراکنش on-chain رد می‌شود (slippage/بررسی‌های برنامه) — ریسک **DoS/خرابی، نه سرقت** (فرض B8).

### ۳.۲ جمع‌آوری/توزیع کارمزد (Coin Fees)
```
--mint/--user/(--creator) → fetchBondingCurve + canonicalPumpPoolPda → effectiveCreator
  → شاخه‌ها: cashback؟ sharing config؟   [در coin-fees فقط وقتی --creator غایب است!]
  → collect:  collectCoinCreatorFeeInstructions(creator, user)
              [pump collectCreatorFee(creator) + AMM collectCoinCreatorFee → ATA خود creator]
  → distribute: transferCreatorFeesToPump(coinCreator=sharingConfigPda) + distributeCreatorFees
              [shareholders از decodeSharingConfig(on-chain) → remainingAccounts]
  → sharing-config: createFeeSharingConfig(payer=creator) یا updateFeeShares(authority=user)
```
نکته کلیدی A-کلاس: **مقصد همیشه `creator` یا سهام‌داران state on-chain است؛ `user` فقط fee-payer است.**

### ۳.۳ ایجاد سکه (Create Coin)
```
--name/--symbol/--metadata-uri/--sol-lamports → Keypair.generate() (mint)
  → getBuyTokenAmountFromSolAmount(mintSupply=null, bondingCurve=null)  [منحنی اولیه]
  → createV2AndBuyInstructions (Token-2022 ATA + slippage داخلی=1)
  → [اختیاری] PumpAgentOffline.load(mint).create({authority:user, buybackBps})
  → extraSigners=[mintKeypair]  ← تنها امضای partial
  → writeFileSync(mint-keypair-out, secretKey, 0600)   [F-06]
  → base64 → کیف پول کاربر co-sign → send
```
`mint_authority` در IDL `create_v2` یک **PDA با seed `mint-authority`** است — کلید mint فقط برای امضای ایجاد حساب لازم است و authority مینت را نگه نمی‌دارد.

### ۳.۴ اعتبارسنجی پرداخت (Tokenized Agents)
```
پارامترهای فاکتور (user, currencyMint, amount, memo, startTime, endTime)
  → getInvoiceIdPDA (PDA قطعی، program AgenTM...)
  → HTTP GET fun-block.pump.fun/agents/invoice-id?invoice-id&mint   [۷ فیلد match → true]
  → در صورت خطا/ non-200: RPC fallback
       getSignaturesForAddress(invoiceId) → getTransaction
       → فیلر meta.err (تراکنش ناموفق نادیده گرفته می‌شود ✓)
       → EventParser(agentAcceptPaymentEvent) → match ۷ فیلد → true/false
  → بدون Connection: استثنا (F-05) — مستندات false می‌گوید
```
**هیچ بررسی cluster/genesis-hash در هیچ شاخه‌ای وجود ندارد (P-01).**

## ۴. نقاط ضعف اعتبارسنجی در هر مرز (خلاصه)

| مرز | وضعیت |
|-----|-------|
| اعتبارسنجی آرگومان CLI | قوی در tx-builders؛ **ضعیف در `fetch-coin.mjs`** (F-03)؛ جمع سهام بدون `isInteger` (F-04) |
| اعتبارسنجی state از RPC | `tokenProgramIdFromMint` صاحب مینت را چک می‌کند ✓؛ `complete` از chain چک می‌شود ✓؛ **به `--pool` پاس‌شده trust می‌شود** (P-06) |
| اعتبارسنجی پاسخ HTTP | `coins-v2` فقط برای تصمیم؛ `token_program` صراحتاً نادیده گرفته می‌شود ✓ |
| ساخت instruction | کاملاً در SDK؛ accountها از PDA؛ **در مخزن دستکاری instruction وجود ندارد** |
| امضا | اسکریپت‌ها امضا نمی‌کنند (جز mint در create) ✓ — «NEVER sign on behalf of user» رعایت شده |
| ارسال | اسکریپت‌ها send نمی‌کنند؛ SKILL مسیر Jito-only را هنگام `frontRunnerProtection` اجباری کرده ✓ |
| اجرای on-chain | خارج از دامنه (بسته) — کنترل‌های slippage/authority/PDA فرض می‌شوند و با IDL سازگارند |
| نتیجه/تأیید | `confirmTransaction("confirmed")` در نمونه‌های SKILL؛ **پرداخت: بدون بررسی finality صریح در سمت SDK** (سطح commitment تابع Connection است) |

## ۵. Program IDها و PDAهای کلیدی

| PDA | Seed | برنامه | استفاده |
|-----|------|--------|---------|
| `bondingCurvePda(mint)` | `"bonding-curve" + mint` | Pump | state سکه |
| `creatorVaultPda(creator)` | `"creator-vault" + creator` | Pump | کارمزد سازنده (به‌ازای هر creator، **globally**) |
| `feeSharingConfigPda(mint)` | `"sharing-config" + mint` | Pump Fees | پیکربندی توزیع |
| `canonicalPumpPoolPda(mint)` | pool index | Pump AMM | استخر پس از فارغ‌تحصیلی |
| `coinCreatorVaultAuthorityPda` / `coinCreatorVaultAtaPda` | مشتق AMM | Pump AMM | خزانه WSOL |
| `getInvoiceIdPDA(6 پارامتر)` | `"invoice-id" + mint + currency + amount + memo + start + end` | Agent Payments | یکتایی فاکتور (PoC T1 ✓) |
| `mint_authority` | `"mint-authority"` | Pump | authority مینت در create — **PDA نه کلید mint** |
