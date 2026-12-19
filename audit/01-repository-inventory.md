# فاز ۱ — شناسایی مخزن و فهرست دارایی‌ها (Repository Inventory)

## ۱. شناسه‌های دقیق

| مورد | مقدار |
|------|-------|
| مخزن محلی (origin) | `https://github.com/o0o0okay/pump-fun-skills.git` (fork از `pump-fun/pump-fun-skills`) |
| مخزن بالادستی (upstream) | `https://github.com/pump-fun/pump-fun-skills` |
| کامیت HEAD | `5410f6a7d8ed2b388c74cd8d6dd5b51fd009fc5f` |
| برابری با upstream | `git ls-remote` upstream → همان هش `5410f6a...` ⇒ مخزن محلی **دقیقاً** با `main` بالادستی یکسان است |
| شاخه جاری | `arena/44060689-pump-fun-skills` |
| درخت کاری | در آغاز ممیزی **تمیز** (`git status` بدون تغییر tracked) |
| reflog | `clone: from ...o0o0okay/pump-fun-skills.git` سپس `checkout: moving from main to arena/...` |
| وضعیت بالادستی | **ARCHIVED** در ۲۰۲۶-۱۱-۰۳ (فقط‌خواندنی)، `pushed_at=2026-11-02`، `open_issues=8` |
| تعداد فایل‌های tracked | **۶۱** (`git ls-files \| wc -l`) |

> **نکته درباره fork:** مخزن اصلی درخواستی در prompt یعنی `pump-fun/pump-fun-skills` است؛ checkout فعلی fork آن (`o0o0okay`) است اما چون HEAD با upstream یکسان است، محتوای ممیزی‌شده همان کد رسمی است.

## ۲. ساختار مخزن (کامل — ۶۱ فایل tracked)

```
pump-fun-skills/
├── .github/dependabot.yml          # فقط npm ecosystem برای /coin-fees /create-coin /swap
├── README.md                       # راهنمای نصب مهارت‌ها (npm install)
├── coin-fees/
│   ├── SKILL.md                    # راهنمای ماژول کارمزد + API fun-block
│   ├── package.json / pnpm-lock.yaml / pnpm-workspace.yaml / .gitignore
│   └── scripts/
│       ├── build-collect-fee-tx.mjs       build-distribute-fees-tx.mjs
│       ├── build-sharing-config-tx.mjs    fetch-coin.mjs
│       ├── fetch-fee-info.mjs             fetch-distributable-info.mjs
│       └── lib/{args,coin-api,coin-resolve,compute,constants,env,jito,tx-build}.mjs
├── create-coin/
│   ├── SKILL.md  references/METADATA.md
│   ├── package.json / pnpm-lock.yaml / pnpm-workspace.yaml / .gitignore
│   └── scripts/
│       ├── build-create-coin-tx.mjs   fetch-coin.mjs
│       └── lib/ (مشابک کامل با coin-fees — بایت‌به‌بایت یکسان، md5 یکسان)
├── swap/
│   ├── SKILL.md
│   ├── package.json / pnpm-lock.yaml / pnpm-workspace.yaml / .gitignore
│   └── scripts/
│       ├── build-{buy,sell}-{bonding,amm}-tx.mjs   fetch-coin.mjs   print-balances.mjs
│       └── lib/ (مشابک یکسان)
└── tokenized-agents/
    ├── SKILL.md  SCENARIOS.md  WALLET_INTEGRATION.md
    └── references/{SCENARIOS,WALLET_INTEGRATION}.md   # کپی بایت‌به‌بایت
```

**اجزای بایگانی/منسوخ:** خود مخزن بالادستی archived است. هیچ پوشه `src/` یا برنامه on-chain داخلی در کامیت هدف وجود ندارد.

**پوشه‌های غیرtracked ایجادشده توسط ممیزی (بخشی از workspace، نه مخزن):**
- `.audit-scratch/` — بسته‌های npm استخراج‌شده برای بازبینی SDK و تست‌ها (قابل حذف).
- `coin-fees/node_modules`، `swap/node_modules`، `create-coin/node_modules` — نصب واقعی با `pnpm install --frozen-lockfile` (توسط `.gitignore` هر مهارت نادیده گرفته می‌شوند).

> **نکته شفاف‌سازی (تغییر workspace در طول جلسه):** در آغاز جلسه، snapshot اولیه حاوی فایل‌های غیر tracked قدیمی (از جمله یک نسخه nested از `pumpfun-skill/` و یک پوشه `audit/` خالی/مقدماتی) بود که توسط فرآیند خارجی پاک‌سازی شد؛ هیچ‌کدام بخشی از کامیت `5410f6a` نبودند (`git ls-files` فقط ۶۱ فایل بالا را نشان می‌دهد) و از دامنه یافته‌ها **خارج** شدند. تمام ادعاهای این گزارش به فایل‌های tracked یا بسته‌های npm رسمی منتشرشده تکیه دارند.

## ۳. نقاط ورود (Entry Points)

1. **CLI اسکریپت‌ها** — آرگومان‌های `--mint`, `--user`, `--amount`, `--pool`, `--shareholders`, `--tip-sol`, `--metadata-uri`, `--mint-keypair-out`, `--slippage`, `--mode`, `--creator`, `--buyback-bps`, `--alt-address` + متغیرهای محیطی `SOLANA_RPC_URL` / `NEXT_PUBLIC_SOLANA_RPC_URL` / `PUMP_COINS_V2_BASE` / `NEXT_PUBLIC_SOLANA_ALT_ADDRESS`.
2. **HTTP بالادستی** — `GET https://frontend-api-v3.pump.fun/coins-v2/{mint}` (و override با `PUMP_COINS_V2_BASE`)، `profile-api.pump.fun`، و مسیرهای مستند `POST https://fun-block.pump.fun/agents/{swap,create-coin,collect-fees,sharing-config}` (توسط agent صدا زده می‌شوند، داخل مخزن کد ندارند).
3. **متغیرهای محیطی** — `SOLANA_RPC_URL`، `NEXT_PUBLIC_SOLANA_RPC_URL`، `PUMP_COINS_V2_BASE`، `NEXT_PUBLIC_SOLANA_ALT_ADDRESS`.
4. **پیام‌های `SKILL.md`** — ورودی غیرمستقیم مهم: دستورالعمل‌های prompt برای agentهای AI (مرز اعتماد prompt-injection ذاتی دارد؛ خارج از دامنه کد).

## ۴. SDKها، APIها، برنامه‌های on-chain و وابستگی‌ها

### برنامه‌های on-chain (شناسه‌ها دقیقاً از SKILL/SDK/IDL)

| برنامه | Program ID | منبع تأیید |
|--------|-----------|-----------|
| Pump | `6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P` | SKILL.md هر سه مهارت + IDL داخل `@pump-fun/pump-sdk` |
| Pump AMM | `pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA` | همان |
| Pump Fees | `pfeeUxB6jkeY1Hxd7CsFCAjcbHA9rWtchMGdZ6VojVZ` | coin-fees/SKILL.md + IDL |
| Agent Payments | `AgenTMiC2hvxGebTsgmsD4HHBa8WEcqGFf87iwRRxLo7` (SDK 3.0.3) / `pUmPFn9WvfaN2WTVGnCEtJTd2ATTpvpsKRz6jVzu6u4` (SDK 1.0.7) | کد SDK — **دو program ID متفاوت بین majorهای مختلف** |

### وابستگی‌های npm (به‌تفکیک lockfile — نکته مهم: ناهمگن)

| مهارت | pump-sdk | pump-swap-sdk | agent-payments-sdk | web3.js | spl-token | bn.js |
|-------|---------|---------------|--------------------|---------|-----------|-------|
| `swap` (lock) | 1.33.0 | 1.15.0 | — | 1.98.4 | 0.4.14 | 5.2.3 |
| `coin-fees` (lock) | **1.37.0** | **1.20.0** | 1.0.7 (transitive) | 1.98.4 | 0.4.14 | 5.2.3 |
| `create-coin` (lock) | 1.33.0 | 1.15.0 | **3.0.3** (direct) | 1.98.4 | 0.4.14 | 5.2.3 |

- `package.json` هر سه: `"@pump-fun/pump-sdk": "^1.33.0"` — اما lockfileها نسخه‌های **متفاوتی** resolve کرده‌اند.
- `tokenized-agents/SKILL.md:75` نسخه `@pump-fun/agent-payments-sdk@3.0.2` را pin می‌کند در حالی که `create-coin/package.json` از `^3.0.3` استفاده می‌کند (ناهمگنی نسخه).
- هیچ `package.json` در ریشه مخزن نیست؛ هیچ CI/workflow در `.github` جز `dependabot.yml` نیست.

### سرویس‌های HTTP خارجی (مورد اتکا)

- `https://fun-block.pump.fun/agents/*` — ساخت تراکنش (مسیر پیش‌فرض SKILL).
- `https://frontend-api-v3.pump.fun/coins-v2/{mint}` — وضعیت سکه (CORS؛ «هرگز به `token_program` اعتماد نکنید»).
- `https://profile-api.pump.fun/balance/*` — موجودی.
- `https://blockchain-client.internal.pump.fun` — پایگه devnet برای اعتبارسنجی پرداخت.
- endpointهای Jito block engine (۸ آدرس در `lib/jito.mjs`).
- `https://rpc.solanatracker.io/public` و `https://rpc.ankr.com/solana` — RPC پیشنهادی در مستندات.

## ۵. خلاصه داده‌جریان حساس (Data-flow)

```
ورودی کاربر/agent (mint, amount, pool, shareholders, ...)
  → اعتبارسنجی args (args.mjs — پاره‌ای کامل، پاره‌ای ناقص: fetch-coin)
  → خواندن state از RPC (bonding curve / pool / sharing config / mint owner)
  → خواندن state از HTTP API (coins-v2 — فقط تصمیم‌گیری، token_program نادیده گرفته می‌شود ✓)
  → محاسبه quote در SDK (رندینگ floor به نفع پروتکل)
  → ساخت Instructionها در SDK (accountها/کلیدها از PDA مشتق می‌شوند)
  → buildAndPartialSignTx (ComputeBudget + Jito tip اختیاری + دستورالعمل‌ها)
  → خروجی base64 بدون امضا (یا نیمه‌امضا فقط با mint keypair در create)
  → [خارج از مخزن] امضای کیف پول کاربر → sendRawTransaction یا Jito-only
  → اجرای on-chain با کنترل‌های برنامه (slippage، PDAها، authorityها)
```

مرزهای اعتماد: **RPC** (state/blockhash/ALT)، **HTTP API‌های پمپ** (تصمیم و اعتبارسنجی)، **SDK‌های npm** (ساخت instruction)، **کیف پول** (آخرین کنترل)، **prompt SKILL** (رفتار agent).

---

*فایل‌های بازرسی‌شده: تمام ۶۱ فایل tracked + بسته‌های npm `@pump-fun/pump-sdk@1.33.0/1.37.0`، `@pump-fun/pump-swap-sdk@1.15.0/1.20.0`، `@pump-fun/agent-payments-sdk@1.0.7/3.0.2/3.0.3`.*
