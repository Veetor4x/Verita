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
