// Well-known Solana tokens (symbol -> mint). Copied from the Verità Wallet X-ray (backend/src/solana/known.ts), trimmed to what the miner needs.
export type KnownToken = { mint: string; symbol: string; name: string };

export const SOL_MINT = 'So11111111111111111111111111111111111111112'; // wrapped SOL

export const KNOWN_TOKENS: KnownToken[] = [
  { mint: SOL_MINT, symbol: 'WSOL', name: 'Wrapped SOL' },
  { mint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', symbol: 'USDC', name: 'USD Coin' },
  { mint: 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB', symbol: 'USDT', name: 'Tether USD' },
  { mint: 'mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So', symbol: 'MSOL', name: 'Marinade staked SOL' },
  { mint: 'J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn', symbol: 'JITOSOL', name: 'Jito Staked SOL' },
  { mint: 'bSo13r4TkiE4KumL71LsHTPpL2euBYLFx6h9HP3piy1', symbol: 'BSOL', name: 'BlazeStake Staked SOL' },
  { mint: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263', symbol: 'BONK', name: 'Bonk' },
  { mint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN', symbol: 'JUP', name: 'Jupiter' },
  { mint: 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm', symbol: 'WIF', name: 'dogwifhat' },
  { mint: '4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R', symbol: 'RAY', name: 'Raydium' },
  { mint: 'orcaEKTdK7LKz57vaAYr9QeNsVEPfiu6QeMU1kektZE', symbol: 'ORCA', name: 'Orca' },
  { mint: 'HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3', symbol: 'PYTH', name: 'Pyth Network' },
  { mint: 'jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL', symbol: 'JTO', name: 'Jito' },
];

const byMint = new Map(KNOWN_TOKENS.map((t) => [t.mint, t]));
export const knownByMint = (mint: string) => byMint.get(mint);

/** Letters and digits only, upper-case: "usdc" and "USDC." both become "USDC". */
export const normName = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');
const bySymbol = new Map(KNOWN_TOKENS.map((t) => [normName(t.symbol), t]));
export const knownBySymbol = (symbol: string) => bySymbol.get(normName(symbol));
