// Chain names -> one of four canonical chains. Accepts "solana", "eth", "Ethereum Mainnet", "base", "eth-sepolia", "eip155:8453", "11155111" ...
import { unsupported } from './errors.js';

export type Chain = 'solana' | 'ethereum' | 'base' | 'sepolia';
export const CHAINS: Chain[] = ['solana', 'ethereum', 'base', 'sepolia'];
export const NATIVE: Record<Chain, string> = { solana: 'SOL', ethereum: 'ETH', base: 'ETH', sepolia: 'ETH' };
export const isEvm = (c: Chain) => c !== 'solana';

const CHAIN_IDS: Record<string, Chain> = { '1': 'ethereum', '8453': 'base', '11155111': 'sepolia' };

/** '' / null / 'auto' -> null (caller decides). Unknown names -> 422. */
export function parseChain(raw: unknown): Chain | null {
  if (raw === undefined || raw === null) return null;
  const s = String(raw).trim().toLowerCase();
  if (!s || ['auto', 'any', 'unknown', 'detect', 'null', 'none'].includes(s)) return null;
  const id = s.match(/^(?:eip155:)?(\d+)$/)?.[1];
  if (id) { const c = CHAIN_IDS[id]; if (c) return c; throw unsupported('unsupported_chain', `Chain id ${id} is not supported. Use one of: ${CHAIN_IDS_TEXT}.`); }
  const words = s.split(/[^a-z0-9]+/).filter(Boolean);
  if (words.includes('sepolia')) return 'sepolia';
  if (s.startsWith('solana') || words.includes('solana') || words.includes('sol')) return 'solana';
  if (words.includes('base')) return 'base';
  if (words.includes('ethereum') || words.includes('eth') || words.includes('ether') || words.includes('mainnet') || words.includes('erc20')) return 'ethereum';
  throw unsupported('unsupported_chain', `Chain "${String(raw).slice(0, 40)}" is not supported. Use one of: solana, ethereum (eth), base, sepolia.`);
}
const CHAIN_IDS_TEXT = 'solana, ethereum (1), base (8453), sepolia (11155111)';

export const EXPLORER: Record<Chain, string> = {
  solana: 'https://solscan.io/tx/', ethereum: 'https://etherscan.io/tx/', base: 'https://basescan.org/tx/', sepolia: 'https://sepolia.etherscan.io/tx/',
};
