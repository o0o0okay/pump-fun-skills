// PoC: input parsing edge cases in swap/scripts/lib/{args,jito}.mjs (byte-identical across all 3 skills)
import { parsePositiveInt, parseSlippagePercent, requirePublicKey } from "../swap/scripts/lib/args.mjs";
import { jitoTipInstruction } from "../swap/scripts/lib/jito.mjs";

const PAYER = requirePublicKey("--user", "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM");
const out = [];
const t = (id, desc, fn) => { try { const r = fn(); out.push(`PASS | ${id} | ${desc} | ${r}`); } catch (e) { out.push(`FAIL | ${id} | ${desc} | ${e.message}`); } };
// SystemProgram.transfer data: u32 instruction index (2) + u64 lamports at offset 4
const lamportsOf = (ix) => Number(ix.data.readBigUInt64LE(4));

t("P1", 'parsePositiveInt("1000000.9") silently truncates', () => {
  const v = parsePositiveInt("1000000.9", 0);
  if (v !== 1000000) throw new Error("expected 1000000, got " + v);
  return "got " + v;
});
t("P2", 'parsePositiveInt("1e9") parses as 1, not 1000000000', () => {
  const v = parsePositiveInt("1e9", 0);
  if (v !== 1) throw new Error("expected 1, got " + v);
  return "got " + v;
});
t("P3", 'parseSlippagePercent("50%") accepts as 50', () => {
  const v = parseSlippagePercent("50%", 5);
  if (v !== 50) throw new Error("got " + v);
  return "got " + v;
});
t("P4", "parseSlippagePercent rejects 101 / -1 / abc", () => {
  for (const bad of ["101", "-1", "abc"]) {
    let threw = false;
    try { parseSlippagePercent(bad, 5); } catch { threw = true; }
    if (!threw) throw new Error("accepted " + bad);
  }
  return "all rejected";
});
t("P5", "jitoTipInstruction(0.29 SOL) => 289999999 lamports (float floor, 1 short)", () => {
  const lamports = lamportsOf(jitoTipInstruction(PAYER, 0.29));
  if (lamports !== 289999999) throw new Error("got " + lamports);
  return lamports + " lamports";
});
t("P6", "jitoTipInstruction(10 SOL) accepted — no upper bound in lib", () => {
  const lamports = lamportsOf(jitoTipInstruction(PAYER, 10));
  if (lamports !== 10_000_000_000) throw new Error("got " + lamports);
  return lamports + " lamports accepted";
});
t("P7", "jitoTipInstruction(0) builds 0-lamport transfer", () => {
  const lamports = lamportsOf(jitoTipInstruction(PAYER, 0));
  if (lamports !== 0) throw new Error("got " + lamports);
  return "0 lamports";
});
t("P8", 'parsePositiveInt("9007199254740993") loses precision (2^53+1)', () => {
  const v = parsePositiveInt("9007199254740993", 0);
  if (String(v) === "9007199254740993") throw new Error("no precision loss observed");
  return `input 9007199254740993 -> ${v}`;
});
t("P9", "requirePublicKey rejects invalid key", () => {
  let threw = false;
  try { requirePublicKey("--mint", "not-a-key!!"); } catch { threw = true; }
  if (!threw) throw new Error("accepted invalid key");
  return "rejected";
});
console.log(out.join("\n"));
