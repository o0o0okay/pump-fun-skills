// PoC: coin-fees/scripts/build-sharing-config-tx.mjs -> parseShareholders() logic (extracted verbatim,
// because the real script cannot even load: module-resolution crash, see PoC-1).
import { createRequire } from "module";
const swapReq = createRequire("/home/user/pump-fun-skills/swap/scripts/build-buy-bonding-tx.mjs");
const { PublicKey } = swapReq("@solana/web3.js");

const A = "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM";
const B = "5Q544fKrFoe6tsEbD7S8EmxGTJYAKtTVhAW5Q4pzeNgM";
const C = "7C4jsPZpht42Tw6MjXWF56Q5RQUocjBBmciEjDa8HRtp";

// ===== copied verbatim from build-sharing-config-tx.mjs lines 73-115 =====
function parseShareholders(raw) {
  let arr;
  try { arr = JSON.parse(raw); } catch { throw new Error("--shareholders must be valid JSON"); }
  if (!Array.isArray(arr) || arr.length === 0) throw new Error("--shareholders must be a non-empty JSON array");
  if (arr.length > 10) throw new Error("Maximum 10 shareholders allowed");
  let totalBps = 0;
  const seen = new Set();
  const shareholders = arr.map((item, i) => {
    if (!item.address) throw new Error(`Shareholder ${i}: missing "address"`);
    const bps = Number(item.bps);
    if (!Number.isFinite(bps) || bps <= 0) throw new Error(`Shareholder ${i}: "bps" must be a positive number`);
    let pubkey;
    try { pubkey = new PublicKey(item.address); } catch { throw new Error(`Shareholder ${i}: invalid public key "${item.address}"`); }
    const key = pubkey.toBase58();
    if (seen.has(key)) throw new Error(`Shareholder ${i}: duplicate address "${key}"`);
    seen.add(key);
    totalBps += bps;
    return { address: pubkey, shareBps: bps };
  });
  if (totalBps !== 10_000) throw new Error(`Shareholder bps must total exactly 10000 (100%), got ${totalBps}`);
  return shareholders;
}
// =======================================================================

const out = [];
const t = (id, desc, fn) => { try { const r = fn(); out.push(`PASS | ${id} | ${desc} | ${r}`); } catch (e) { out.push(`REJ  | ${id} | ${desc} | ${e.message}`); } };

t("S1", "valid 50/50 accepted (baseline)", () => {
  const s = parseShareholders(JSON.stringify([{ address: A, bps: 5000 }, { address: B, bps: 5000 }]));
  return s.map(x => x.shareBps).join("/");
});
t("S2", "FRACTIONAL bps accepted (6000.5 + 3999.5 = 10000)", () => {
  const s = parseShareholders(JSON.stringify([{ address: A, bps: 6000.5 }, { address: B, bps: 3999.5 }]));
  return s.map(x => x.shareBps).join("/") + " -> passed downstream as non-integers";
});
t("S3", "BOOLEAN bps accepted: Number(true)=1 (9999 + true = 10000)", () => {
  const s = parseShareholders(JSON.stringify([{ address: A, bps: 9999 }, { address: B, bps: true }]));
  return s.map(x => `${x.address.toBase58().slice(0,4)}:${x.shareBps}(${typeof x.shareBps})`).join(" ");
});
t("S4", "STRING bps accepted via Number(): \"5000\"", () => {
  const s = parseShareholders(JSON.stringify([{ address: A, bps: "5000" }, { address: B, bps: "5000" }]));
  return s.map(x => x.shareBps).join("/");
});
t("S5", "hex-string bps accepted: Number(\"0x1388\")=5000", () => {
  const s = parseShareholders(JSON.stringify([{ address: A, bps: "0x1388" }, { address: B, bps: 5000 }]));
  return s.map(x => x.shareBps).join("/");
});
t("S6", "total 9999 rejected", () => {
  parseShareholders(JSON.stringify([{ address: A, bps: 5000 }, { address: B, bps: 4999 }]));
  return "accepted (unexpected)";
});
t("S7", "duplicate address rejected", () => {
  parseShareholders(JSON.stringify([{ address: A, bps: 5000 }, { address: A, bps: 5000 }]));
  return "accepted (unexpected)";
});
t("S8", "11 shareholders rejected", () => {
  const arr = Array.from({ length: 11 }, (_, i) => ({ address: A, bps: 10000 / 11 }));
  parseShareholders(JSON.stringify(arr));
  return "accepted (unexpected)";
});
t("S9", "negative bps rejected", () => {
  parseShareholders(JSON.stringify([{ address: A, bps: 15000 }, { address: B, bps: -5000 }]));
  return "accepted (unexpected)";
});
console.log(out.join("\n"));

// ===== downstream: how does @pump-fun/pump-sdk 1.33.0 + Anchor encode non-integer shareBps? =====
console.log("\n--- downstream encoding (pump-sdk 1.33.0, same as swap lock) ---");
const { PUMP_SDK } = await import("../swap/node_modules/@pump-fun/pump-sdk/dist/esm/index.js").catch(e => ({ PUMP_SDK: null }));
if (!PUMP_SDK) { console.log("pump-sdk load failed"); process.exit(0); }
const mk = (shareholders) => PUMP_SDK.updateFeeShares({
  authority: new PublicKey(A),
  mint: new PublicKey(C),
  currentShareholders: [new PublicKey(A)],
  newShareholders: shareholders,
});
for (const [label, sh] of [
  ["fractional 6000.5/3999.5", [{ address: new PublicKey(A), shareBps: 6000.5 }, { address: new PublicKey(B), shareBps: 3999.5 }]],
  ["boolean 9999/true", [{ address: new PublicKey(A), shareBps: 9999 }, { address: new PublicKey(B), shareBps: true }]],
  ["string \"5000\"/\"5000\"", [{ address: new PublicKey(A), shareBps: "5000" }, { address: new PublicKey(B), shareBps: "5000" }]],
]) {
  try {
    const ix = await mk(sh);
    // try to actually serialize instruction data (borsh encode happens at build)
    const data = ix.data;
    console.log(`BUILD-OK | ${label} | ix.data bytes=${data.length} hex=${data.toString("hex")}`);
  } catch (e) {
    console.log(`BUILD-FAIL | ${label} | ${e.constructor.name}: ${e.message.split("\n")[0]}`);
  }
}
