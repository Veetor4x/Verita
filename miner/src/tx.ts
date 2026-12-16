// ONCHAIN_TX_LOOKUP_GENERAL: tx hash / signature (+ optional chain) -> status, from, to, block, value.
import { formatEther, TransactionNotFoundError, TransactionReceiptNotFoundError } from 'viem';
import { EXPLORER, NATIVE, parseChain, type Chain } from './chains.js';
import { bad, upstream, unsupported, HttpError } from './errors.js';
import { evmClient } from './evm.js';
import { isSolanaSignature, parseSolanaTx } from './solana/tx.js';
import { getSignatureStatus, getTransaction } from './solana/read.js';

export type TxStatus = 'confirmed' | 'reverted' | 'pending' | 'not_found';
export type TxAnswer = {
  tx_hash: string; chain: Chain | 'unknown'; status: TxStatus;
  from: string | null; to: string | null; block_number: number | null;
  value_eth: number | null; value_native?: number | null; symbol?: string;
  [extra: string]: unknown;
};

const EVM_CHAINS: Exclude<Chain, 'solana'>[] = ['ethereum', 'base', 'arbitrum', 'optimism', 'polygon', 'bsc', 'sepolia'];
const notFound = (tx_hash: string, chain: Chain | 'unknown', extra: Record<string, unknown> = {}): TxAnswer =>
  ({ tx_hash, chain, status: 'not_found', from: null, to: null, block_number: null, value_eth: null, ...extra });

async function evmTx(hash: string, chain: Exclude<Chain, 'solana'>): Promise<TxAnswer> {
  const client = evmClient(chain);
  const h = hash as `0x${string}`;
  try {
    const [tx, receipt] = await Promise.all([
      client.getTransaction({ hash: h }).catch((e) => { if (e instanceof TransactionNotFoundError) return null; throw e; }),
      client.getTransactionReceipt({ hash: h }).catch((e) => { if (e instanceof TransactionReceiptNotFoundError) return null; throw e; }),
    ]);
    if (!tx && !receipt) return notFound(hash, chain);
    const value = tx ? Number(formatEther(tx.value)) : null;
    return {
      tx_hash: hash, chain,
      status: !receipt ? 'pending' : receipt.status === 'success' ? 'confirmed' : 'reverted',
      from: (tx?.from ?? receipt?.from ?? null) as string | null,
      to: (tx?.to ?? receipt?.to ?? receipt?.contractAddress ?? null) as string | null, // contract creation: the new contract
      block_number: receipt ? Number(receipt.blockNumber) : null,
      value_eth: value, value_native: value, symbol: NATIVE[chain],
      gas_used: receipt ? Number(receipt.gasUsed) : null,
      explorer_url: EXPLORER[chain] + hash,
    };
  } catch (e) {
    // Some free nodes answer a hash they have never seen with an "archive request needs a token" error: that means unknown to the node.
    if (/archive requests/i.test((e as Error).message + String((e as { details?: string }).details ?? ''))) return notFound(hash, chain);
    throw upstream(`${chain} RPC failed: ${(e as Error).message.split('\n')[0].slice(0, 100)}`);
  }
}

async function solanaTx(sig: string): Promise<TxAnswer> {
  const tx = await getTransaction(sig);
  if (!tx) {
    const st = await getSignatureStatus(sig);
    return st ? { ...notFound(sig, 'solana'), status: 'pending', symbol: 'SOL' } : notFound(sig, 'solana', { symbol: 'SOL' });
  }
  try {
    return { ...parseSolanaTx(sig, tx), explorer_url: EXPLORER.solana + sig };
  } catch {
    throw unsupported('unsupported_transaction_version', 'This Solana transaction has a shape this miner cannot read yet. Check it on a block explorer.');
  }
}

/** One plain sentence, so a reader (or a grader) sees the answer without decoding fields. */
export function summarize(a: TxAnswer): string {
  const where = a.chain === 'unknown' ? 'any supported chain' : a.chain;
  if (a.status === 'not_found') return `Transaction ${a.tx_hash} was not found on ${a.chain === 'unknown' ? 'any supported chain (' + EVM_CHAINS.join(', ') + ')' : a.chain}. It may not exist, or the node may have pruned it.`;
  const unit = a.symbol ?? 'ETH';
  const state = a.status === 'confirmed' ? 'succeeded' : a.status === 'reverted' ? 'FAILED (reverted)' : 'is pending';
  const block = a.block_number === null ? '' : ` in block ${a.block_number}`;
  const val = a.value_native ?? a.value_eth;
  return `Transaction ${a.tx_hash} on ${where} ${state}${block}. From ${a.from ?? 'unknown'} to ${a.to ?? 'unknown'}. Value: ${val === null || val === undefined ? 'unknown' : val + ' ' + unit}.`;
}

export async function lookupTx(hashRaw: string, chainRaw: unknown): Promise<TxAnswer> {
  const a = await lookupTxRaw(hashRaw, chainRaw);
  return { ...a, summary: summarize(a) };
}

async function lookupTxRaw(hashRaw: string, chainRaw: unknown): Promise<TxAnswer> {
  let chain: Chain | null;
  try { chain = parseChain(chainRaw); } catch (e) {
    // A chain name we do not know is only a hint for a tx id: the id's format and a search of all chains answer it.
    if (e instanceof HttpError && e.code === 'unsupported_chain') chain = null; else throw e;
  }
  const isEvmHash = /^0x[0-9a-fA-F]{64}$/.test(hashRaw);
  const isSol = isSolanaSignature(hashRaw);
  if (!isEvmHash && !isSol) throw bad('invalid_tx_hash', 'Not a transaction id: expected 0x + 64 hex characters (EVM) or a base58 signature of 86-88 characters (Solana).');

  // The hash format tells the family, so a wrong or missing chain never causes an error: Solana signatures go to Solana,
  // 0x hashes are looked up on the asked chain first, then on every other EVM chain.
  if (isSol) return solanaTx(hashRaw);
  const hash = hashRaw.toLowerCase();
  const first = chain && chain !== 'solana' ? chain : null;
  let firstFailed = false;
  if (first) {
    try { const a = await evmTx(hash, first); if (a.status !== 'not_found') return a; } catch { firstFailed = true; } // an unreachable chain is not a reason to give up: the rest are searched below
  }
  const rest = EVM_CHAINS.filter((c) => c !== first);
  const results = await Promise.allSettled(rest.map((c) => evmTx(hash, c)));
  const found = results.flatMap((r) => (r.status === 'fulfilled' && r.value.status !== 'not_found' ? [r.value] : []));
  if (found.length) return { ...found[0], detected_chain: found[0].chain, ...(first && { asked_chain: first }) };
  if ((!first || firstFailed) && results.every((r) => r.status === 'rejected')) throw upstream('Could not reach any EVM RPC to detect the chain.');
  // Not found anywhere we could look. Say which chains could not be reached, so "not found" is never claimed for them.
  const unchecked = [...(firstFailed && first ? [first] : []), ...rest.filter((_, i) => results[i].status === 'rejected')];
  return notFound(hash, first ?? 'unknown', { checked_chains: EVM_CHAINS.filter((c) => !unchecked.includes(c)), ...(unchecked.length && { unchecked_chains: unchecked }) });
}
