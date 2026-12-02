// Wallet X-ray (Solana). Free public RPC reads what the wallet holds and has done; Telegraph miners are PAID for prices
// (CRYPTO_PRICE_USD), a SOL balance cross-check (WALLET_BALANCE_CHECK_GENERAL) and a sanctions screen of any address
// that drained the wallet (SANCTIONS_SCREENING_MATCH_GENERAL). Every purchase keeps its receipt.
// Findings are deterministic rules (solana/findings.ts): no LLM.
import { randomUUID } from 'node:crypto';
import type { CheckResult, WalletXray } from '../../../../shared/types.js';
import { buy, SpendTracker, type Purchase } from '../planner.js';
import { pickMiners } from '../../telegraph/discovery.js';
import { readPriceUsd } from '../payments.js';
import { getSol, getTokenAccounts, getTokenMeta, recentMoves } from '../../solana/read.js';
import { knownByMint, SOL_MINT } from '../../solana/known.js';
import {
  approvalsFinding, concentrationFinding, detectSweeps, sweepsFinding, tokensFinding, topFindings, worstLevel, type Holding,
} from '../../solana/findings.js';

type Ctx = { id: string; tracker: SpendTracker; bought: Purchase[] };
type Telegraph = WalletXray['telegraph'];

async function purchase(ctx: Ctx, ...args: Parameters<typeof buy> extends [string, ...infer R] ? R : never): Promise<Purchase | null> {
  const p = await buy(ctx.id, ...args).catch(() => null);
  if (p?.ok) ctx.bought.push(p); // a failed ask is not charged and has no receipt
  return p;
}

/** USD price of a symbol from the best-ranked price miners (tries the top two). */
async function priceOf(ctx: Ctx, symbol: string): Promise<number | null> {
  for (const m of await pickMiners('CRYPTO_PRICE_USD', 2, []).catch(() => [])) {
    const p = await purchase(ctx, { intent: 'CRYPTO_PRICE_USD', params: { symbol } }, 1, ctx.tracker, m.id);
    const price = p?.ok ? readPriceUsd(p.data) : null;
    if (price) return price;
  }
  return null;
}

/** Second opinion on the SOL balance. Several miners answer with empty fields, so try up to 2 and keep the first real one. */
async function balanceOpinion(ctx: Ctx, address: string): Promise<number | null> {
  for (const m of await pickMiners('WALLET_BALANCE_CHECK_GENERAL', 2, []).catch(() => [])) {
    const p = await purchase(ctx, { intent: 'WALLET_BALANCE_CHECK_GENERAL', params: { address, chain: 'solana' } }, 2, ctx.tracker, m.id);
    const b = Number(p?.data?.result?.balance);
    if (p?.ok && p.data?.result?.balance !== null && Number.isFinite(b)) return b;
  }
  return null;
}

/** Is this address on a sanctions list? Only miners that return the list names count as a real answer. */
async function sanctioned(ctx: Ctx, address: string): Promise<boolean | null> {
  for (const m of await pickMiners('SANCTIONS_SCREENING_MATCH_GENERAL', 3, []).catch(() => [])) {
    const p = await purchase(ctx, { intent: 'SANCTIONS_SCREENING_MATCH_GENERAL', params: { name: address } }, 2, ctx.tracker, m.id);
    const r = p?.data?.result;
    if (p?.ok && Array.isArray(r?.lists)) return r.matched === true;
  }
  return null;
}

const fmt = (n: number, d = 2) => n.toLocaleString('en-US', { maximumFractionDigits: d });

export async function checkWallet(address: string): Promise<CheckResult> {
  const ctx: Ctx = { id: randomUUID().slice(0, 8), tracker: await SpendTracker.create(), bought: [] };
  const telegraph: Telegraph = [];

  // 1. Free reads (public Solana RPC).
  const [sol, accounts, moves] = await Promise.all([getSol(address), getTokenAccounts(address), recentMoves(address, 20).catch(() => ({ facts: [], sampled: 0 }))]);
  // Names for tokens we do not know. Accounts with an approval come first so they are never cut off.
  const unknownMints = [...new Map(accounts.filter((a) => !knownByMint(a.mint)).sort((a, b) => Number(!!b.delegate) - Number(!!a.delegate)).map((a) => [a.mint, a])).values()];
  const metas = await getTokenMeta(unknownMints.map((a) => ({ mint: a.mint, program22: a.program22 })));

  // Merge token accounts of the same mint.
  const byMint = new Map<string, Holding>();
  for (const a of accounts) {
    const k = knownByMint(a.mint); const m = metas.get(a.mint);
    const h = byMint.get(a.mint) ?? { mint: a.mint, symbol: k?.symbol ?? m?.symbol ?? '', name: k?.name ?? m?.name ?? '', amount: 0, usd: null, known: !!k };
    h.amount += a.amount;
    if (a.delegate && (a.delegatedAmount ?? 0) > 0) { h.delegate = a.delegate; h.delegatedAmount = (h.delegatedAmount ?? 0) + (a.delegatedAmount ?? 0); }
    byMint.set(a.mint, h);
  }
  // Wrapped SOL is just SOL in a token account: fold it into the SOL line.
  const wsol = byMint.get(SOL_MINT)?.amount ?? 0;
  byMint.delete(SOL_MINT);
  const holdings = [...byMint.values()];
  const solTotal = sol + wsol;

  // 2. Paid: SOL price (Telegraph), then each well-known token held (max 4, biggest amounts first).
  const solPrice = solTotal > 0 ? await priceOf(ctx, 'SOL') : null;
  telegraph.push({ intent: 'CRYPTO_PRICE_USD', what: 'SOL and token prices', status: solPrice ? 'used' : 'no-usable-answer' });
  const symbolPrice = new Map<string, number | null>([['SOL', solPrice]]);
  const knownHeld = holdings.filter((h) => h.known).sort((a, b) => b.amount - a.amount).slice(0, 4);
  for (const h of knownHeld) symbolPrice.set(h.symbol, await priceOf(ctx, h.symbol));
  for (const h of holdings) {
    const p = symbolPrice.get(h.symbol);
    if (h.known && p) h.usd = h.amount * p;
  }
  const solUsd = solPrice ? solTotal * solPrice : null;
  const pricedSum = holdings.reduce((s, h) => s + (h.usd ?? 0), 0);
  const totalUsd = solUsd !== null || pricedSum > 0 ? (solUsd ?? 0) + pricedSum : null;

  // The wallet's native SOL is a holding too (for the concentration rule).
  const all: Holding[] = [...(solTotal > 0 ? [{ mint: SOL_MINT, symbol: 'SOL', name: 'Solana', amount: solTotal, usd: solUsd, known: true }] : []), ...holdings];

  // 3. Paid second opinion on the SOL balance (cross-check, reported but never changes the numbers).
  const opinion = await balanceOpinion(ctx, address);
  telegraph.push({
    intent: 'WALLET_BALANCE_CHECK_GENERAL', what: 'SOL balance cross-check', status: opinion === null ? 'no-usable-answer' : 'used',
    note: opinion === null ? 'Top miners returned empty answers for Solana.' : Math.abs(opinion - sol) <= Math.max(0.01, sol * 0.01) ? `Miner agrees with the node: ${fmt(opinion, 4)} SOL.` : `Miner said ${fmt(opinion, 4)} SOL, node said ${fmt(sol, 4)} SOL (balances move).`,
  });

  // 4. Sweeps + flagged counterparty.
  const sweeps = detectSweeps(moves.facts);
  const to = sweeps.find((s) => s.to)?.to ?? null;
  const flaggedTo = to && sweeps.length ? await sanctioned(ctx, to) : null;
  telegraph.push({
    intent: 'SANCTIONS_SCREENING_MATCH_GENERAL', what: 'Screen of the address that received drained funds',
    status: to ? (flaggedTo === null ? 'no-usable-answer' : 'used') : 'not-needed',
    note: to ? undefined : 'Only bought when funds were drained within seconds.',
  });
  telegraph.push({ intent: 'ONCHAIN_TX_LOOKUP_GENERAL, TRANSACTION_RISK_GENERAL, TOKEN_HOLDER_COUNT_GENERAL, FRAUD_RISK_GENERAL', what: 'Tried while building this', status: 'no-usable-answer', note: 'Top miners only handle EVM chains, or return empty answers, for Solana input.' });

  // 5. Findings.
  const findings = topFindings([
    tokensFinding(all), approvalsFinding(all, totalUsd), concentrationFinding(all, totalUsd),
    sweepsFinding(moves.facts, { flaggedTo: flaggedTo === true, sampled: moves.sampled }),
  ]);

  const top = [...all].sort((a, b) => (b.usd ?? -1) - (a.usd ?? -1) || b.amount - a.amount).slice(0, 8);
  const unpriced = all.filter((h) => h.usd === null).length;
  const wallet: WalletXray = {
    address, sol: solTotal, totalUsd, tokenCount: all.length, unpricedCount: unpriced,
    top: top.map((h) => ({ symbol: h.symbol || 'unnamed', name: h.name, mint: h.mint, amount: h.amount, usd: h.usd, known: h.known })),
    findings, telegraph,
  };
  const facts = [
    { label: 'SOL', value: `${fmt(solTotal, 4)}${solUsd !== null ? ` (≈ $${fmt(solUsd)})` : ''}` },
    { label: 'Total value', value: totalUsd !== null ? `≈ $${fmt(totalUsd)}` : 'Could not price' },
    { label: 'Tokens', value: `${holdings.length} held, ${holdings.filter((h) => h.usd === null).length} with no price` },
  ];
  return {
    id: ctx.id, kind: 'WALLET', input: address,
    verdict: worstLevel(findings.map((f) => f.level)), reasons: findings.map((f) => f.text),
    officialCheck: { status: 'NOT_FOUND', links: [] },
    details: {
      sources: ['Solana public RPC (free)'], miners: [...new Set(ctx.bought.map((p) => p.receipt.minerId))],
      receipts: ctx.bought.map((p) => p.receipt), totalCostUsd: ctx.tracker.spent, cached: false, facts, wallet,
    },
    createdAt: Date.now(),
  };
}
