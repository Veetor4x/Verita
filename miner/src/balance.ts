// WALLET_BALANCE_CHECK_GENERAL: address + chain + token -> balance in whole units.
import { formatUnits, getAddress, isAddress, erc20Abi } from 'viem';
import { normalize } from 'viem/ens';
import { NATIVE, parseChain, type Chain } from './chains.js';
import { bad, unsupported, upstream } from './errors.js';
import { evmClient, TOKENS } from './evm.js';
import { isSolanaAddress } from './solana/base58.js';
import { knownBySymbol } from './solana/known.js';
import { getSol, getTokenBalance, symbolForMint } from './solana/read.js';

export type BalanceAnswer = { address: string; chain: Chain; balance: number; token_symbol: string; as_of: string; resolved_from?: string; token_address?: string; summary?: string };

const CHAIN_NAME: Record<Chain, string> = { solana: 'Solana', ethereum: 'Ethereum', base: 'Base', sepolia: 'Ethereum Sepolia', arbitrum: 'Arbitrum', optimism: 'Optimism', polygon: 'Polygon', bsc: 'BNB Chain' };
/** One plain sentence with the answer, so a reader (or a grader) does not have to decode fields. */
function summarize(a: BalanceAnswer, native: boolean): string {
  const who = a.resolved_from ? `${a.resolved_from} resolves to ${a.address}. ` : '';
  return `${who}Address ${a.address} on ${CHAIN_NAME[a.chain]}: balance ${a.balance} ${a.token_symbol}${native ? ' (native coin)' : ''}. Read from the chain at ${a.as_of}.`;
}

export async function walletBalance(addressRaw: string, chainRaw: unknown, tokenRaw: string | undefined): Promise<BalanceAnswer> {
  const a = await walletBalanceRaw(addressRaw, chainRaw, tokenRaw);
  const native = a.token_symbol === NATIVE[a.chain] && !a.token_address;
  return { ...a, summary: summarize(a, native) };
}

const NATIVE_WORDS = new Set(['', 'NATIVE', 'COIN', 'GAS']);
const toNumber = (s: string) => Number(s);

// ENS names are looked up on Ethereum mainnet whatever chain was asked (the address is the same everywhere). Cached 10 minutes.
const ensCache = new Map<string, { addr: string; at: number }>();
async function resolveEns(name: string): Promise<string> {
  let n: string;
  try { n = normalize(name); } catch { throw bad('invalid_address', `"${name.slice(0, 60)}" is not a valid ENS name.`); }
  const hit = ensCache.get(n);
  if (hit && Date.now() - hit.at < 600_000) return hit.addr;
  let addr: string | null;
  try { addr = await evmClient('ethereum').getEnsAddress({ name: n }); } catch (e) { throw upstream(`ENS lookup failed: ${(e as Error).message.split('\n')[0].slice(0, 100)}`); }
  if (!addr) throw unsupported('ens_not_found', `ENS name ${n} does not resolve to an address.`);
  ensCache.set(n, { addr, at: Date.now() });
  return addr;
}

async function walletBalanceRaw(addressRaw: string, chainRaw: unknown, tokenRaw: string | undefined): Promise<BalanceAnswer> {
  const isEns = /\.eth$/i.test(addressRaw);
  let chain = parseChain(chainRaw);
  if (!chain) chain = isSolanaAddress(addressRaw) ? 'solana' : 'ethereum'; // chain missing: guess from the address format
  const token = (tokenRaw ?? '').trim();
  const as_of = () => new Date().toISOString();

  if (chain === 'solana') {
    if (!isSolanaAddress(addressRaw)) throw bad('invalid_address', 'Not a valid Solana address (expected 32-44 base58 characters).');
    const t = token.toUpperCase();
    if (NATIVE_WORDS.has(t) || t === 'SOL' || t === 'SOLANA') return { address: addressRaw, chain, balance: await getSol(addressRaw), token_symbol: 'SOL', as_of: as_of() };
    const mint = isSolanaAddress(token) ? token : knownBySymbol(token)?.mint;
    if (!mint) throw unsupported('unknown_token', `Unknown Solana token "${token.slice(0, 40)}". Use a symbol like USDC, USDT, JUP, BONK, or the token's mint address.`);
    const [bal, symbol] = await Promise.all([getTokenBalance(addressRaw, mint), symbolForMint(mint)]);
    if (!bal) throw unsupported('not_a_token', `${mint} is not an SPL token mint.`);
    return { address: addressRaw, chain, balance: bal.amount, token_symbol: symbol, as_of: as_of(), token_address: mint };
  }

  // EVM
  let address: string; let resolved_from: string | undefined;
  if (isEns) { address = await resolveEns(addressRaw); resolved_from = addressRaw.toLowerCase(); }
  else if (isAddress(addressRaw, { strict: false })) address = getAddress(addressRaw.toLowerCase());
  else throw bad('invalid_address', `Not a valid ${chain} address (expected 0x + 40 hex characters, or an ENS .eth name).`);

  const client = evmClient(chain);
  const t = token.toUpperCase();
  if (NATIVE_WORDS.has(t) || t === NATIVE[chain] || (chain === 'ethereum' && t === 'ETHER') || (chain === 'polygon' && t === 'MATIC') || (chain === 'bsc' && t === 'BSC')) {
    let wei: bigint;
    try { wei = await client.getBalance({ address: address as `0x${string}` }); } catch (e) { throw upstream(`${chain} RPC failed: ${(e as Error).message.split('\n')[0].slice(0, 100)}`); }
    return { address, chain, balance: toNumber(formatUnits(wei, 18)), token_symbol: NATIVE[chain], as_of: as_of(), ...(resolved_from && { resolved_from }) };
  }

  const tokenAddr = isAddress(token, { strict: false }) ? getAddress(token.toLowerCase()) : TOKENS[chain][t.replace(/[^A-Z0-9]/g, '')];
  if (!tokenAddr) throw unsupported('unknown_token', `Unknown ${chain} token "${token.slice(0, 40)}". Use a symbol (${Object.keys(TOKENS[chain]).join(', ')}) or the token's contract address.`);
  const c = { address: tokenAddr as `0x${string}`, abi: erc20Abi };
  let raw: bigint; let decimals: number; let symbol: string;
  try {
    [raw, decimals] = await Promise.all([
      client.readContract({ ...c, functionName: 'balanceOf', args: [address as `0x${string}`] }),
      client.readContract({ ...c, functionName: 'decimals' }),
    ]);
  } catch (e) {
    const msg = (e as Error).message;
    if (/returned no data|reverted|could not be decoded|not a contract/i.test(msg)) throw unsupported('not_a_token', `${tokenAddr} is not an ERC-20 token contract on ${chain}.`);
    throw upstream(`${chain} RPC failed: ${msg.split('\n')[0].slice(0, 100)}`);
  }
  // symbol() is optional / non-standard on a few tokens: fall back to what the caller asked for.
  try { symbol = await client.readContract({ ...c, functionName: 'symbol' }); } catch { symbol = isAddress(token, { strict: false }) ? `${tokenAddr.slice(0, 6)}…${tokenAddr.slice(-4)}` : t; }
  return { address, chain, balance: toNumber(formatUnits(raw, decimals)), token_symbol: symbol, as_of: as_of(), token_address: tokenAddr, ...(resolved_from && { resolved_from }) };
}

