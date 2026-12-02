// Run the Wallet X-ray on real public Solana wallets and print a short summary. Nothing is saved to the database,
// but purchases are real ($0.01 each, escrow). Usage: NODE_USE_ENV_PROXY=1 npx tsx scripts/wallet-suite.mjs <address> [more]
import { checkWallet } from '../src/engine/checks/wallet.ts';

for (const a of process.argv.slice(2)) {
  const t0 = Date.now();
  const r = await checkWallet(a);
  const w = r.details.wallet;
  console.log(`\n=== ${a}  ${r.verdict}  ${((Date.now() - t0) / 1000).toFixed(1)}s  cost $${r.details.totalCostUsd.toFixed(2)}  receipts ${r.details.receipts.length}`);
  console.log('SOL', w.sol, 'total', w.totalUsd, 'tokens', w.tokenCount, 'unpriced', w.unpricedCount);
  for (const f of w.findings) console.log(' ', f.level, f.id, '-', f.text);
  console.log('top:', w.top.slice(0, 5).map((h) => `${h.symbol}:${h.amount.toFixed(2)}${h.usd ? '($' + h.usd.toFixed(0) + ')' : ''}`).join(' '));
  for (const t of w.telegraph.slice(0, 3)) console.log('  telegraph', t.intent, t.status, t.note ?? '');
  console.log(' receipts', r.details.receipts.map((x) => `${x.intent}#${x.minerId}:${x.signalHash.slice(0, 10)}`).join(' '));
}
