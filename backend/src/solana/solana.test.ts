import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isSolanaAddress, metadataAddress, b58decode, b58encode } from './base58.js';
import { impersonates } from './known.js';
import {
  approvalsFinding, concentrationFinding, detectSweeps, sweepsFinding, tokensFinding, topFindings, type Holding, type TxFacts,
} from './findings.js';
import { parseMetadata, parseTokenAccount, txFacts } from './read.js';

const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const W = '9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM';
const h = (o: Partial<Holding>): Holding => ({ mint: 'M' + Math.random(), symbol: 'X', name: 'X', amount: 1, usd: null, known: false, ...o });

test('address check', () => {
  assert.equal(isSolanaAddress(W), true);
  assert.equal(isSolanaAddress('0xd7a193Ae8a09b5BDc7E0888AFa51C20759bd9E68'), false);
  assert.equal(isSolanaAddress('hello'), false);
  assert.equal(b58encode(b58decode(W)), W);
});

test('metadata address of USDC is the well-known one', () => {
  assert.equal(metadataAddress(USDC), '5x38Kp4hvdomTCnCrAny4UtMUt5rQBdB6px2K1Ui45Wq');
});

test('impersonation: same symbol, other mint', () => {
  assert.equal(impersonates('USDC', 'USD Coin', 'FAKE')?.symbol, 'USDC');
  assert.equal(impersonates('USDC', 'USD Coin', USDC), null);
  assert.equal(impersonates('u s d c', '', 'FAKE')?.symbol, 'USDC');
  assert.equal(impersonates('MOON', 'Moon cat', 'FAKE'), null);
  assert.equal(impersonates('USDT', 'Tether USD (Wormhole)', 'Dn4noZ5jgGfkntzcQSUZ8czkreiZ1ForXYoV2H8Dm7S1'), null); // real bridged copy
});

test('tokens: fake -> red, spam -> yellow, nothing -> green', () => {
  assert.equal(tokensFinding([h({ symbol: 'USDC', name: 'USD Coin' })]).level, 'SCAM');
  assert.equal(tokensFinding([h({ symbol: 'FREE', name: 'Claim at free-sol.xyz' })]).level, 'CAREFUL');
  assert.equal(tokensFinding([h({ symbol: 'MOON', name: 'Moon' })]).level, 'SAFE');
  assert.equal(tokensFinding(Array.from({ length: 10 }, () => h({ symbol: '', name: '' }))).level, 'CAREFUL');
  assert.equal(tokensFinding([]).level, 'SAFE');
});

test('approvals: delegate with value -> red, small -> yellow, none -> green', () => {
  assert.equal(approvalsFinding([h({ known: true, amount: 10, usd: 1000, delegate: 'Dele1111111111111', delegatedAmount: 10 })], 1000).level, 'SCAM');
  assert.equal(approvalsFinding([h({ amount: 10, usd: null, delegate: 'Dele1111111111111', delegatedAmount: 10 })], 1000).level, 'CAREFUL');
  assert.equal(approvalsFinding([h({ amount: 10, delegate: 'Dele1111111111111', delegatedAmount: 0 })], 1000).level, 'SAFE');
  assert.equal(approvalsFinding([h({})], null).level, 'SAFE');
});

test('concentration: >50% in one asset, stable coins are fine', () => {
  const sol = h({ mint: 'SOL', symbol: 'SOL', known: true, usd: 800 });
  const bonk = h({ mint: 'B', symbol: 'BONK', known: true, usd: 200 });
  assert.equal(concentrationFinding([sol, bonk], 1000).level, 'CAREFUL');
  assert.equal(concentrationFinding([h({ mint: USDC, symbol: 'USDC', known: true, usd: 900 }), bonk], 1100).level, 'SAFE');
  assert.equal(concentrationFinding([h({ symbol: 'A', usd: 50 }), h({ symbol: 'B', usd: 50 })], 100).level, 'SAFE');
  assert.equal(concentrationFinding([], null).level, 'SAFE');
});

const tx = (o: Partial<TxFacts>): TxFacts => ({ sig: 's' + Math.random(), time: 1000, walletSigned: false, solDelta: 0, tokenDeltas: {}, to: null, ...o });

test('sweep: SOL in, almost all out within seconds', () => {
  const txs = [tx({ sig: 'in', time: 1000, solDelta: 2 }), tx({ sig: 'out', time: 1003, walletSigned: true, solDelta: -1.99, to: 'Thief' })];
  const s = detectSweeps(txs);
  assert.equal(s.length, 1);
  assert.equal(s[0].to, 'Thief');
  assert.equal(sweepsFinding(txs, { sampled: 2 }).level, 'CAREFUL');
  assert.equal(sweepsFinding(txs, { sampled: 2, flaggedTo: true }).level, 'SCAM');
});

test('sweep: a token swept, two times -> red', () => {
  const txs = [
    tx({ sig: 'a', time: 10, tokenDeltas: { M: 100 } }), tx({ sig: 'b', time: 12, walletSigned: true, tokenDeltas: { M: -100 }, to: 'T' }),
    tx({ sig: 'c', time: 500, solDelta: 1 }), tx({ sig: 'd', time: 500, walletSigned: true, solDelta: -0.9, to: 'T' }),
  ];
  assert.equal(detectSweeps(txs).length, 2);
  assert.equal(sweepsFinding(txs, { sampled: 4 }).level, 'SCAM');
});

test('no sweep: slow send, partial send, dust, or sent before it came in', () => {
  assert.equal(detectSweeps([tx({ time: 0, solDelta: 2 }), tx({ time: 60, walletSigned: true, solDelta: -2 })]).length, 0);
  assert.equal(detectSweeps([tx({ time: 0, solDelta: 2 }), tx({ time: 2, walletSigned: true, solDelta: -0.5 })]).length, 0);
  assert.equal(detectSweeps([tx({ time: 0, solDelta: 0.0001 }), tx({ time: 2, walletSigned: true, solDelta: -0.0001 })]).length, 0);
  assert.equal(detectSweeps([tx({ time: 5, walletSigned: true, solDelta: -2 }), tx({ time: 8, solDelta: 2 })]).length, 0);
  assert.equal(sweepsFinding([], { sampled: 0 }).level, 'SAFE');
});

test('busy wallet (exchange/bot) is not judged', () => {
  const many = Array.from({ length: 20 }, (_, i) => tx({ time: 1000 + i, solDelta: i % 2 ? 1 : 0, walletSigned: false }));
  many.push(tx({ time: 1001, walletSigned: true, solDelta: -1 }));
  assert.match(sweepsFinding(many, { sampled: 21 }).text, /busy/i);
});

test('top 3 findings: worst first', () => {
  const all = [
    { id: 'concentration' as const, level: 'SAFE' as const, text: 'c' }, { id: 'tokens' as const, level: 'CAREFUL' as const, text: 't' },
    { id: 'approvals' as const, level: 'SCAM' as const, text: 'a' }, { id: 'sweeps' as const, level: 'SAFE' as const, text: 's' },
  ];
  assert.deepEqual(topFindings(all).map((f) => f.id), ['approvals', 'tokens', 'sweeps']);
});

test('parse metadata account', () => {
  const pad = (s: string, n: number) => Buffer.concat([Buffer.from(s), Buffer.alloc(n - s.length)]);
  const str = (s: string, n: number) => { const l = Buffer.alloc(4); l.writeUInt32LE(n); return Buffer.concat([l, pad(s, n)]); };
  const b = Buffer.concat([Buffer.alloc(65), str('USD Coin', 32), str('USDC', 10), str('https://x.y', 200)]);
  assert.deepEqual(parseMetadata(b.toString('base64')), { name: 'USD Coin', symbol: 'USDC', uri: 'https://x.y' });
});

test('txFacts: reads SOL change, signer and receiver', () => {
  const t = {
    blockTime: 100, meta: { err: null, preBalances: [5e9, 1e9, 0], postBalances: [0, 1e9, 4.99e9], preTokenBalances: [], postTokenBalances: [] },
    transaction: { message: { accountKeys: [{ pubkey: W, signer: true }, { pubkey: 'Fee', signer: false }, { pubkey: 'Thief', signer: false }] } },
  };
  const f = txFacts('sig', t, W)!;
  assert.equal(f.solDelta, -5); assert.equal(f.walletSigned, true); assert.equal(f.to, 'Thief');
  assert.equal(txFacts('sig', { ...t, meta: { ...t.meta, err: {} } }, W), null);
});

test('token account with a delegate (approval) is read', () => {
  const acc = { pubkey: 'TA', account: { data: { parsed: { info: {
    mint: USDC, owner: W, delegate: 'Dele1111111111111111111111111111111111111', state: 'initialized',
    tokenAmount: { amount: '5000000', decimals: 6, uiAmount: 5, uiAmountString: '5' },
    delegatedAmount: { amount: '2000000', decimals: 6, uiAmount: 2, uiAmountString: '2' },
  } } } } };
  const t = parseTokenAccount(acc)!;
  assert.equal(t.delegate, 'Dele1111111111111111111111111111111111111'); assert.equal(t.delegatedAmount, 2); assert.equal(t.amount, 5);
  // no delegate -> no approval; empty account without approval -> skipped
  const plain = { account: { data: { parsed: { info: { mint: USDC, tokenAmount: { amount: '1', decimals: 6, uiAmountString: '1' } } } } } };
  assert.equal(parseTokenAccount(plain)!.delegate, undefined);
  assert.equal(parseTokenAccount({ account: { data: { parsed: { info: { mint: USDC, tokenAmount: { amount: '0', decimals: 6, uiAmountString: '0' } } } } } }), null);
});
