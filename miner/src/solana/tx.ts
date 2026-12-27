// Turn one jsonParsed Solana transaction into the miner's answer. Plain data in, plain data out: easy to unit test.
import { b58decode } from './base58.js';
import { NATIVE } from '../chains.js';
import type { TxAnswer } from '../tx.js';

/** A Solana signature is 64 bytes in base58 (86-88 characters). */
export function isSolanaSignature(s: string): boolean {
  if (!/^[1-9A-HJ-NP-Za-km-z]{80,90}$/.test(s)) return false;
  try { return b58decode(s).length === 64; } catch { return false; }
}

type Ix = { program?: string; programId?: string; parsed?: { type?: string; info?: any } };
const COMPUTE = 'ComputeBudget111111111111111111111111111111';

export function parseSolanaTx(sig: string, tx: any): TxAnswer {
  const keys: { pubkey: string }[] = tx.transaction?.message?.accountKeys ?? [];
  const payer = keys[0]?.pubkey ?? null;
  const meta = tx.meta ?? {};
  const failed = !!meta.err; // a failed transaction is rolled back: its transfers never happened, only the fee was paid
  const ixs: Ix[] = [...(tx.transaction?.message?.instructions ?? []), ...(meta.innerInstructions ?? []).flatMap((i: any) => i.instructions ?? [])];

  // Native SOL moved by the fee payer (system transfers, top level and inner).
  const transfers = (failed ? [] : ixs).filter((i) => i.program === 'system' && i.parsed?.type === 'transfer' && i.parsed.info?.source === payer)
    .map((i) => ({ to: String(i.parsed!.info.destination), lamports: Number(i.parsed!.info.lamports) }));
  const sol = transfers.reduce((s, t) => s + t.lamports, 0) / 1e9;
  const biggest = [...transfers].sort((a, b) => b.lamports - a.lamports)[0];

  // SPL token transfers: who received, how much of which mint.
  const postBal: any[] = meta.postTokenBalances ?? [];
  const ownerOf = (tokenAccount: string) => { const idx = keys.findIndex((k) => k.pubkey === tokenAccount); return postBal.find((b) => b.accountIndex === idx)?.owner as string | undefined; };
  const mintOf = (tokenAccount: string) => { const idx = keys.findIndex((k) => k.pubkey === tokenAccount); return postBal.find((b) => b.accountIndex === idx)?.mint as string | undefined; };
  const tokenTransfers = (failed ? [] : ixs).filter((i) => (i.program === 'spl-token' || i.program === 'spl-token-2022') && ['transfer', 'transferChecked'].includes(i.parsed?.type ?? ''))
    .map((i) => { const info = i.parsed!.info; const dest = String(info.destination);
      return { mint: String(info.mint ?? mintOf(dest) ?? ''), amount: Number(info.tokenAmount?.uiAmountString ?? info.amount ?? 0), to: ownerOf(dest) ?? dest }; })
    .slice(0, 5);

  const program = ixs.find((i) => i.programId && i.programId !== COMPUTE)?.programId ?? null;
  const to = biggest?.to ?? tokenTransfers[0]?.to ?? program;
  const kind = biggest ? 'sol_transfer' : tokenTransfers.length ? 'token_transfer' : 'program_call';

  return {
    tx_hash: sig, chain: 'solana',
    status: meta.err ? 'reverted' : 'confirmed',
    from: payer, to, block_number: typeof tx.slot === 'number' ? tx.slot : null,
    value_eth: sol, // field name comes from the intent; for Solana this is the SOL value (see value_native + symbol)
    value_native: sol, symbol: NATIVE.solana,
    kind, fee_native: (meta.fee ?? 0) / 1e9,
    block_time: tx.blockTime ? new Date(tx.blockTime * 1000).toISOString() : null,
    ...(tokenTransfers.length && { token_transfers: tokenTransfers }),
    ...(meta.err && { error: JSON.stringify(meta.err).slice(0, 200) }),
  };
}
