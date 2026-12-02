// Free reads from public Solana RPC: SOL balance, token accounts (incl. approvals), token names, recent moves.
import { solRpc } from './rpc.js';
import { metadataAddress } from './base58.js';
import type { TxFacts } from './findings.js';

const TOKEN_PROGRAM = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
const TOKEN_2022_PROGRAM = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';

export type TokenAccount = { mint: string; amount: number; delegate?: string; delegatedAmount?: number; program22: boolean };
export type TokenMeta = { name: string; symbol: string; uri: string };

export async function getSol(address: string): Promise<number> {
  const r = await solRpc<{ value: number }>('getBalance', [address, { commitment: 'finalized' }]);
  return r.value / 1e9;
}

/** One `jsonParsed` token account -> the few fields we need. Empty accounts (and no live approval) give null. */
export function parseTokenAccount(a: any, program22 = false): TokenAccount | null {
  const info = a?.account?.data?.parsed?.info;
  if (!info?.mint) return null;
  const amount = Number(info.tokenAmount?.uiAmountString ?? info.tokenAmount?.uiAmount ?? 0);
  const dec = Number(info.tokenAmount?.decimals ?? 0);
  const delegated = info.delegate && info.delegatedAmount ? Number(info.delegatedAmount.uiAmountString ?? Number(info.delegatedAmount.amount) / 10 ** dec) : 0;
  if (amount <= 0 && !(info.delegate && delegated > 0)) return null;
  return { mint: String(info.mint), amount, delegate: info.delegate ? String(info.delegate) : undefined, delegatedAmount: info.delegate ? delegated : undefined, program22 };
}

/** Every token account the wallet owns with something in it (empty accounts are skipped). */
export async function getTokenAccounts(owner: string): Promise<TokenAccount[]> {
  const out: TokenAccount[] = [];
  for (const [programId, program22] of [[TOKEN_PROGRAM, false], [TOKEN_2022_PROGRAM, true]] as const) {
    const r = await solRpc<{ value: any[] }>('getTokenAccountsByOwner', [owner, { programId }, { encoding: 'jsonParsed' }], 40_000).catch((e) => { if (!program22) throw e; return { value: [] }; });
    for (const a of r.value) { const t = parseTokenAccount(a, program22); if (t) out.push(t); }
  }
  return out;
}

const rd32 = (b: Buffer, o: number) => b.readUInt32LE(o);
/** Metaplex metadata layout: key(1) update_authority(32) mint(32) then name, symbol, uri as length-prefixed strings. */
export function parseMetadata(b64: string): TokenMeta | null {
  try {
    const b = Buffer.from(b64, 'base64');
    let o = 65;
    const str = () => { const n = rd32(b, o); o += 4; const s = b.subarray(o, o + n).toString('utf8').replace(/\0+$/g, '').trim(); o += n; return s; };
    return { name: str(), symbol: str(), uri: str() };
  } catch { return null; }
}

/** Names for up to `max` mints. Anything we cannot read is left out (shown as "unnamed"). */
export async function getTokenMeta(mints: { mint: string; program22: boolean }[], max = 240): Promise<Map<string, TokenMeta>> {
  const meta = new Map<string, TokenMeta>();
  const list = mints.slice(0, max);
  const legacy = list.filter((m) => !m.program22);
  const chunks: typeof legacy[] = [];
  for (let i = 0; i < legacy.length; i += 100) chunks.push(legacy.slice(i, i + 100));
  for (const c of chunks) {
    const addrs = c.map((m) => metadataAddress(m.mint));
    const r = await solRpc<{ value: ({ data: [string, string] } | null)[] }>('getMultipleAccounts', [addrs, { encoding: 'base64' }]).catch(() => null);
    r?.value.forEach((acc, i) => { const m = acc?.data?.[0] ? parseMetadata(acc.data[0]) : null; if (m) meta.set(c[i].mint, m); });
  }
  const t22 = list.filter((m) => m.program22).slice(0, 100);
  if (t22.length) {
    const r = await solRpc<{ value: any[] }>('getMultipleAccounts', [t22.map((m) => m.mint), { encoding: 'jsonParsed' }]).catch(() => null);
    r?.value.forEach((acc, i) => {
      const ext = (acc?.data?.parsed?.info?.extensions ?? []).find((e: any) => e.extension === 'tokenMetadata')?.state;
      if (ext) meta.set(t22[i].mint, { name: String(ext.name ?? ''), symbol: String(ext.symbol ?? ''), uri: String(ext.uri ?? '') });
    });
  }
  return meta;
}

async function pool<T, R>(items: T[], size: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = []; let i = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k]); } }));
  return out;
}

/** Turn one parsed transaction into the few facts the sweep rule needs. */
export function txFacts(sig: string, tx: any, wallet: string): TxFacts | null {
  if (!tx?.meta || tx.meta.err || !tx.blockTime) return null;
  const keys: { pubkey: string; signer: boolean }[] = tx.transaction?.message?.accountKeys ?? [];
  const idx = keys.findIndex((k) => k.pubkey === wallet);
  if (idx < 0) return null;
  const pre: number[] = tx.meta.preBalances ?? []; const post: number[] = tx.meta.postBalances ?? [];
  const solDelta = ((post[idx] ?? 0) - (pre[idx] ?? 0)) / 1e9;
  const tokenDeltas: Record<string, number> = {};
  const sum = (arr: any[] | undefined, sign: number) => { for (const b of arr ?? []) if (b.owner === wallet) tokenDeltas[b.mint] = (tokenDeltas[b.mint] ?? 0) + sign * Number(b.uiTokenAmount?.uiAmountString ?? 0); };
  sum(tx.meta.preTokenBalances, -1); sum(tx.meta.postTokenBalances, 1);
  // Who received the most? SOL first, otherwise the owner of the token account that grew.
  let to: string | null = null; let best = 0;
  keys.forEach((k, i) => { const d = (post[i] ?? 0) - (pre[i] ?? 0); if (i !== idx && d > best) { best = d; to = k.pubkey; } });
  const swept = Object.entries(tokenDeltas).find(([, d]) => d < 0)?.[0];
  if (swept) {
    const before = new Map<number, number>((tx.meta.preTokenBalances ?? []).filter((b: any) => b.mint === swept).map((b: any) => [b.accountIndex, Number(b.uiTokenAmount?.uiAmountString ?? 0)]));
    let g = 0;
    for (const b of tx.meta.postTokenBalances ?? []) {
      if (b.mint !== swept || b.owner === wallet) continue;
      const d = Number(b.uiTokenAmount?.uiAmountString ?? 0) - (before.get(b.accountIndex) ?? 0);
      if (d > g) { g = d; to = b.owner ?? to; }
    }
  }
  return { sig, time: tx.blockTime, walletSigned: !!keys[idx].signer, solDelta: Math.round(solDelta * 1e9) / 1e9, tokenDeltas, to };
}

/** The last `n` successful transactions, as simple facts. */
export async function recentMoves(wallet: string, n = 20): Promise<{ facts: TxFacts[]; sampled: number }> {
  const sigs = await solRpc<{ signature: string; err: unknown }[]>('getSignaturesForAddress', [wallet, { limit: n }]).catch(() => []);
  const ok = sigs.filter((s) => !s.err);
  const txs = await pool(ok, 4, (s) => solRpc('getTransaction', [s.signature, { encoding: 'jsonParsed', maxSupportedTransactionVersion: 0, commitment: 'finalized' }]).then((t) => txFacts(s.signature, t, wallet)).catch(() => null));
  const facts = txs.filter((x): x is TxFacts => !!x);
  return { facts, sampled: ok.length };
}
