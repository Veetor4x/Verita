// Solana reads: balances, token accounts, token names (Metaplex), transactions.
import { solRpc } from './rpc.js';
import { metadataAddress } from './base58.js';
import { knownByMint } from './known.js';
import { HttpError, unsupported } from '../errors.js';

export async function getSol(address: string): Promise<number> {
  const r = await solRpc<{ value: number }>('getBalance', [address, { commitment: 'confirmed' }]);
  return r.value / 1e9;
}

/** Total of one token (by mint) across all of the owner's token accounts. null = the mint is not a token mint. */
export async function getTokenBalance(owner: string, mint: string): Promise<{ amount: number; decimals: number } | null> {
  const [info, accts] = await Promise.all([
    solRpc<{ value: any }>('getAccountInfo', [mint, { encoding: 'jsonParsed' }]),
    solRpc<{ value: any[] }>('getTokenAccountsByOwner', [owner, { mint }, { encoding: 'jsonParsed' }]),
  ]);
  const parsed = info.value?.data?.parsed;
  if (parsed?.type !== 'mint') return null;
  let amount = 0;
  for (const a of accts.value) amount += Number(a?.account?.data?.parsed?.info?.tokenAmount?.uiAmountString ?? 0);
  return { amount, decimals: Number(parsed.info?.decimals ?? 0) };
}

const rd32 = (b: Buffer, o: number) => b.readUInt32LE(o);
/** Metaplex metadata layout: key(1) update_authority(32) mint(32) then name, symbol, uri as length-prefixed strings. */
export function parseMetadata(b64: string): { name: string; symbol: string } | null {
  try {
    const b = Buffer.from(b64, 'base64');
    let o = 65;
    const str = () => { const n = rd32(b, o); o += 4; const s = b.subarray(o, o + n).toString('utf8').replace(/\0+$/g, '').trim(); o += n; return s; };
    return { name: str(), symbol: str() };
  } catch { return null; }
}

/** Ticker for a mint: our known list first, then the on-chain Metaplex name, else a short form of the mint. */
export async function symbolForMint(mint: string): Promise<string> {
  const known = knownByMint(mint);
  if (known) return known.symbol;
  try {
    const r = await solRpc<{ value: { data: [string, string] } | null }>('getAccountInfo', [metadataAddress(mint), { encoding: 'base64' }]);
    const m = r.value?.data?.[0] ? parseMetadata(r.value.data[0]) : null;
    if (m?.symbol) return m.symbol;
  } catch { /* fall through */ }
  return `${mint.slice(0, 4)}…${mint.slice(-4)}`;
}

const isVersionError = (m: string) => /version/i.test(m) && /not supported|unsupported/i.test(m);

/** Read a transaction. Newer "versioned" transactions can be rejected by the RPC if we do not say we support them:
 *  retry once allowing version 1, and if the RPC still refuses, answer with a clean 422 (never a 5xx). */
export async function getTransaction(sig: string): Promise<any> {
  const ask = (v: number) => solRpc<any>('getTransaction', [sig, { encoding: 'jsonParsed', maxSupportedTransactionVersion: v, commitment: 'confirmed' }], 5_000, true);
  const refuse = () => unsupported('unsupported_transaction_version', 'This Solana transaction uses a newer transaction version that this miner cannot read yet. Check it on a block explorer.');
  try { return await ask(0); } catch (e) {
    if (!(e instanceof HttpError) || !isVersionError(e.message)) throw e;
  }
  try { return await ask(1); } catch (e) {
    if (e instanceof HttpError && isVersionError(e.message)) throw refuse();
    throw e;
  }
}

export const getSignatureStatus = async (sig: string) =>
  (await solRpc<{ value: any[] }>('getSignatureStatuses', [[sig], { searchTransactionHistory: true }])).value[0] ?? null;
