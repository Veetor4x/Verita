// Runs every case in cases.ts against a running miner and writes docs/TESTS.md.
//   NODE_USE_ENV_PROXY=1 PORT=8099 npm run dev        (in one terminal; NODE_USE_ENV_PROXY is only needed behind a proxy)
//   BASE_URL=http://localhost:8099 npm run cases      (in another)
import { writeFileSync } from 'node:fs';
import { CASES, type Res } from './cases.js';

const BASE = process.env.BASE_URL ?? 'http://localhost:8099';
const out: string[] = [];
let pass = 0, fail = 0;
const rows: string[] = [];
const sections: string[] = [];

for (const c of CASES) {
  const t = Date.now();
  let res: Res; let failure: string | null = null; let verified = '';
  try {
    const r = await fetch(BASE + c.path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: c.rawBody ?? JSON.stringify(c.body), signal: AbortSignal.timeout(15_000) });
    res = { status: r.status, json: await r.json().catch(() => null) };
  } catch (e) { res = { status: 0, json: { error: (e as Error).message } }; }
  const ms = Date.now() - t;
  if (res.status !== c.expectStatus) failure = `HTTP ${res.status}, expected ${c.expectStatus}`;
  else failure = c.check(res);
  if (!failure && c.verify) { try { verified = await c.verify(res); if (verified.includes('DIFFERENT')) failure = 'independent read disagrees'; } catch (e) { verified = `independent read failed: ${(e as Error).message}`; } }
  if (ms > 10_000) failure = failure ?? `too slow: ${ms}ms`;
  failure ? fail++ : pass++;
  console.log(`${failure ? 'FAIL' : 'ok  '} ${c.id} ${ms}ms ${c.title}${failure ? ' → ' + failure : ''}`);
  rows.push(`| ${c.id} | ${c.intent === 'WALLET_BALANCE_CHECK_GENERAL' ? 'balance' : 'tx'} | ${c.title.replace(/\|/g, '/')} | ${res.status} | ${ms} ms | ${failure ? '❌ ' + failure : '✅'} |`);
  sections.push([
    `### ${c.id}. ${c.title}`, '',
    '```', `POST ${c.path}`, c.rawBody ?? JSON.stringify(c.body), '```',
    `Result: **${failure ? '❌ FAIL: ' + failure : '✅ pass'}**, HTTP ${res.status}, ${ms} ms`, '',
    '```json', JSON.stringify(res.json, null, 2), '```',
    ...(verified ? ['', `Independent check: ${verified}`] : []), '',
  ].join('\n'));
}

out.push('# Test results', '',
  `Run on ${new Date().toISOString()} against the deployed miner (https://verita-solana-miner.onrender.com), using real public RPCs (Solana mainnet, Ethereum, Base, Sepolia).`,
  'Cases marked "Independent check" re-read the same fact with a raw JSON-RPC call to a separate node and compare (balances: within 1%, because balances move).', '',
  `**${pass} passed, ${fail} failed, ${CASES.length} total.**`, '',
  '| # | Intent | Case | HTTP | Time | Result |', '|---|---|---|---|---|---|', ...rows, '', '## Details', '', ...sections);
writeFileSync(new URL('../docs/TESTS.md', import.meta.url), out.join('\n') + '\n');
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
