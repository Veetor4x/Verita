// Ethereum, Base and Sepolia through free public RPCs (viem). Each chain tries several endpoints in order.
import { createPublicClient, fallback, http, type PublicClient } from 'viem';
import { mainnet, base, sepolia, arbitrum, optimism, polygon, bsc } from 'viem/chains';
import type { Chain } from './chains.js';

const list = (env: string | undefined, defaults: string[]) => [...(env ? env.split(',').map((s) => s.trim()).filter(Boolean) : []), ...defaults];

export const RPCS: Record<Exclude<Chain, 'solana'>, string[]> = {
  ethereum: list(process.env.ETHEREUM_RPC_URL, ['https://ethereum-rpc.publicnode.com', 'https://eth.drpc.org', 'https://eth.llamarpc.com', 'https://cloudflare-eth.com']),
  base: list(process.env.BASE_RPC_URL, ['https://base-rpc.publicnode.com', 'https://mainnet.base.org', 'https://base.llamarpc.com']),
  sepolia: list(process.env.SEPOLIA_RPC_URL, ['https://ethereum-sepolia-rpc.publicnode.com', 'https://sepolia.drpc.org']),
  arbitrum: list(process.env.ARBITRUM_RPC_URL, ['https://arb1.arbitrum.io/rpc', 'https://arbitrum-one-rpc.publicnode.com']),
  optimism: list(process.env.OPTIMISM_RPC_URL, ['https://mainnet.optimism.io', 'https://optimism-rpc.publicnode.com']),
  polygon: list(process.env.POLYGON_RPC_URL, ['https://polygon.drpc.org', 'https://1rpc.io/matic', 'https://polygon-bor-rpc.publicnode.com', 'https://polygon-rpc.com']),
  bsc: list(process.env.BSC_RPC_URL, ['https://bsc-rpc.publicnode.com', 'https://bsc-dataseed.binance.org']),
};
const VIEM_CHAIN = { ethereum: mainnet, base, sepolia, arbitrum, optimism, polygon, bsc } as const;

const clients = new Map<string, PublicClient>();
export function evmClient(chain: Exclude<Chain, 'solana'>): PublicClient {
  let c = clients.get(chain);
  if (!c) {
    // 3.5s per endpoint, no retries inside an endpoint: the next endpoint is the retry.
    c = createPublicClient({ chain: VIEM_CHAIN[chain], transport: fallback(RPCS[chain].map((u) => http(u, { timeout: 3_500, retryCount: 0 })), { retryCount: 0 }) }) as PublicClient;
    clients.set(chain, c);
  }
  return c;
}

/** Well-known tokens by symbol. The contract's own symbol() is read on-chain and reported, so a wrong entry here would show up in the answer. */
export const TOKENS: Record<Exclude<Chain, 'solana'>, Record<string, string>> = {
  ethereum: {
    USDC: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48', USDT: '0xdAC17F958D2ee523a2206206994597C13D831ec7', DAI: '0x6B175474E89094C44Da98b954EedeAC495271d0F',
    WETH: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2', WBTC: '0x2260FAC5E5542a773Aa44fBCfeDf7C193bc2C599', LINK: '0x514910771AF9Ca656af840dff83E8264EcF986CA',
    UNI: '0x1f9840a85d5aF5bf1D1762F925BDADdC4201F984', STETH: '0xae7ab96520DE3A18E5e111B5EaAb095312D7fE84',
  },
  base: {
    USDC: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913', WETH: '0x4200000000000000000000000000000000000006', DAI: '0x50c5725949A6F0c72E6C4a641F24049A917DB0Cb',
    USDBC: '0xd9aAEc86B65D86f6A7B5B1b0c42FFA531710b6CA', CBBTC: '0xcbB7C0000aB88B473b1f5aFd9ef808440eed33Bf', CBETH: '0x2Ae3F1Ec7F1F5012CFEab0185bfc7aa3cf0DEc22',
  },
  sepolia: {
    USDC: '0xcc194e1a843B658526D0D5C431f670028582Ae17', // Telegraph test USDC
    CIRCLEUSDC: '0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238', WETH: '0xfFf9976782d46CC05630D1f6eBAb18b2324d6B14',
  },
  arbitrum: { DAI: '0xDA10009cBd5D07dd0CeCc66161FC93D7c9000da1', LINK: '0xf97f4df75117a78c1A5a0DBb814Af92458539FB4', WBTC: '0x2f2a2543B76A4166549F7aaB2e75Bef0aefC5B0f', USDC: '0xaf88d065e77c8cC2239327C5EDb3A432268e5831', USDT: '0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9', WETH: '0x82aF49447D8a07e3bd95BD0d56f35241523fBab1' },
  optimism: { DAI: '0xDA10009cBd5D07dd0CeCc66161FC93D7c9000da1', LINK: '0x350a791Bfc2C21F9Ed5d10980Dad2e2638ffa7f6', WBTC: '0x68f180fcCe6836688e9084f035309E29Bf0A2095', USDC: '0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85', USDT: '0x94b008aA00579c1307B0EF2c499aD98a8ce58e58', WETH: '0x4200000000000000000000000000000000000006' },
  polygon: { DAI: '0x8f3Cf7ad23Cd3CaDbD9735AFf958023239c6A063', LINK: '0xb0897686c545045aFc77CF20eC7A532E3120E0F1', WBTC: '0x1BFD67037B42Cf73acF2047067bd4F2C47D9BfD6', USDC: '0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359', USDT: '0xc2132D05D31c914a87C6611C10748AEb04B58e8F', WETH: '0x7ceB23fD6bC0adD59E62ac25578270cFf1b9f619' },
  bsc: { USDC: '0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d', USDT: '0x55d398326f99059fF775485246999027B3197955', WBNB: '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c' },
};
