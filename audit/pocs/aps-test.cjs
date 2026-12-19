/**
 * PoC harness for @pump-fun/agent-payments-sdk@3.0.3 (create-coin/node_modules)
 * Loaded via CJS because the package's ESM build cannot be imported under Node ESM
 * in this environment (Named export 'BN' not found from @coral-xyz/anchor).
 *
 * Tests (all offline; global.fetch and Connection are mocked):
 *  T1 getInvoiceIdPDA determinism + documented seed layout
 *  T2 HTTP 200 + all fields match        -> true
 *  T3 HTTP 200 + each single field differs-> false (7 field checks)
 *  T4 HTTP 404 (missing invoice) + NO connection -> THROWS (doc says returns false)
 *  T5 HTTP 404 + connection: failed tx (meta.err) with matching event log -> false
 *  T6 HTTP 404 + connection: successful tx with matching event log        -> true
 *  T7 HTTP 404 + connection: successful tx, event field mismatch          -> false
 *  T8 HTTP 200 + field mismatch -> false WITHOUT consulting connection (no RPC fallback)
 *  T9 HTTP 200 + match -> true WITHOUT any on-chain check (pure API trust)
 * T10 environment selects API base (mainnet=fun-block, devnet=blockchain-client.internal)
 * T11 RPC fallback does not check cluster: environment=mainnet but connection
 *     returns a "payment" (simulating another cluster / devnet) -> true  (D7 mechanism)
 */
const path = require("path");
const assert = require("assert");

const SDK_PATH = path.resolve(__dirname, "../create-coin/node_modules/@pump-fun/agent-payments-sdk");
const sdk = require(SDK_PATH);
const { PumpAgent, getInvoiceIdPDA, PROGRAM_ID } = sdk;
const { PublicKey } = require(path.resolve(__dirname, "../create-coin/node_modules/@solana/web3.js"));

// ---------- fixed invoice parameters ----------
const agentMint = new PublicKey("11111111111111111111111111111112"); // placeholder distinct key
const usdcMint = new PublicKey("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v");
const payer = new PublicKey("9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM");
const amount = 1000000;
const memo = 424242;
const startTime = 1700000000;
const endTime = 1700008640;

const baseParams = { user: payer, currencyMint: usdcMint, amount, memo, startTime, endTime };

const results = [];
function record(id, desc, pass, detail) {
  results.push({ id, desc, pass, detail });
  console.log(`${pass ? "PASS" : "FAIL"} | ${id} | ${desc}${detail ? " | " + detail : ""}`);
}

// ---------- fetch mock ----------
let fetchImpl = null;
let fetchCalls = [];
global.fetch = async (url, opts) => {
  fetchCalls.push(String(url));
  return fetchImpl(url, opts);
};
function resetFetch() { fetchCalls = []; fetchImpl = async () => ({ ok: false, status: 500, json: async () => ({}) }); }

// ---------- fake connection (RPC mock) ----------
function makeFakeConnection({ signatures = [], txs = {} } = {}) {
  return {
    getSignaturesForAddress: async (addr) => { makeFakeConnection.lastAddr = addr.toBase58(); return signatures; },
    getTransaction: async (sig, opts) => { makeFakeConnection.lastTxOpts = opts; return txs[sig] ?? null; },
    getTokenAccountBalance: async () => ({ value: { amount: "0" } }),
  };
}

// Build a fake successful/failed transaction whose logs contain agentAcceptPaymentEvent
// Event: AgentAcceptPaymentEvent discriminator [114,190,188,192,105,79,41,147]
// fields: user(32) tokenized_agent_mint(32) token_agent_payments(32) currency_mint(32)
//         amount(u64) memo(u64) start(i64) end(i64) invoice_id(32) agent_post_balance(u64) timestamp(i64)
function b58(s) { return new PublicKey(s); }
function u64(n) { const b = Buffer.alloc(8); b.writeBigUInt64LE(BigInt(n)); return b; }
function i64(n) { const b = Buffer.alloc(8); b.writeBigInt64LE(BigInt(n)); return b; }
function buildEventLog({ user, agentMintP, currencyMint, amt, memoV, startV, endV }) {
  const disc = Buffer.from([114, 190, 188, 192, 105, 79, 41, 147]);
  const body = Buffer.concat([
    user.toBuffer(),
    agentMintP.toBuffer(),
    Buffer.alloc(32), // token_agent_payments (unchecked by validator)
    currencyMint.toBuffer(),
    u64(amt), u64(memoV), i64(startV), i64(endV),
    Buffer.alloc(32), // invoice_id (unchecked by validator)
    u64(0),           // agent_post_balance
    i64(1700000001),  // timestamp
  ]);
  const data = Buffer.concat([disc, body]).toString("base64");
  const programId = PROGRAM_ID.toBase58();
  return [
    `Program ${programId} invoke [1]`,
    `Program data: ${data}`,
    `Program ${programId} success`,
  ];
}
function makeTx({ err = null, logs }) {
  return { meta: { err, logMessages: logs }, transaction: { message: {} } };
}

const validLogs = buildEventLog({
  user: payer, agentMintP: agentMint, currencyMint: usdcMint,
  amt: amount, memoV: memo, startV: startTime, endV: endTime,
});

async function main() {
  // ===== T1: PDA determinism + documented seeds =====
  try {
    const [a1, bump1] = getInvoiceIdPDA(agentMint, usdcMint, amount, memo, startTime, endTime);
    const [a2] = getInvoiceIdPDA(agentMint, usdcMint, amount, memo, startTime, endTime);
    // independent re-derivation per SKILL.md seed table
    const BN = require(path.resolve(__dirname, "../create-coin/node_modules/bn.js"));
    const le8 = (n) => new BN(n).toArrayLike(Buffer, "le", 8);
    const [a3] = PublicKey.findProgramAddressSync(
      [
        Buffer.from("invoice-id"),
        agentMint.toBuffer(),
        usdcMint.toBuffer(),
        le8(amount), le8(memo), le8(startTime), le8(endTime),
      ],
      PROGRAM_ID,
    );
    assert(a1.equals(a2), "not deterministic");
    assert(a1.equals(a3), "seed layout mismatch vs SKILL.md");
    assert.strictEqual(PROGRAM_ID.toBase58(), "AgenTMiC2hvxGebTsgmsD4HHBa8WEcqGFf87iwRRxLo7");
    record("T1", "getInvoiceIdPDA deterministic and matches documented seed layout/program", true, `pda=${a1.toBase58()} bump=${bump1}`);
  } catch (e) { record("T1", "getInvoiceIdPDA deterministic and matches documented seed layout", false, e.message); }

  const agent = new PumpAgent(agentMint, "mainnet"); // NO connection (as in SKILL "Simple Backend Verification")

  // ===== T2: HTTP 200 all match -> true =====
  resetFetch();
  fetchImpl = async () => ({
    ok: true, status: 200,
    json: async () => ({
      user: payer.toBase58(), tokenized_agent_mint: agentMint.toBase58(),
      currency_mint: usdcMint.toBase58(), amount: String(amount), memo: String(memo),
      start_time: String(startTime), end_time: String(endTime),
    }),
  });
  try {
    const r = await agent.validateInvoicePayment(baseParams);
    record("T2", "HTTP 200 + all 7 fields match -> true", r === true);
  } catch (e) { record("T2", "HTTP 200 + all fields match -> true", false, e.message); }

  // ===== T3: each field mutated -> false =====
  const mutations = [
    ["user", { user: new PublicKey("11111111111111111111111111111113") }],
    ["tokenized_agent_mint", { tokenized_agent_mint: new PublicKey("11111111111111111111111111111114").toBase58() }],
    ["currency_mint", { currency_mint: new PublicKey("So11111111111111111111111111111111111111112").toBase58() }],
    ["amount", { amount: String(amount + 1) }],
    ["memo", { memo: String(memo + 1) }],
    ["start_time", { start_time: String(startTime + 1) }],
    ["end_time", { end_time: String(endTime + 1) }],
  ];
  let allFalse = true; const details = [];
  for (const [field, patch] of mutations) {
    resetFetch();
    fetchImpl = async () => ({
      ok: true, status: 200,
      json: async () => Object.assign({
        user: payer.toBase58(), tokenized_agent_mint: agentMint.toBase58(),
        currency_mint: usdcMint.toBase58(), amount: String(amount), memo: String(memo),
        start_time: String(startTime), end_time: String(endTime),
      }, patch),
    });
    try {
      const r = await agent.validateInvoicePayment(baseParams);
      if (r !== false) { allFalse = false; details.push(`${field}->${r}`); }
    } catch (e) { allFalse = false; details.push(`${field} threw ${e.message}`); }
  }
  record("T3", "HTTP 200 + single mismatching field -> false for all 7 fields", allFalse, details.join("; "));

  // ===== T4: HTTP 404 + NO connection -> throws (doc claims false) =====
  resetFetch();
  fetchImpl = async () => ({ ok: false, status: 404, json: async () => ({}) });
  try {
    const r = await agent.validateInvoicePayment(baseParams);
    record("T4", "HTTP non-200 + no Connection -> returns false (per SKILL.md)", r === false, `returned ${r}`);
  } catch (e) {
    record("T4", "HTTP non-200 + no Connection -> returns false (per SKILL.md)", false,
      `THREW: ${e.message} (actual SDK behavior differs from SKILL.md documentation)`);
  }

  // ===== T5: failed tx with matching event -> false (meta.err filtered) =====
  resetFetch();
  fetchImpl = async () => ({ ok: false, status: 404, json: async () => ({}) });
  const sigFail = "5".repeat(64), sigOk = "3".repeat(64);
  const connFail = makeFakeConnection({
    signatures: [{ signature: sigFail }],
    txs: { [sigFail]: makeTx({ err: { InstructionError: [0, "Custom"] }, logs: validLogs }) },
  });
  const agentFail = new PumpAgent(agentMint, "mainnet", connFail);
  try {
    const r = await agentFail.validateInvoicePayment(baseParams);
    record("T5", "RPC fallback ignores FAILED tx (meta.err) even with matching event log", r === false, `returned ${r}`);
  } catch (e) { record("T5", "RPC fallback ignores FAILED tx", false, e.message); }

  // ===== T6: successful tx with matching event -> true =====
  const connOk = makeFakeConnection({
    signatures: [{ signature: sigOk }],
    txs: { [sigOk]: makeTx({ err: null, logs: validLogs }) },
  });
  const agentOk = new PumpAgent(agentMint, "mainnet", connOk);
  try {
    const r = await agentOk.validateInvoicePayment(baseParams);
    record("T6", "RPC fallback validates successful tx with matching event -> true", r === true, `returned ${r}`);
  } catch (e) { record("T6", "RPC fallback validates successful tx", false, e.message); }

  // ===== T7: successful tx, event field mismatch -> false =====
  const badLogs = buildEventLog({
    user: payer, agentMintP: agentMint, currencyMint: usdcMint,
    amt: amount + 5, memoV: memo, startV: startTime, endV: endTime, // wrong amount
  });
  const connBad = makeFakeConnection({
    signatures: [{ signature: sigOk }],
    txs: { [sigOk]: makeTx({ err: null, logs: badLogs }) },
  });
  const agentBad = new PumpAgent(agentMint, "mainnet", connBad);
  try {
    const r = await agentBad.validateInvoicePayment(baseParams);
    record("T7", "RPC fallback rejects event with mismatched amount -> false", r === false, `returned ${r}`);
  } catch (e) { record("T7", "RPC fallback rejects mismatched event", false, e.message); }

  // ===== T8: HTTP 200 mismatch -> false WITHOUT RPC fallback (connection never called) =====
  resetFetch();
  fetchImpl = async () => ({
    ok: true, status: 200,
    json: async () => ({
      user: payer.toBase58(), tokenized_agent_mint: agentMint.toBase58(),
      currency_mint: usdcMint.toBase58(), amount: String(amount + 99), memo: String(memo),
      start_time: String(startTime), end_time: String(endTime),
    }),
  });
  let rpcTouched = false;
  const spyConn = makeFakeConnection({ signatures: [], txs: {} });
  const origSigs = spyConn.getSignaturesForAddress;
  spyConn.getSignaturesForAddress = async (...a) => { rpcTouched = true; return origSigs(...a); };
  const agentSpy = new PumpAgent(agentMint, "mainnet", spyConn);
  try {
    const r = await agentSpy.validateInvoicePayment(baseParams);
    record("T8", "HTTP 200 + mismatch -> false, RPC fallback NOT consulted", r === false && !rpcTouched, `returned ${r}, rpcTouched=${rpcTouched}`);
  } catch (e) { record("T8", "HTTP 200 + mismatch -> false without RPC", false, e.message); }

  // ===== T9: HTTP 200 match -> true with NO connection at all (pure API trust) =====
  resetFetch();
  fetchImpl = async () => ({
    ok: true, status: 200,
    json: async () => ({
      user: payer.toBase58(), tokenized_agent_mint: agentMint.toBase58(),
      currency_mint: usdcMint.toBase58(), amount: String(amount), memo: String(memo),
      start_time: String(startTime), end_time: String(endTime),
    }),
  });
  try {
    const r = await agent.validateInvoicePayment(baseParams); // agent has no connection
    record("T9", "HTTP 200 match -> true with NO connection and NO on-chain check (API oracle trusted)", r === true, `returned ${r}`);
  } catch (e) { record("T9", "API-only validation", false, e.message); }

  // ===== T10: environment selects API base =====
  resetFetch();
  fetchImpl = async () => ({ ok: false, status: 404, json: async () => ({}) });
  const agentDev = new PumpAgent(agentMint, "devnet");
  try { await agentDev.validateInvoicePayment(baseParams); } catch {}
  const devUrl = fetchCalls[0] || "";
  resetFetch();
  fetchImpl = async () => ({ ok: false, status: 404, json: async () => ({}) });
  try { await agent.validateInvoicePayment(baseParams); } catch {}
  const mainUrl = fetchCalls[0] || "";
  record("T10", "environment selects verification API base",
    mainUrl.includes("fun-block.pump.fun") && devUrl.includes("blockchain-client.internal.pump.fun"),
    `mainnet=${mainUrl.split("?")[0]} devnet=${devUrl.split("?")[0]}`);

  // ===== T11: D7 mechanism — environment=mainnet, but RPC fallback returns a
  // "payment" regardless of which cluster/connection the integrator supplied =====
  resetFetch();
  fetchImpl = async () => ({ ok: false, status: 404, json: async () => ({}) });
  const connAny = makeFakeConnection({
    signatures: [{ signature: sigOk }],
    txs: { [sigOk]: makeTx({ err: null, logs: validLogs }) },
  });
  const agentMis = new PumpAgent(agentMint, "mainnet", connAny); // connection cluster is never validated
  try {
    const r = await agentMis.validateInvoicePayment(baseParams);
    record("T11", "RPC fallback validates without any cluster/genesis check (D7 mechanism: a payment visible on the supplied connection (e.g. devnet) is credited while environment=mainnet)", r === true, `returned ${r}`);
  } catch (e) { record("T11", "cluster confusion mechanism", false, e.message); }

  // summary
  const failed = results.filter(r => !r.pass);
  console.log("\n=== SUMMARY ===");
  console.log(`total=${results.length} pass=${results.length - failed.length} fail=${failed.length}`);
  // T4 is EXPECTED to fail the documented behavior (it is the finding)
  process.exit(0);
}

main().catch((e) => { console.error("HARNESS ERROR:", e); process.exit(1); });
