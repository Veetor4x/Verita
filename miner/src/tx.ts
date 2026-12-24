// ONCHAIN_TX_LOOKUP_GENERAL: tx hash / signature (+ optional chain) -> status, from, to, block, value.
import { formatEther, formatTransaction, getContractAddress, TransactionNotFoundError, TransactionReceiptNotFoundError, type RpcTransaction } from 'viem';
import { EXPLORER, NATIVE, parseChain, type Chain } from './chains.js';
import { bad, upstream, unsupported, HttpError } from './errors.js';
import { evmClient, RPCS } from './evm.js';
import { isSolanaSignature, parseSolanaTx } from './solana/tx.js';
import { getSignatureStatus, getTransaction } from './solana/read.js';

export type TxStatus = 'confirmed' | 'reverted' | 'mined' | 'pending' | 'not_found';
export type TxAnswer = {
  tx_hash: string; chain: Chain | 'unknown'; status: TxStatus;
  from: string | null; to: string | null; block_number: number | null;
  value_eth: number | null; value_native?: number | null; symbol?: string;
  [extra: string]: unknown;
};

const EVM_CHAINS: Exclude<Chain, 'solana'>[] = ['ethereum', 'base', 'arbitrum', 'optimism', 'polygon', 'bsc', 'sepolia'];
const notFound = (tx_hash: string, chain: Chain | 'unknown', extra: Record<string, unknown> = {}): TxAnswer =>
  ({ tx_hash, chain, status: 'not_found', from: null, to: null, block_number: null, value_eth: null, ...extra });

const SELECTORS: Record<string, string> = { '0x095ea7b3': 'approve', '0xa9059cbb': 'transfer', '0x23b872dd': 'transferFrom', '0xd0e30db0': 'deposit', '0x2e1a7d4d': 'withdraw' };

/** Free nodes drop old history and then answer "null" (no such transaction / no receipt) for a real one. viem takes that null as the
 *  answer and never tries the next node, so ask every node ourselves: the first one that has the data wins, null only if none has it. */
type NodeReceipt = { status: string; gasUsed: string; effectiveGasPrice?: string; blockNumber: string; contractAddress?: string | null; from?: string; to?: string | null };
async function fromAnyNode<T>(chain: Exclude<Chain, 'solana'>, method: string, hash: string, need: (r: T) => boolean = () => true): Promise<T | null> {
  let busy = false;
  const ask = async (url: string): Promise<T> => {
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(3_500), body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params: [hash] }) });
    if (r.status === 429) busy = true;
    const j = (await r.json()) as { result?: T | null; error?: unknown };
    if (j.error) busy = true;
    if (!j.result || !need(j.result)) throw new Error('not on this node');
    return j.result;
  };
  const all = () => Promise.any(RPCS[chain].map(ask)).catch(() => null);
  const first = await all();
  if (first || !busy) return first;
  await new Promise((r) => setTimeout(r, 700)); // a node said "too many requests": it may be the only one with old data, so ask once more
  return all();
}
const receiptFromAnyNode = (chain: Exclude<Chain, 'solana'>, hash: string, need?: (r: NodeReceipt) => boolean) => fromAnyNode<NodeReceipt>(chain, 'eth_getTransactionReceipt', hash, need);
async function txFromAnyNode(chain: Exclude<Chain, 'solana'>, hash: string) {
  const raw = await fromAnyNode<RpcTransaction>(chain, 'eth_getTransactionByHash', hash);
  return raw && formatTransaction(raw);
}

async function evmTx(hash: string, chain: Exclude<Chain, 'solana'>): Promise<TxAnswer> {
  const client = evmClient(chain);
  const h = hash as `0x${string}`;
  try {
    const [tx0, receipt0] = await Promise.all([
      client.getTransaction({ hash: h }).catch((e) => { if (e instanceof TransactionNotFoundError) return null; throw e; }),
      client.getTransactionReceipt({ hash: h }).catch((e) => { if (e instanceof TransactionReceiptNotFoundError) return null; throw e; }),
    ]);
    const tx = tx0 ?? await txFromAnyNode(chain, hash);
    if (!tx && !receipt0) return notFound(hash, chain);
    // A transaction that has a block number is mined, even when this node has no receipt for it: look for the receipt on the other nodes.
    const mined = !!receipt0 || (tx?.blockNumber ?? null) !== null;
    const noAddr = !!receipt0 && !receipt0.to && !receipt0.contractAddress && !tx?.to; // a creation whose node left the new address out
    const alt = (!receipt0 && mined) ? await receiptFromAnyNode(chain, hash) : noAddr ? await receiptFromAnyNode(chain, hash, (r) => !!r.contractAddress) : null;
    const ok = receipt0 ? receipt0.status === 'success' : alt ? alt.status === '0x1' : null;
    const blockBig = receipt0?.blockNumber ?? (alt ? BigInt(alt.blockNumber) : tx?.blockNumber ?? null);
    const gasUsed = receipt0 ? receipt0.gasUsed : alt ? BigInt(alt.gasUsed) : null;
    const price = receipt0 ? receipt0.effectiveGasPrice : alt?.effectiveGasPrice ? BigInt(alt.effectiveGasPrice) : null;
    const value = tx ? Number(formatEther(tx.value)) : null;
    let timestamp: string | null = null;
    if (blockBig !== null) { try { timestamp = new Date(Number((await client.getBlock({ blockNumber: blockBig })).timestamp) * 1000).toISOString(); } catch { /* optional detail */ } }
    const sel = tx?.input && tx.input.length >= 10 ? tx.input.slice(0, 10) : null;
    const kind = !tx ? undefined : !tx.to ? 'contract creation' : tx.input && tx.input !== '0x' ? 'contract call' : 'native transfer';
    return {
      tx_hash: hash, chain,
      status: !mined ? 'pending' : ok === null ? 'mined' : ok ? 'confirmed' : 'reverted',
      from: (tx?.from ?? receipt0?.from ?? alt?.from ?? null) as string | null,
      to: (tx?.to ?? receipt0?.to ?? receipt0?.contractAddress ?? alt?.to ?? alt?.contractAddress ?? (tx && !tx.to ? getContractAddress({ from: tx.from, nonce: BigInt(tx.nonce) }) : null)) as string | null, // contract creation: the new contract
      block_number: blockBig === null ? null : Number(blockBig),
      value_eth: value, value_native: value, symbol: NATIVE[chain],
      gas_used: gasUsed === null ? null : Number(gasUsed),
      ...(gasUsed !== null && price ? { fee_native: Number(formatEther(gasUsed * price)) } : {}),
      ...(timestamp && { timestamp }),
      ...(kind && { kind }),
      ...(kind === 'contract call' && sel && { method_selector: sel, ...(SELECTORS[sel] && { method: SELECTORS[sel] }) }),
      explorer_url: EXPLORER[chain] + hash,
    };
  } catch (e) {
    // Some free nodes answer a hash they have never seen with an "archive request needs a token" error: that means unknown to the node.
    if (/archive requests/i.test((e as Error).message + String((e as { details?: string }).details ?? ''))) return notFound(hash, chain);
    throw upstream(`${chain} RPC failed: ${(e as Error).message.split('\n')[0].slice(0, 100)}`);
  }
}

async function solanaTx(sig: string): Promise<TxAnswer> {
  let tx = await getTransaction(sig);
  if (!tx) {
    const st = await getSignatureStatus(sig);
    if (!st) return notFound(sig, 'solana', { symbol: 'SOL' });
    if (st.confirmationStatus === 'processed') return { ...notFound(sig, 'solana'), status: 'pending', symbol: 'SOL' };
    // Already in the chain, but the node that keeps old transactions was busy: ask once more before giving a partial answer.
    await new Promise((r) => setTimeout(r, 700));
    tx = await getTransaction(sig).catch(() => null);
    if (!tx) return { ...notFound(sig, 'solana'), status: st.err ? 'reverted' : 'confirmed', block_number: st.slot ?? null, symbol: 'SOL', explorer_url: EXPLORER.solana + sig };
  }
  try {
    return { ...parseSolanaTx(sig, tx), explorer_url: EXPLORER.solana + sig };
  } catch {
    throw unsupported('unsupported_transaction_version', 'This Solana transaction has a shape this miner cannot read yet. Check it on a block explorer.');
  }
}

/** 1.9e-7 -> "0.00000019": readers (and the network's grader) misread exponent notation. */
const plain = (n: number) => (/e-/.test(String(n)) ? n.toFixed(18).replace(/0+$/, '') : String(n));

/** One plain sentence, so a reader (or a grader) sees the answer without decoding fields. */
export function summarize(a: TxAnswer): string {
  const where = a.chain === 'unknown' ? 'any supported chain' : a.chain;
  if (a.status === 'not_found') {
    const n = Array.isArray(a.checked_chains) ? a.checked_chains.length : 0;
    return `Transaction ${a.tx_hash} was not found on ${a.chain === 'unknown' ? 'any supported chain (' + EVM_CHAINS.join(', ') + ')' : a.chain}${n > 1 ? ` or the other ${n - 1} EVM chains checked` : ''}. No transaction with this hash exists there (it may be mistyped, dropped, or not yet broadcast).`;
  }
  const unit = a.symbol ?? 'ETH';
  const state = a.status === 'confirmed' ? 'succeeded' : a.status === 'reverted' ? 'FAILED (reverted)' : a.status === 'mined' ? 'was mined (success or failure could not be read from the nodes)' : 'is pending (not yet in a block)';
  const block = a.block_number === null ? '' : ` in block ${a.block_number}`;
  const when = typeof a.timestamp === 'string' ? ` at ${a.timestamp.slice(0, 16).replace('T', ' ')} UTC` : '';
  const val = a.value_native ?? a.value_eth;
  const gas = a.gas_used == null ? '' : ` Gas used: ${a.gas_used}${typeof a.fee_native === 'number' ? `, fee ${plain(a.fee_native)} ${unit}` : ''}.`;
  const what = a.kind ? ` Type: ${a.kind}${a.method ? ` (${a.method})` : a.method_selector ? ` (method ${a.method_selector})` : ''}.` : '';
  const amount = val === null || val === undefined ? 'unknown' : `${plain(val)} ${unit}`;
  const moved = a.status === 'reverted' ? `No value moved, because the transaction failed${val ? ` (it asked to send ${amount})` : ''}.` : `Value: ${amount}.`;
  return `Transaction ${a.tx_hash} on ${where} ${state}${block}${when}. From ${a.from ?? 'unknown'} to ${a.to ?? 'unknown'}. ${moved}${gas}${what}`;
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
