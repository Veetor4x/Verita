// Test cases for the miner. Each case sends one request to a running miner and checks the answer.
// `verify` (optional) re-reads the same fact with a raw JSON-RPC call to an independent node, so we do not just trust ourselves.
import { b58encode } from '../src/solana/base58.js';
export type Res = { status: number; json: any };
export type Case = {
  id: string; intent: 'WALLET_BALANCE_CHECK_GENERAL' | 'ONCHAIN_TX_LOOKUP_GENERAL'; title: string;
  path: '/balance' | '/tx'; body: unknown; rawBody?: string;
  expectStatus: number;
  check: (r: Res) => string | null;           // null = ok, otherwise the reason it failed
  verify?: (r: Res) => Promise<string>;        // free text added to the report
};

// ---- independent reads (no miner code involved) ----
const URLS: Record<string, string> = { ethereum: 'https://ethereum-rpc.publicnode.com', base: 'https://base-rpc.publicnode.com', sepolia: 'https://ethereum-sepolia-rpc.publicnode.com', solana: 'https://solana-rpc.publicnode.com' };
async function raw(chain: string, method: string, params: unknown[]) {
  const res = await fetch(URLS[chain], { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(10_000), body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
  const j: any = await res.json(); if (j.error) throw new Error(j.error.message); return j.result;
}
const eth = (hex: string, dec = 18) => Number(BigInt(hex)) / 10 ** dec;
const close = (a: number, b: number) => Math.abs(a - b) <= Math.max(1e-6, Math.abs(b) * 0.01);
const ok = (r: Res, ...keys: string[]) => (r.status !== 200 ? `status ${r.status}` : keys.find((k) => r.json?.[k] === undefined) ? `missing field ${keys.find((k) => r.json?.[k] === undefined)}` : null);

async function verifyEvmBalance(r: Res, token?: string) {
  const { chain, address, balance } = r.json;
  const v = token
    ? eth(await raw(chain, 'eth_call', [{ to: token, data: '0x70a08231' + address.slice(2).toLowerCase().padStart(64, '0') }, 'latest']), 6)
    : eth(await raw(chain, 'eth_getBalance', [address, 'latest']));
  return `independent ${token ? 'balanceOf' : 'eth_getBalance'} = ${v} → ${close(balance, v) ? 'MATCH' : 'DIFFERENT'}`;
}
async function verifySolBalance(r: Res) {
  const v = (await raw('solana', 'getBalance', [r.json.address, { commitment: 'confirmed' }])).value / 1e9;
  return `independent getBalance = ${v} → ${close(r.json.balance, v) ? 'MATCH' : 'DIFFERENT'}`;
}
async function verifySolToken(r: Res) {
  const x = await raw('solana', 'getTokenAccountsByOwner', [r.json.address, { mint: r.json.token_address }, { encoding: 'jsonParsed' }]);
  const v = x.value.reduce((s: number, a: any) => s + Number(a.account.data.parsed.info.tokenAmount.uiAmountString), 0);
  return `independent getTokenAccountsByOwner = ${v} → ${close(r.json.balance, v) ? 'MATCH' : 'DIFFERENT'}`;
}
async function verifyEvmTx(r: Res) {
  const { chain, tx_hash } = r.json;
  const [tx, rc] = await Promise.all([raw(chain, 'eth_getTransactionByHash', [tx_hash]), raw(chain, 'eth_getTransactionReceipt', [tx_hash])]);
  const same = tx.from.toLowerCase() === String(r.json.from).toLowerCase() && Number(BigInt(rc.blockNumber)) === r.json.block_number && close(eth(tx.value), r.json.value_eth) && (rc.status === '0x1') === (r.json.status === 'confirmed');
  return `independent eth_getTransactionByHash/Receipt: from ${tx.from}, block ${Number(BigInt(rc.blockNumber))}, value ${eth(tx.value)}, receipt status ${rc.status} → ${same ? 'MATCH' : 'DIFFERENT'}`;
}
async function verifySolTx(r: Res) {
  const t = await raw('solana', 'getTransaction', [r.json.tx_hash, { encoding: 'json', maxSupportedTransactionVersion: 0 }]);
  const same = t.slot === r.json.block_number && t.transaction.message.accountKeys[0] === r.json.from && (t.meta.err === null) === (r.json.status === 'confirmed');
  return `independent getTransaction: fee payer ${t.transaction.message.accountKeys[0]}, slot ${t.slot}, err ${JSON.stringify(t.meta.err)} → ${same ? 'MATCH' : 'DIFFERENT'}`;
}

// ---- fixtures (real, public, on-chain) ----
const VITALIK = 'vitalik.eth';
const COINBASE_SOL = 'H8sMJSCQxfKiFTCfDR3DUMLPwcRbM61LGFJ8N4dK3WjS';   // busy exchange wallet: holds SOL and tokens
const BINANCE_SOL = '9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM';
const TELEGRAPH_DIAMOND = '0x72a70e949362670Bf8bceAd24eFC5b8f950aa08b'; // Telegraph contract on Sepolia: holds miner bonds in test USDC
const SEPOLIA_USDC = '0xcc194e1a843B658526D0D5C431f670028582Ae17';
const BASE_BRIDGE = '0x4200000000000000000000000000000000000016';
const ETH_TX = '0x24939aea5527978b101b5247f4e221e0d2531ec3da41414e4fb1c511959103db';       // a contract call (value 0) in block 26638220
const ETH_REVERTED = '0x7892290dfa5239976d78b0405beefaf0d2247a1ae43a41ea1a7994ab2f313cfb'; // a reverted mainnet tx
const BASE_TX = '0xe4c1e5492f35aa32e825eee0ef53e812eaa2f310abb0559268e44fe842cfe403';
const SEPOLIA_TX = '0x98b9bd84b18c825f798b836e65f66195763878a3f42c285a31c2ccebaa68fcaf';
const SEPOLIA_CREATE = '0x11741d58ba1285ee59310bd49171295e220f09da4c4c295e1d74480802f3ee2d'; // contract creation (no "to")
const SOL_TRANSFER = 'aAwghoGpqFEENnvpFEdco5XRPEjqX3uERnYupHycYuzZXpgE2jcN4ArUrFPV8ygoGErmEfrBuqu8a388TYJzkam';
const SOL_TOKEN = '3ZpDZWmsEmnUZV2r5EYEiTfuZCnsngjStWHaWngFcyMkDo6Lz5FJuRK91NEP5huLTMtGWZaWPquxMTcDkfbZmVE5';
const SOL_FAILED = '3hAwEWKLY84iwe2nrZWHZkLuSzq2rDf3UcZKBEXnkWdH6VeFwt36jAsZRtNMh8mmxPExAdFB6q2wF76HRGzhjig6';
const NOPE_EVM = '0x' + 'ab'.repeat(32);
const NOPE_SOL = b58encode(Uint8Array.from({ length: 64 }, (_, i) => (i * 37 + 11) % 256)); // 64 bytes: a well-formed signature that nobody ever signed

const err = (code: string) => (r: Res) => (r.json?.error === code ? null : `expected error "${code}", got ${JSON.stringify(r.json).slice(0, 120)}`);

export const CASES: Case[] = [
  // ===== WALLET_BALANCE_CHECK_GENERAL =====
  { id: 'B1', intent: 'WALLET_BALANCE_CHECK_GENERAL', title: 'Docs example: balance of vitalik.eth on ethereum', path: '/balance', body: { address: VITALIK, chain: 'ethereum' }, expectStatus: 200,
    check: (r) => ok(r, 'balance', 'token_symbol', 'as_of') ?? (r.json.token_symbol !== 'ETH' ? 'symbol not ETH' : r.json.address !== '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045' ? 'ENS resolved to wrong address' : null), verify: verifyEvmBalance },
  { id: 'B2', intent: 'WALLET_BALANCE_CHECK_GENERAL', title: 'ENS + ERC-20 by symbol, chain written "Ethereum Mainnet"', path: '/balance', body: { address: VITALIK, chain: 'Ethereum Mainnet', token: 'USDC' }, expectStatus: 200,
    check: (r) => ok(r, 'balance') ?? (r.json.token_symbol !== 'USDC' ? 'symbol not USDC' : null), verify: (r) => verifyEvmBalance(r, r.json.token_address) },
  { id: 'B3', intent: 'WALLET_BALANCE_CHECK_GENERAL', title: 'Chain alias "eth", lower-case 0x address, token = native word', path: '/balance', body: { address: '0xd8da6bf26964af9d7eed9e03e53415d37aa96045', chain: 'eth', token: 'ETH' }, expectStatus: 200,
    check: (r) => ok(r, 'balance') ?? (r.json.chain !== 'ethereum' ? 'chain not normalised' : null), verify: verifyEvmBalance },
  { id: 'B4', intent: 'WALLET_BALANCE_CHECK_GENERAL', title: 'Solana native SOL balance', path: '/balance', body: { address: COINBASE_SOL, chain: 'solana' }, expectStatus: 200,
    check: (r) => ok(r, 'balance') ?? (r.json.token_symbol !== 'SOL' ? 'symbol not SOL' : null), verify: verifySolBalance },
  { id: 'B5', intent: 'WALLET_BALANCE_CHECK_GENERAL', title: 'Solana SPL token by symbol (USDC)', path: '/balance', body: { address: COINBASE_SOL, chain: 'Solana', token: 'USDC' }, expectStatus: 200,
    check: (r) => ok(r, 'balance') ?? (r.json.token_symbol !== 'USDC' ? 'symbol not USDC' : null), verify: verifySolToken },
  { id: 'B6', intent: 'WALLET_BALANCE_CHECK_GENERAL', title: 'Solana SPL token by mint address (USDT)', path: '/balance', body: { address: BINANCE_SOL, chain: 'sol', token: 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB' }, expectStatus: 200,
    check: (r) => ok(r, 'balance') ?? (r.json.token_symbol !== 'USDT' ? 'symbol not USDT' : null), verify: verifySolToken },
  { id: 'B7', intent: 'WALLET_BALANCE_CHECK_GENERAL', title: 'Solana: chain missing, address is base58 → Solana detected', path: '/balance', body: { address: BINANCE_SOL }, expectStatus: 200,
    check: (r) => ok(r, 'balance') ?? (r.json.chain !== 'solana' ? 'chain not solana' : null), verify: verifySolBalance },
  { id: 'B8', intent: 'WALLET_BALANCE_CHECK_GENERAL', title: 'Base native ETH', path: '/balance', body: { address: BASE_BRIDGE, chain: 'base' }, expectStatus: 200,
    check: (r) => ok(r, 'balance') ?? (r.json.chain !== 'base' ? 'chain not base' : null), verify: verifyEvmBalance },
  { id: 'B9', intent: 'WALLET_BALANCE_CHECK_GENERAL', title: 'Base ERC-20 by symbol (USDC)', path: '/balance', body: { address: BASE_BRIDGE, chain: 'base', token: 'USDC' }, expectStatus: 200,
    check: (r) => ok(r, 'balance') ?? (r.json.token_symbol !== 'USDC' ? 'symbol not USDC' : null), verify: (r) => verifyEvmBalance(r, r.json.token_address) },
  { id: 'B10', intent: 'WALLET_BALANCE_CHECK_GENERAL', title: 'Sepolia native ETH ("Ethereum Sepolia")', path: '/balance', body: { address: TELEGRAPH_DIAMOND, chain: 'Ethereum Sepolia' }, expectStatus: 200,
    check: (r) => ok(r, 'balance') ?? (r.json.chain !== 'sepolia' ? 'chain not sepolia' : null), verify: verifyEvmBalance },
  { id: 'B11', intent: 'WALLET_BALANCE_CHECK_GENERAL', title: 'Sepolia test USDC by contract address (Telegraph bond pool)', path: '/balance', body: { address: TELEGRAPH_DIAMOND, chain: 'sepolia', token: SEPOLIA_USDC }, expectStatus: 200,
    check: (r) => ok(r, 'balance') ?? (!(r.json.balance > 0) ? 'expected a positive USDC balance' : null), verify: (r) => verifyEvmBalance(r, SEPOLIA_USDC) },
  { id: 'B12', intent: 'WALLET_BALANCE_CHECK_GENERAL', title: 'Failure: not an address', path: '/balance', body: { address: 'not-an-address', chain: 'ethereum' }, expectStatus: 400, check: err('invalid_address') },
  { id: 'B13', intent: 'WALLET_BALANCE_CHECK_GENERAL', title: 'Failure: Solana address on an EVM chain', path: '/balance', body: { address: COINBASE_SOL, chain: 'base' }, expectStatus: 400, check: err('invalid_address') },
  { id: 'B14', intent: 'WALLET_BALANCE_CHECK_GENERAL', title: 'Failure: unsupported chain (avalanche)', path: '/balance', body: { address: TELEGRAPH_DIAMOND, chain: 'avalanche' }, expectStatus: 422, check: err('unsupported_chain') },
  { id: 'B15', intent: 'WALLET_BALANCE_CHECK_GENERAL', title: 'Failure: unknown token symbol', path: '/balance', body: { address: COINBASE_SOL, chain: 'solana', token: 'NOTATOKEN' }, expectStatus: 422, check: err('unknown_token') },
  { id: 'B16', intent: 'WALLET_BALANCE_CHECK_GENERAL', title: 'Failure: ENS name that does not exist', path: '/balance', body: { address: 'zzz-this-name-does-not-exist-91827.eth', chain: 'ethereum' }, expectStatus: 422, check: err('ens_not_found') },
  { id: 'B17', intent: 'WALLET_BALANCE_CHECK_GENERAL', title: 'Failure: token address that is not a token (a wallet)', path: '/balance', body: { address: TELEGRAPH_DIAMOND, chain: 'ethereum', token: '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045' }, expectStatus: 422, check: err('not_a_token') },
  { id: 'B18', intent: 'WALLET_BALANCE_CHECK_GENERAL', title: 'Failure: address missing', path: '/balance', body: { chain: 'solana' }, expectStatus: 400, check: err('missing_field') },
  { id: 'B19', intent: 'WALLET_BALANCE_CHECK_GENERAL', title: 'Failure: body is not valid JSON', path: '/balance', body: null, rawBody: '{"address": ', expectStatus: 400, check: err('invalid_request') },

  // ===== ONCHAIN_TX_LOOKUP_GENERAL =====
  { id: 'T1', intent: 'ONCHAIN_TX_LOOKUP_GENERAL', title: 'Ethereum: contract call with value 0 (block 26638220)', path: '/tx', body: { tx_hash: ETH_TX, chain: 'ethereum' }, expectStatus: 200,
    check: (r) => ok(r, 'status', 'from', 'to', 'block_number', 'value_eth') ?? (r.json.status !== 'confirmed' || r.json.block_number !== 26638220 || r.json.value_eth !== 0 ? 'wrong status/block/value' : null), verify: verifyEvmTx },
  { id: 'T2', intent: 'ONCHAIN_TX_LOOKUP_GENERAL', title: 'Ethereum: recent transfer with value', path: '/tx', body: { tx_hash: '0x42d10cd6564aa148df29b0d073cbff588de0d2a6e37dc8dea252b3c6d2accad2', chain: 'eth' }, expectStatus: 200,
    check: (r) => ok(r, 'status') ?? (r.json.value_eth !== 0.01 ? `value_eth ${r.json.value_eth}, expected 0.01` : null), verify: verifyEvmTx },
  { id: 'T3', intent: 'ONCHAIN_TX_LOOKUP_GENERAL', title: 'Ethereum: reverted transaction', path: '/tx', body: { tx_hash: ETH_REVERTED, chain: 'ethereum' }, expectStatus: 200,
    check: (r) => ok(r, 'status') ?? (r.json.status !== 'reverted' ? `status ${r.json.status}, expected reverted` : null), verify: verifyEvmTx },
  { id: 'T4', intent: 'ONCHAIN_TX_LOOKUP_GENERAL', title: 'Base transaction', path: '/tx', body: { tx_hash: BASE_TX, chain: 'base' }, expectStatus: 200,
    check: (r) => ok(r, 'status', 'block_number') ?? (r.json.chain !== 'base' ? 'chain not base' : null), verify: verifyEvmTx },
  { id: 'T5', intent: 'ONCHAIN_TX_LOOKUP_GENERAL', title: 'Sepolia transaction ("Ethereum Sepolia")', path: '/tx', body: { tx_hash: SEPOLIA_TX, chain: 'Ethereum Sepolia' }, expectStatus: 200,
    check: (r) => ok(r, 'status') ?? (r.json.chain !== 'sepolia' ? 'chain not sepolia' : null), verify: verifyEvmTx },
  { id: 'T6', intent: 'ONCHAIN_TX_LOOKUP_GENERAL', title: 'Sepolia contract creation: "to" is the new contract', path: '/tx', body: { tx_hash: SEPOLIA_CREATE, chain: 'sepolia' }, expectStatus: 200,
    check: (r) => ok(r, 'status') ?? (!r.json.to ? 'to is empty' : null), verify: async (r) => `to = ${r.json.to} (receipt.contractAddress: ${(await raw('sepolia', 'eth_getTransactionReceipt', [SEPOLIA_CREATE])).contractAddress})` },
  { id: 'T7', intent: 'ONCHAIN_TX_LOOKUP_GENERAL', title: 'Solana: SOL transfer (value in value_eth, plus value_native + symbol)', path: '/tx', body: { tx_hash: SOL_TRANSFER, chain: 'solana' }, expectStatus: 200,
    check: (r) => ok(r, 'status', 'value_native', 'symbol') ?? (r.json.symbol !== 'SOL' || !(r.json.value_eth > 0) || r.json.value_eth !== r.json.value_native ? 'SOL value fields wrong' : null), verify: verifySolTx },
  { id: 'T8', intent: 'ONCHAIN_TX_LOOKUP_GENERAL', title: 'Solana: SPL token transfer', path: '/tx', body: { tx_hash: SOL_TOKEN, chain: 'Solana' }, expectStatus: 200,
    check: (r) => ok(r, 'status', 'to') ?? (r.json.kind !== 'token_transfer' ? `kind ${r.json.kind}` : null), verify: verifySolTx },
  { id: 'T9', intent: 'ONCHAIN_TX_LOOKUP_GENERAL', title: 'Solana: failed transaction → reverted', path: '/tx', body: { tx_hash: SOL_FAILED, chain: 'solana' }, expectStatus: 200,
    check: (r) => ok(r, 'status') ?? (r.json.status !== 'reverted' ? `status ${r.json.status}` : null), verify: verifySolTx },
  { id: 'T10', intent: 'ONCHAIN_TX_LOOKUP_GENERAL', title: 'Chain missing, base58 signature → Solana detected', path: '/tx', body: { tx_hash: SOL_TRANSFER }, expectStatus: 200,
    check: (r) => ok(r, 'status') ?? (r.json.chain !== 'solana' ? 'chain not solana' : null), verify: verifySolTx },
  { id: 'T11', intent: 'ONCHAIN_TX_LOOKUP_GENERAL', title: 'Chain missing, 0x hash → searched on ethereum, base and sepolia', path: '/tx', body: { tx_hash: BASE_TX }, expectStatus: 200,
    check: (r) => ok(r, 'status') ?? (r.json.chain !== 'base' ? `detected ${r.json.chain}, expected base` : null), verify: verifyEvmTx },
  { id: 'T12', intent: 'ONCHAIN_TX_LOOKUP_GENERAL', title: 'Chain left empty ("") and Sepolia hash', path: '/tx', body: { tx_hash: SEPOLIA_TX, chain: '' }, expectStatus: 200,
    check: (r) => ok(r, 'status') ?? (r.json.chain !== 'sepolia' ? `detected ${r.json.chain}` : null), verify: verifyEvmTx },
  { id: 'T13', intent: 'ONCHAIN_TX_LOOKUP_GENERAL', title: 'Valid-looking EVM hash that does not exist → status not_found (200)', path: '/tx', body: { tx_hash: NOPE_EVM, chain: 'ethereum' }, expectStatus: 200,
    check: (r) => (r.json?.status === 'not_found' ? null : `status ${r.json?.status}`) },
  { id: 'T14', intent: 'ONCHAIN_TX_LOOKUP_GENERAL', title: 'Valid-looking Solana signature that does not exist → not_found (200)', path: '/tx', body: { tx_hash: NOPE_SOL, chain: 'solana' }, expectStatus: 200,
    check: (r) => (r.json?.status === 'not_found' ? null : `status ${r.json?.status}`) },
  { id: 'T15', intent: 'ONCHAIN_TX_LOOKUP_GENERAL', title: 'Failure: malformed hash', path: '/tx', body: { tx_hash: '0x1234', chain: 'ethereum' }, expectStatus: 400, check: err('invalid_tx_hash') },
  { id: 'T16', intent: 'ONCHAIN_TX_LOOKUP_GENERAL', title: 'Wrong chain (ethereum) for a Solana signature → the format wins, Solana answers', path: '/tx', body: { tx_hash: SOL_TRANSFER, chain: 'ethereum' }, expectStatus: 200,
    check: (r) => ok(r, 'status') ?? (r.json.chain !== 'solana' ? `chain ${r.json.chain}` : r.json.status !== 'confirmed' ? `status ${r.json.status}` : null), verify: verifySolTx },
  { id: 'T17', intent: 'ONCHAIN_TX_LOOKUP_GENERAL', title: 'Unknown chain name (bitcoin) for a real Ethereum hash → searched on all chains, found on ethereum', path: '/tx', body: { tx_hash: ETH_TX, chain: 'bitcoin' }, expectStatus: 200,
    check: (r) => ok(r, 'status') ?? (r.json.chain !== 'ethereum' ? `chain ${r.json.chain}` : null), verify: verifyEvmTx },
  { id: 'T19', intent: 'ONCHAIN_TX_LOOKUP_GENERAL', title: 'Wrong chain asked (ethereum) for a Base hash → found on base, answer says so', path: '/tx', body: { tx_hash: BASE_TX, chain: 'ethereum' }, expectStatus: 200,
    check: (r) => ok(r, 'status', 'summary') ?? (r.json.chain !== 'base' ? `chain ${r.json.chain}` : r.json.asked_chain !== 'ethereum' ? 'asked_chain missing' : null), verify: verifyEvmTx },
  { id: 'T18', intent: 'ONCHAIN_TX_LOOKUP_GENERAL', title: 'Failure: tx_hash missing', path: '/tx', body: { chain: 'ethereum' }, expectStatus: 400, check: err('missing_field') },
];
