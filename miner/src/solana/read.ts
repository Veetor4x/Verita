// Solana reads: balances, token accounts, token names (Metaplex), transactions.
import { solRpc } from './rpc.js';
import { metadataAddress } from './base58.js';
import { knownByMint } from './known.js';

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

export const getTransaction = (sig: string) =>
  solRpc<any>('getTransaction', [sig, { encoding: 'jsonParsed', maxSupportedTransactionVersion: 0, commitment: 'confirmed' }], 5_000);

export const getSignatureStatus = async (sig: string) =>
  (await solRpc<{ value: any[] }>('getSignatureStatuses', [[sig], { searchTransactionHistory: true }])).value[0] ?? null;
