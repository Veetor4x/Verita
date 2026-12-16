// Chain names -> one of four canonical chains. Accepts "solana", "eth", "Ethereum Mainnet", "base", "eth-sepolia", "eip155:8453", "11155111" ...
import { unsupported } from './errors.js';

export type Chain = 'solana' | 'ethereum' | 'base' | 'sepolia' | 'arbitrum' | 'optimism' | 'polygon' | 'bsc';
export const CHAINS: Chain[] = ['solana', 'ethereum', 'base', 'sepolia', 'arbitrum', 'optimism', 'polygon', 'bsc'];
export const NATIVE: Record<Chain, string> = { solana: 'SOL', ethereum: 'ETH', base: 'ETH', sepolia: 'ETH', arbitrum: 'ETH', optimism: 'ETH', polygon: 'POL', bsc: 'BNB' };
export const isEvm = (c: Chain) => c !== 'solana';

const CHAIN_IDS: Record<string, Chain> = { '1': 'ethereum', '8453': 'base', '11155111': 'sepolia', '42161': 'arbitrum', '10': 'optimism', '137': 'polygon', '56': 'bsc' };

/** '' / null / 'auto' -> null (caller decides). Unknown names -> 422. */
export function parseChain(raw: unknown): Chain | null {
  if (raw === undefined || raw === null) return null;
  const s = String(raw).trim().toLowerCase();
  if (!s || ['auto', 'any', 'unknown', 'detect', 'null', 'none'].includes(s)) return null;
  const id = s.match(/^(?:eip155:)?(\d+)$/)?.[1];
  if (id) { const c = CHAIN_IDS[id]; if (c) return c; throw unsupported('unsupported_chain', `Chain id ${id} is not supported. Use one of: ${CHAIN_IDS_TEXT}.`); }
  const words = s.split(/[^a-z0-9]+/).filter(Boolean);
  const has = (...w: string[]) => w.some((x) => words.includes(x));
  const found: Chain[] = [];
  if (has('arbitrum', 'arb')) found.push('arbitrum');
  if (has('optimism', 'op')) found.push('optimism');
  if (has('polygon', 'matic', 'pol')) found.push('polygon');
  if (has('bsc', 'bnb', 'binance')) found.push('bsc');
  if (has('base')) found.push('base');
  if (s.startsWith('solana') || has('solana', 'sol')) found.push('solana');
  const sepolia = has('sepolia');
  // "Arbitrum Sepolia", "Base Sepolia" and similar testnets are other chains: do not answer for the wrong one.
  if (found.length && (sepolia || has('testnet', 'goerli', 'holesky', 'amoy', 'devnet'))) throw unsupported('unsupported_chain', `Chain "${String(raw).slice(0, 40)}" is a testnet this miner does not serve. Supported: ${CHAIN_IDS_TEXT}.`);
  if (found.length) return found[0];
  if (sepolia) return 'sepolia';
  if (has('ethereum', 'eth', 'ether', 'mainnet', 'erc20')) return 'ethereum';
  throw unsupported('unsupported_chain', `Chain "${String(raw).slice(0, 40)}" is not supported. Use one of: ${CHAINS.join(', ')}.`);
}
const CHAIN_IDS_TEXT = 'solana, ethereum (1), base (8453), sepolia (11155111), arbitrum (42161), optimism (10), polygon (137), bsc (56)';

export const EXPLORER: Record<Chain, string> = {
  solana: 'https://solscan.io/tx/', ethereum: 'https://etherscan.io/tx/', base: 'https://basescan.org/tx/', sepolia: 'https://sepolia.etherscan.io/tx/',
  arbitrum: 'https://arbiscan.io/tx/', optimism: 'https://optimistic.etherscan.io/tx/', polygon: 'https://polygonscan.com/tx/', bsc: 'https://bscscan.com/tx/',
};
