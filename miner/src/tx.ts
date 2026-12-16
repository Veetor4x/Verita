// ONCHAIN_TX_LOOKUP_GENERAL: tx hash / signature (+ optional chain) -> status, from, to, block, value.
import { formatEther, TransactionNotFoundError, TransactionReceiptNotFoundError } from 'viem';
import { EXPLORER, NATIVE, parseChain, type Chain } from './chains.js';
import { bad, upstream, unsupported } from './errors.js';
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

const EVM_CHAINS: Exclude<Chain, 'solana'>[] = ['ethereum', 'base', 'sepolia'];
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

export async function lookupTx(hashRaw: string, chainRaw: unknown): Promise<TxAnswer> {
  const chain = parseChain(chainRaw);
  const isEvmHash = /^0x[0-9a-fA-F]{64}$/.test(hashRaw);
  const isSol = isSolanaSignature(hashRaw);
  if (!isEvmHash && !isSol) throw bad('invalid_tx_hash', 'Not a transaction id: expected 0x + 64 hex characters (EVM) or a base58 signature of 86-88 characters (Solana).');

  if (chain === 'solana') {
    if (!isSol) throw bad('chain_mismatch', 'A Solana signature is base58 (86-88 characters), but this looks like an EVM hash.');
    return solanaTx(hashRaw);
  }
  if (chain) { // ethereum | base | sepolia
    if (!isEvmHash) throw bad('chain_mismatch', `${chain} transaction hashes are 0x + 64 hex characters, but this looks like a Solana signature.`);
    return evmTx(hashRaw.toLowerCase(), chain);
  }
  // No chain given: the format tells us the family. For 0x hashes, look on every EVM chain at once.
  if (isSol) return solanaTx(hashRaw);
  const hash = hashRaw.toLowerCase();
  const results = await Promise.allSettled(EVM_CHAINS.map((c) => evmTx(hash, c)));
  const found = results.flatMap((r) => (r.status === 'fulfilled' && r.value.status !== 'not_found' ? [r.value] : []));
  if (found.length) return { ...found[0], detected_chain: found[0].chain };
  if (results.every((r) => r.status === 'rejected')) throw upstream('Could not reach any EVM RPC to detect the chain.');
  return notFound(hash, 'unknown', { checked_chains: EVM_CHAINS });
}

