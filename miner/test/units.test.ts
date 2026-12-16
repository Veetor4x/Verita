import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseChain } from '../src/chains.js';
import { isSolanaSignature, parseSolanaTx } from '../src/solana/tx.js';
import { parseMetadata } from '../src/solana/read.js';
import { b58encode } from '../src/solana/base58.js';

test('chain names are normalised', () => {
  for (const [input, want] of [['solana', 'solana'], ['SOL', 'solana'], ['Ethereum', 'ethereum'], ['eth', 'ethereum'], ['Ethereum Mainnet', 'ethereum'], ['mainnet', 'ethereum'], ['base', 'base'], ['Base Mainnet', 'base'],
    ['sepolia', 'sepolia'], ['Ethereum Sepolia', 'sepolia'], ['eth-sepolia', 'sepolia'], ['eip155:8453', 'base'], ['11155111', 'sepolia'], ['1', 'ethereum']] as const) assert.equal(parseChain(input), want, input);
  for (const empty of [undefined, null, '', ' ', 'auto']) assert.equal(parseChain(empty), null);
  assert.throws(() => parseChain('polygon'), /not supported/);
  assert.throws(() => parseChain('137'), /not supported/);
});

test('solana signature format', () => {
  assert.equal(isSolanaSignature(b58encode(Uint8Array.from({ length: 64 }, (_, i) => i + 1))), true);
  assert.equal(isSolanaSignature(b58encode(Uint8Array.from({ length: 32 }, (_, i) => i + 1))), false); // an address, not a signature
  assert.equal(isSolanaSignature('0x' + 'ab'.repeat(32)), false);
});

test('solana SOL transfer is read from a parsed transaction', () => {
  const tx = {
    slot: 123, blockTime: 1_700_000_000,
    transaction: { message: { accountKeys: [{ pubkey: 'PAYER' }, { pubkey: 'DEST' }], instructions: [{ program: 'system', programId: '1111', parsed: { type: 'transfer', info: { source: 'PAYER', destination: 'DEST', lamports: 2_500_000_000 } } }] } },
    meta: { err: null, fee: 5000, innerInstructions: [], postTokenBalances: [] },
  };
  const a = parseSolanaTx('sig', tx);
  assert.deepEqual([a.status, a.from, a.to, a.block_number, a.value_eth, a.value_native, a.symbol, a.kind], ['confirmed', 'PAYER', 'DEST', 123, 2.5, 2.5, 'SOL', 'sol_transfer']);
  assert.equal(parseSolanaTx('sig', { ...tx, meta: { ...tx.meta, err: { InstructionError: [0, 'x'] } } }).status, 'reverted');
});

test('metaplex metadata is parsed', () => {
  const s = (t: string) => { const b = Buffer.from(t); const l = Buffer.alloc(4); l.writeUInt32LE(b.length); return Buffer.concat([l, b]); };
  const data = Buffer.concat([Buffer.alloc(65), s('Cool Token'), s('COOL'), s('https://x')]);
  assert.deepEqual(parseMetadata(data.toString('base64')), { name: 'Cool Token', symbol: 'COOL' });
});

test('solana versioned transaction the RPC refuses gives a clean 422, never a 5xx', async () => {
  const { getTransaction } = await import('../src/solana/read.js');
  const { HttpError } = await import('../src/errors.js');
  const realFetch = globalThis.fetch;
  const seen: number[] = [];
  const answer = (failAll: boolean) => async (_u: any, init: any) => {
    const v = JSON.parse(init.body).params[1].maxSupportedTransactionVersion;
    seen.push(v);
    const err = { code: -32015, message: `Transaction version (1) is not supported by the requesting client. Please try the request again with the following configuration parameter: "maxSupportedTransactionVersion": ${v + 1}` };
    const body = failAll || v < 1 ? { jsonrpc: '2.0', id: 1, error: err } : { jsonrpc: '2.0', id: 1, result: { slot: 7 } };
    return new Response(JSON.stringify(body), { status: 200 });
  };
  try {
    globalThis.fetch = answer(true) as any;
    await assert.rejects(getTransaction('s'), (e: any) => e instanceof HttpError && e.status === 422 && e.code === 'unsupported_transaction_version');
    seen.length = 0;
    globalThis.fetch = answer(false) as any;           // version 0 refused, version 1 accepted: retried and answered
    assert.deepEqual(await getTransaction('s'), { slot: 7 });
    assert.ok(seen.includes(0) && seen.includes(1));
  } finally { globalThis.fetch = realFetch; }
});
