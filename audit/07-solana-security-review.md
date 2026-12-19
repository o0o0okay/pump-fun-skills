# بازبینی امنیتی اختصاصی Solana

## ۱. اعتبارسنجی PublicKey / PDA / ATA

| مورد | وضعیت | شواهد |
|------|-------|-------|
| `requirePublicKey` در tx-builders | ✓ | `args.mjs:17-27` — base58 با `new PublicKey` و پیام خطای شفاف (PoC P9) |
| `--mint` در `fetch-coin.mjs` | ✗ **F-03** | فقط `requireString` (خط39 هر سه نسخه) → PoC: `GET /admin/config?leak=1` |
| PDAها | ✓ | همه از SDK؛ PoC T1 صحت `getInvoiceIdPDA` (seeds + program) را با بازتولید مستند تأیید کرد |
| ATA | ✓ | `getAssociatedTokenAddressSync(mint, owner, allowOwnerOffCurve, tokenProgram)` با `tokenProgram` از state on-chain (`coin-resolve.mjs`) |
| صاحب مینت = Token/Token-2022 | ✓ | `tokenProgramIdFromMint` فقط دو program مجاز را می‌پذیرد وگرنه throw |

## ۲. احراز هویت امضا (Signer Requirements)

- **اسکریپت‌ها هرگز امضا نمی‌کنند** (قانون «NEVER sign transactions on behalf of a user» در هر ۴ SKILL) — تنها استثناء: `extraSigners: [mintKeypair]` در `build-create-coin-tx.mjs:196` که برای امضای `mint` در `create_v2` لازم است.
- `buildAndPartialSignTx` (`tx-build.mjs:47-66`): فقط `extraSigners` را sign می‌کند؛ `payerKey` امضا نمی‌شود → خروجی نیمه‌امضا/بدون امضا.
- در share-config CREATE: `authority`/`payer` = `effectiveCreator` → نیازمند امضای creator (fail-closed اگر `user ≠ creator`).
- در UPDATE: `authority: user` → کاربر باید authority باشد؛ در غیر این صورت on-chain رد می‌کند.
- IDL `create_v2`: `mint` (signer) + `user` (signer) — هر دو در تراکنش هستند.

## ۳. مالکیت حساب و اعتبارسنجی data

- `decodeBondingCurve(accountInfo)` از حساب خوانده‌شده با program درست؛ `complete`، `creator`، `isMayhemMode`، `isCashbackCoin` همگی از chain نه از API (API فقط برای `fetch-coin` تصمیم‌گیری است).
- استثنای شناخته‌شده: SKILL بارها تأکید می‌کند `token_program` از `coins-v2` **نباید** استفاده شود و اسکریپت‌ها `tokenProgramIdFromMint` را پیاده کرده‌اند — کنترل درستی است.
- `fetch-fee-info.mjs`: `AccountLayout.decode` روی داده حساب ATA (خواندنی، `try/catch`).

## ۴. Token Program در برابر Token-2022

- مسیر swap: owner مینت از chain → همان به SDK (درست).
- مسیر create: SDK `createV2AndBuyInstructions` سخت‌کد `TOKEN_2022_PROGRAM_ID` می‌کند (ایجاد مینت Token-2022 طراحی V2 پمپ است).
- WSOL و سهام‌داران: `TOKEN_PROGRAM_ID` سخت‌کد در ATA خزانه WSOL — درست چون WSOL روی Token-Classic است.
- خطر بالقوه فقط اگر quote-mint غیر SOL/USDC Token-2022 باشد — مسیر V2 (`collectCoinCreatorFeeV2Instructions`/`distributeCreatorFeesV2`) در SDK وجود دارد اما **اسکریپت‌های مخزن فقط مسیر SOL را می‌سازند** (pump.fun فقط SOL-quote است → مناسب).

## ۵. دستورالعمل‌ها، ترتیب، Account Metas

- ترتیب: `SetComputeUnitLimit` → `SetComputeUnitPrice` → (Jito tip) → instructionهای اصلی — ترتیب محاسباتی/پرداختی منطقی.
- writable/signer flags: از Anchor IDL استخراج می‌شوند (`accountsPartial`/`remainingAccounts`)؛ `remainingAccounts` سهام‌داران `isWritable:true, isSigner:false` — الگوی درست توزیع.
- `createAssociatedTokenAccountIdempotentInstruction` در distribute (پرداخت rent توسط `user`) — idempotent → اجرای تکراری خطر ایجاد دوباره ندارد.

## ۶. نسخه تراکنش و ALT

- خروجی: `VersionedTransaction` (v0) با `compileToV0Message(addressLookupTableAccounts)` — فقط create-coin ALT می‌دهد.
- ALT پیش‌فرض mainnet: `7mFD2mUtRS65XstiSAvCJuYmdesZoQwCwRJhq1p3eRMe`، devnet: `7y3623xaVQzsLxHRyp1wQD4Pmer5JjgbaagGFAEqCjua` (`constants.mjs`)؛ تشخیص شبکه با `rpcUrl.includes("devnet")` — heuristic (اطلاعاتی).
- محتوای ALT از RPC خوانده می‌شود → اعتماد به RPC (P-05). اگر ALT پیدا نشود → لیست خالی → رفتار بدون ALT (fail-safe).
- هیچ durable nonce پشتیبانی نمی‌شود (blockhash همیشه `getLatestBlockhash("confirmed")`) — مطابق scope.

## ۷. Compute budget و priority fee

- پیش‌فرض‌ها با ثابت‌های frontend تطبیق داده شده (`constants.mjs`: create 270k، buy/sell 120k، AMM 200k، collect/distribute 200k).
- `getPriorityFeeEstimate` با کف `100_000` و سقف `5_000_000` microlamports (`compute.mjs:4-5`)؛ در صورت خطا → کف (fail-safe).
- draft تخمین با blockhash ساختگی `1111...` و CU=1.4M — الگوی استاندارد.

## ۸. Jito / front-runner protection

- ۸ tip account رسمی (`jito.mjs:7-16`) با انتخاب تصادفی؛ `SystemProgram.transfer` از `payer`.
- `tipSol`: فقط ≥0 چک می‌شود؛ **بدون سقف** (`--tip-sol 1e9` →1e9 SOL tip پذیرفته می‌شود — P-04، self-harm)؛ `Math.floor(tipSol * 1e9)` — PoC P5/P6/P7.
- SKILLها صراحتاً می‌گویند با `frontRunnerProtection` فقط به Jito بفرستید و `sendTransactionToJito` هم همین را تحمیل می‌کند (اما اسکریپت‌ها send نمی‌کنند — اجرا بر عهده agent است؛ نقض این قانون توسط agent خارج از کد است).
- `sendTransactionToJito` → `Promise.allSettled` روی ۸ endpoint، اولین موفق. هیچ `min_tip` سمت client اعمال نمی‌شود (زیر حداقل Jito → رد شدن bundle — self-harm).

## ۹. اعتماد به RPC (مرز اعتماد)

- کل state، blockhash، ALT، priority fee از `SOLANA_RPC_URL` می‌آید — **هیچ تأیید چند-منبعی وجود ندارد** (نرمال برای این کلاس اپ، اما ثبت می‌شود).
- تحلیل B8: دروغ RPC → شکست/اجرای درون-محدوده slippage؛ مسیر سرقت اثبات نشد.
- شبکه‌های پیشنهادی در مستندات: `rpc.solanatracker.io`، `ankr`، `api.mainnet-beta.solana.com` (read-only).

## ۱۰. شبکه/cluster

- تشخیص devnet: substring در URL (create-coin) یا `environment` (SDK پرداخت). **هیچ genesis-hash check وجود ندارد** → P-01 (پرداخت) و اطلاعاتی (ALT).
- `fetch-distributable-info.mjs` از `SIMULATION_SIGNER = Gygj9QQby4j2jryqyqBHvLP7ctv2SaANgh4sCb69BUpA` hardcoded به‌عنوان fee-payer شبیه‌سازی استفاده می‌کند (بدون امضا، `sigVerify` پیش‌فرض false) — اگر حساب در clusterی نباشد simulation شکست می‌خورد → فقط دیده‌بانی (اطلاعاتی).

## ۱۱. برنامه‌های on-chain و رفرنس‌ها

| برنامه | ID | بررسی‌شده |
|--------|----|----------|
| Pump | `6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P` | فقط IDL (داخل pump-sdk/src/idl/pump.json) — کد بسته |
| Pump AMM | `pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA` | فقط IDL (pump_amm.json) |
| Pump Fees | `pfeeUxB6jkeY1Hxd7CsFCAjcbHA9rWtchMGdZ6VojVZ` | فقط IDL (pump_fees.json) |
| Agent Payments | `AgenTMiC2hvxGebTsgmsD4HHBa8WEcqGFf87iwRRxLo7` (v3) / `pUmPFn9WvfaN2WTVGnCEtJTd2ATTpvpsKRz6jVzu6u4` (v1.0.7) | IDL داخل agent-payments-sdk — دو program ID متفاوت بین نسخه‌ها (نکته: برنامه قدیمی‌تر upgrade/جایگزین شده) |

- خطاها/کنترل‌های مشاهده‌شده در IDL agent-payments: `UnauthorizedSigner`، `InvalidBuybackBps (>10000)`، `InvalidInvoiceAccount` (تطابق seeds)، `InvalidSharingConfig`، `MathOverflow` — نشان‌دهنده کنترل‌های on-chain که فرض‌های C9/D2 را پشتیبانی می‌کنند.
- **محدودیت:** منطق واقعی implementation (constraints جزئی) قابل بازبینی نبود — موارد وابسته به برنامه، UNVERIFIED ثبت شده‌اند.

## ۱۲. جمع‌بندی کلاس‌ها

1. **باگ داخل این مخزن:** F-01..F-06.
2. **باگ SDK بالادستی:** ناسازگاری ESM (`agent-payments-sdk`×`anchor` — اگرچه مصرف‌کننده این مخزن است و lockfile آن این نسخه‌ها را انتخاب کرده)، truncation کسری در `updateFeeShares` (sdk بالادستی)، پرتاب استثنا در `validateInvoicePayment` (sdk بالادستی).
3. **برنامه on-chain بالادستی:** کنترل‌های احراز هویت/جمع bps/جلوگیری از پرداخت تکراری — UNVERIFIED (بسته) اما با IDL سازگار.
4. **ن ایمنی یکپارچه‌سازی:** P-01 (cluster)، P-02 (API oracle)، P-06 (pool بدون binding).
5. **ریسک پیکربندی/استقرار:** آرشیو شدن مخزن، ناهمگنی lockfileها، مسیر npm install شکست‌خورده، `.gitignore` ناقص mint.
