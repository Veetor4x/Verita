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
  assert.throws(() => parseChain('avalanche'), /not supported/);
  assert.throws(() => parseChain('43114'), /not supported/);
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

test('chain names: new chains, ids and testnet look-alikes', async () => {
  const { parseChain } = await import('../src/chains.js');
  for (const [i, w] of [['Arbitrum One', 'arbitrum'], ['arb', 'arbitrum'], ['42161', 'arbitrum'], ['OP Mainnet', 'optimism'], ['optimism', 'optimism'], ['10', 'optimism'], ['Polygon', 'polygon'], ['matic', 'polygon'], ['137', 'polygon'],
    ['BNB Chain', 'bsc'], ['bsc', 'bsc'], ['56', 'bsc'], ['Base Mainnet', 'base'], ['eth-sepolia', 'sepolia'], ['Ethereum', 'ethereum']] as const) assert.equal(parseChain(i), w, i);
  for (const t of ['Arbitrum Sepolia', 'Base Sepolia', 'polygon amoy', 'avalanche', '43114']) assert.throws(() => parseChain(t), /not supported|testnet/, t);
});

test('tx lookup: the hash format decides, a wrong or unknown chain is never an error, answer carries a summary', async () => {
  const { lookupTx } = await import('../src/tx.js');
  const realFetch = globalThis.fetch;
  const hash = '0x' + 'ab'.repeat(32);
  const from = '0x' + '11'.repeat(20), to = '0x' + '22'.repeat(20);
  // Fake JSON-RPC: only the transaction on "arbitrum" exists.
  globalThis.fetch = (async (url: any, init: any) => {
    const reqs = JSON.parse(init.body); const one = Array.isArray(reqs) ? reqs : [reqs];
    const out = one.map((r: any) => {
      const onArb = String(url).includes('arb') && r.params[0] === hash;
      if (r.method === 'eth_getTransactionByHash') return { jsonrpc: '2.0', id: r.id, result: onArb ? { hash, from, to, value: '0xde0b6b3a7640000', blockNumber: '0x10', blockHash: '0x' + '00'.repeat(32), transactionIndex: '0x0', nonce: '0x0', gas: '0x5208', input: '0x', type: '0x0', v: '0x1b', r: '0x1', s: '0x1', gasPrice: '0x1' } : null };
      if (r.method === 'eth_getTransactionReceipt') return { jsonrpc: '2.0', id: r.id, result: onArb ? { transactionHash: hash, blockNumber: '0x10', blockHash: '0x' + '00'.repeat(32), status: '0x1', from, to, gasUsed: '0x5208', cumulativeGasUsed: '0x5208', logs: [], logsBloom: '0x' + '00'.repeat(256), transactionIndex: '0x0', effectiveGasPrice: '0x1', type: '0x0', contractAddress: null } : null };
      return { jsonrpc: '2.0', id: r.id, error: { code: -32601, message: 'x' } };
    });
    return new Response(JSON.stringify(Array.isArray(reqs) ? out : out[0]), { status: 200 });
  }) as any;
  try {
    for (const asked of ['ethereum', 'solana', 'avalanche', '', undefined]) {
      const a = await lookupTx(hash, asked);
      assert.equal(a.status, 'confirmed', String(asked)); assert.equal(a.chain, 'arbitrum'); assert.equal(a.block_number, 16); assert.equal(a.value_eth, 1);
      assert.match(String(a.summary), /succeeded in block 16\. From 0x1111.* to 0x2222.* Value: 1 ETH/);
    }
    const nf = await lookupTx('0x' + 'cd'.repeat(32), 'ethereum');   // exists nowhere
    assert.equal(nf.status, 'not_found'); assert.match(String(nf.summary), /not found/);
  } finally { globalThis.fetch = realFetch; }
});

test('tx lookup: a node that dropped old history does not turn a real transaction into "not found"', async () => {
  const { lookupTx } = await import('../src/tx.js');
  const { RPCS } = await import('../src/evm.js');
  const realFetch = globalThis.fetch;
  const hash = '0x' + 'ab'.repeat(32), from = '0x' + '11'.repeat(20), to = '0x' + '22'.repeat(20);
  // Every node answers null, except the second Ethereum node, which still has the old block.
  let limited = 1; // and it is busy the first time
  globalThis.fetch = (async (url: any, init: any) => {
    if (String(url).startsWith(RPCS.ethereum[1]) && limited-- > 0) return new Response('{"error":{"message":"too many requests"}}', { status: 429 });
    const r = JSON.parse(init.body); const has = String(url).startsWith(RPCS.ethereum[1]) && r.params[0] === hash;
    const result = !has ? null
      : r.method === 'eth_getTransactionByHash' ? { hash, from, to, value: '0x7a69', blockNumber: '0xb443', blockHash: '0x' + '00'.repeat(32), transactionIndex: '0x0', nonce: '0x0', gas: '0x5208', input: '0x', type: '0x0', v: '0x1b', r: '0x1', s: '0x1', gasPrice: '0x1' }
      : { status: '0x1', gasUsed: '0x5208', effectiveGasPrice: '0x1', blockNumber: '0xb443', from, to };
    return new Response(JSON.stringify({ jsonrpc: '2.0', id: r.id, result }), { status: 200 });
  }) as any;
  try {
    const a = await lookupTx(hash, 'ethereum');
    assert.deepEqual([a.status, a.block_number, a.from, a.to, a.gas_used], ['confirmed', 46147, from, to, 21000]);
    assert.match(String(a.summary), /Value: 0\.000000000000031337 ETH/); // never 3.1337e-14
    assert.equal((await lookupTx('0x' + 'cd'.repeat(32), 'ethereum')).status, 'not_found'); // no node has it
  } finally { globalThis.fetch = realFetch; }
});

test('tx answer: a failed transaction never says that value moved', async () => {
  const { summarize } = await import('../src/tx.js');
  const { parseSolanaTx } = await import('../src/solana/tx.js');
  const evm = { tx_hash: '0xab', chain: 'ethereum' as const, status: 'reverted' as const, from: '0x1', to: '0x2', block_number: 5, value_eth: 0.5, symbol: 'ETH' };
  assert.match(summarize(evm), /FAILED \(reverted\) in block 5\..*No value moved, because the transaction failed \(it asked to send 0\.5 ETH\)/);
  const tx = (err: unknown) => ({ slot: 7, meta: { err, fee: 5000 }, transaction: { message: { accountKeys: [{ pubkey: 'Payer' }, { pubkey: 'Friend' }],
    instructions: [{ program: 'system', programId: '11111111111111111111111111111111', parsed: { type: 'transfer', info: { source: 'Payer', destination: 'Friend', lamports: 1e9 } } }] } } });
  const ok = parseSolanaTx('sig', tx(null)), bad = parseSolanaTx('sig', tx({ InstructionError: [0, { Custom: 1 }] }));
  assert.deepEqual([ok.status, ok.to, ok.value_eth], ['confirmed', 'Friend', 1]);
  assert.deepEqual([bad.status, bad.to, bad.value_eth, bad.token_transfers], ['reverted', '11111111111111111111111111111111', 0, undefined]);
});

test('solana: a finished transaction is never called pending because the node with old history was busy', async () => {
  const { lookupTx } = await import('../src/tx.js');
  const realFetch = globalThis.fetch;
  const sig = '5uzeCfo9SJjvS7htrSCJZeoFucMfZtJHySJEgCZdp37tz3WqCzL8DLu5hEzUEZiPWxcXo9KffaA5WXGDRm3FBhb7';
  const full = { slot: 7, meta: { err: null, fee: 5000 }, transaction: { message: { accountKeys: [{ pubkey: 'Payer' }], instructions: [{ program: 'system', programId: '1', parsed: { type: 'transfer', info: { source: 'Payer', destination: 'Friend', lamports: 2e9 } } }] } } };
  const run = async (busyFor: number, status: object | null) => {
    let asked = 0; // the main node answers 429 to its first `busyFor` getTransaction calls; the other node has dropped the data
    globalThis.fetch = (async (url: any, init: any) => {
      const r = JSON.parse(init.body); const main = String(url).includes('mainnet-beta');
      if (r.method === 'getSignatureStatuses') return new Response(JSON.stringify({ result: { value: [status] } }));
      if (main && asked++ < busyFor) return new Response('', { status: 429 });
      return new Response(JSON.stringify({ result: main ? full : null }));
    }) as any;
    try { return await lookupTx(sig, 'solana'); } finally { globalThis.fetch = realFetch; }
  };
  const done = { slot: 7, err: null, confirmationStatus: 'finalized' };
  const retried = await run(1, done); assert.deepEqual([retried.status, retried.to, retried.value_eth], ['confirmed', 'Friend', 2]);
  const partial = await run(99, done); assert.deepEqual([partial.status, partial.block_number, partial.from], ['confirmed', 7, null]);
  assert.equal((await run(99, { ...done, err: { x: 1 } })).status, 'reverted');
  assert.equal((await run(99, { ...done, confirmationStatus: 'processed' })).status, 'pending');
  assert.equal((await run(99, null)).status, 'not_found');
});
