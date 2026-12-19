import { createRequire } from "module";
const swapReq = createRequire("/home/user/pump-fun-skills/swap/scripts/build-buy-bonding-tx.mjs");
const { PublicKey } = swapReq("@solana/web3.js");
const A = new PublicKey("9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM");
const B = new PublicKey("5Q544fKrFoe6tsEbD7S8EmxGTJYAKtTVhAW5Q4pzeNgM");
const { PUMP_SDK } = await import("../swap/node_modules/@pump-fun/pump-sdk/dist/esm/index.js");

async function build(sh) {
  const ix = await PUMP_SDK.updateFeeShares({
    authority: A, mint: new PublicKey("7C4jsPZpht42Tw6MjXWF56Q5RQUocjBBmciEjDa8HRtp"),
    currentShareholders: [A], newShareholders: sh,
  });
  const d = ix.data;
  // layout: 8 disc | u32 vec len | {32 addr | u16 bps}*
  const n = d.readUInt32LE(8);
  const out = [];
  for (let i = 0; i < n; i++) {
    const off = 12 + i * 34;
    const addr = new PublicKey(d.subarray(off, off + 32));
    out.push(`${addr.toBase58().slice(0,6)}:${d.readUInt16LE(off + 32)}`);
  }
  return `n=${n} stored=[${out.join(", ")}]`;
}
console.log("fractional 6000.5/3999.5 ->", await build([
  { address: A, shareBps: 6000.5 }, { address: B, shareBps: 3999.5 }]));
console.log("boolean 9999/true        ->", await build([
  { address: A, shareBps: 9999 }, { address: B, shareBps: true }]));
console.log("fractional 5000.9/4999.9 ->", await build([
  { address: A, shareBps: 5000.9 }, { address: B, shareBps: 4999.9 }]));
// raw Node behavior
try { const b = Buffer.alloc(2); b.writeUInt16LE(6000.5, 0); console.log("Buffer.writeUInt16LE(6000.5) ->", b.readUInt16LE(0)); }
catch (e) { console.log("Buffer.writeUInt16LE(6000.5) THROWS:", e.message); }
try { const b = Buffer.alloc(2); b.writeUInt16LE(true, 0); console.log("Buffer.writeUInt16LE(true) ->", b.readUInt16LE(0)); }
catch (e) { console.log("Buffer.writeUInt16LE(true) THROWS:", e.message); }
