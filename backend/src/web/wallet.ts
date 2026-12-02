// Wallet X-ray pages (Solana). Server-rendered, mobile-first. Everything from the chain or the user goes through esc().
import type { CheckResult, WalletXray } from '../../../shared/types.js';
import { esc, titleOf } from '../bot/format.js';
import { isSolanaAddress } from '../solana/base58.js';
import { LEVEL_EMOJI, shortAddr } from '../solana/findings.js';
import type { Request, Response } from 'express';
import { CLASS, page, verifyLink } from './pages.js';
import { makeLimiter } from './checkRoute.js';

const usd = (n: number) => `$${n.toLocaleString('en-US', { maximumFractionDigits: n >= 100 ? 0 : 2 })}`;
const amt = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: n >= 1000 ? 0 : 4 });

/** The input page: same dark look as the home page. The form works without JS; wallet.js only adds the Connect buttons. */
export function walletFormPage(opts: { error?: string; address?: string } = {}): string {
  const title = 'Verità Wallet X-ray: is your Solana wallet healthy?';
  const desc = 'Paste a Solana wallet address. See what it holds, what looks fake and who can move your tokens. Prices are bought from Telegraph miners, with receipts.';
  const chips: [string, string][] = [
    ['A big wallet', '9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM'],
  ];
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#05050a">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="icon" href="/mark.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/logo.png">
<link rel="stylesheet" href="/landing.css"><link rel="stylesheet" href="/wallet.css">
<script src="/landing.js" defer></script><script src="/wallet.js" defer></script></head>
<body>
<div class="bg" aria-hidden="true"><div class="blob b1"></div><div class="blob b2"></div><div class="blob b3"></div><div class="dots"></div><div class="spot"></div></div>
<div class="wrap">
<main>
<section class="hero">
  <div class="logo"><img src="/mark.svg" alt="" width="64" height="64"><span>Verità</span></div>
  <h1><span class="grad">Wallet X-ray</span> for Solana</h1>
  <p class="lead">Paste a wallet. We show what it holds, what looks fake and who can move your tokens.</p>
</section>

<section id="check" aria-labelledby="w-h">
  <h2 id="w-h" class="sr">Check a Solana wallet</h2>
  ${opts.error ? `<p class="err" role="alert">${esc(opts.error)}</p>` : ''}
  <div class="beam">
    <form class="paste" method="post" action="/wallet" onsubmit="var b=this.querySelector('button.go');b.disabled=true;b.textContent='Reading wallet… up to a minute'">
      <label for="address">Solana wallet address</label>
      <input id="address" name="address" type="text" inputmode="text" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="60" required placeholder="e.g. 9WzD…WWM" value="${esc(opts.address ?? '')}">
      <div class="row"><button class="btn go" type="submit">X-ray this wallet</button></div>
    </form>
  </div>
  <div id="connect" class="connect" hidden>
    <p class="small">Or connect a wallet. We only read your <b>public address</b>. We never ask to sign anything and never see keys.</p>
    <div id="wallets" class="examples"></div>
  </div>
  <div class="examples" role="group" aria-label="Examples">
    ${chips.map(([label, fill]) => `<button type="button" class="ex" data-fill="${esc(fill)}">${esc(label)}</button>`).join('')}
  </div>
</section>

<section aria-labelledby="how-h">
  <h2 id="how-h">What you get</h2>
  <ol class="steps">
    <li><b>Reads the wallet</b><span>from free Solana nodes.</span></li>
    <li><b>Buys prices from Telegraph miners</b><span>with receipts.</span></li>
    <li><b>Top 3 findings</b><span>🟢 🟡 🔴 in plain words.</span></li>
  </ol>
</section>
</main>
<footer>
  <div class="row"><a href="/">Home</a><a href="/stats">Proof &amp; receipts</a></div>
  <p class="small">⚠️ Always check the official site before you act. Testnet payments, real Solana data.</p>
</footer>
</div>
</body></html>`;
}

function receiptCards(r: CheckResult): string {
  return r.details.receipts.map((x) => `
<article class="rc">
  <h3>Round ${x.round} · ${esc(x.intent)}</h3>
  <p class="meta">Miner ${esc(x.minerId)} · $${x.costUsd.toFixed(2)}</p>
  <p class="lbl">signal_hash</p>${verifyLink(x.signalHash)}
  ${x.receiptHash ? `<p class="lbl">receipt_hash</p><code>${esc(x.receiptHash)}</code>` : ''}
</article>`).join('');
}

const TG_STATUS: Record<WalletXray['telegraph'][number]['status'], string> = { used: '✅ answered with real data', 'no-usable-answer': '⚪ no usable answer', 'not-needed': '➖ not needed this time' };

export function walletResultPage(r: CheckResult): string {
  const w = r.details.wallet!;
  const v = CLASS[r.verdict];
  const title = titleOf(r);
  const rows = w.top.map((h) => `<tr><td><b>${esc(h.symbol)}</b>${h.known ? '' : ' <span class="tag">unknown</span>'}</td><td class="num">${esc(amt(h.amount))}</td><td class="num">${h.usd !== null ? esc(usd(h.usd)) : '<span class="meta">no price</span>'}</td></tr>`).join('');
  const bought = r.details.receipts.length;
  const body = `
<section class="card ${v}" aria-labelledby="verdict">
  <h1 id="verdict">${title}</h1>
  <p class="url">${esc(w.address)}</p>
  <p class="total">${w.totalUsd !== null ? `<b>${esc(usd(w.totalUsd))}</b> <span class="meta">total, priced by Telegraph miners</span>` : '<span class="meta">Could not price this wallet right now.</span>'}</p>
  <ul class="reasons find">${w.findings.map((f) => `<li>${LEVEL_EMOJI[f.level]} ${esc(f.text)}</li>`).join('')}</ul>
</section>

<section class="hold">
  <h2>Biggest holdings</h2>
  <table><thead><tr><th>Token</th><th class="num">Amount</th><th class="num">Value</th></tr></thead><tbody>${rows}</tbody></table>
  <p class="meta">${w.tokenCount} ${w.tokenCount === 1 ? 'asset' : 'assets'} in total, ${w.unpricedCount} with no price.</p>
</section>

<details class="more" open>
  <summary>More details</summary>
  <p class="sum">Cost <strong>$${r.details.totalCostUsd.toFixed(2)}</strong>${r.details.cached ? ' (cache hit)' : ''} · <strong>${bought}</strong> check${bought === 1 ? '' : 's'} bought</p>
  <p class="meta">Wallet and token data come free from public Solana nodes. Prices come from Telegraph miners. Tap a signal_hash to verify it on Telegraph.</p>
  <p class="lbl">Solana on Telegraph: what we tried</p>
  <ul class="srcs tg">${w.telegraph.map((t) => `<li><code>${esc(t.intent)}</code> – ${esc(t.what)}: ${TG_STATUS[t.status]}${t.note ? `. ${esc(t.note)}` : ''}</li>`).join('')}</ul>
  ${receiptCards(r) || '<p class="meta">Nothing was bought for this result.</p>'}
</details>
<p><a href="/wallet">X-ray another wallet</a></p>`;
  return page(`Verità – ${title}`, body, `${title}: ${shortAddr(w.address)}`).replace('<link rel="stylesheet" href="/style.css">', '<link rel="stylesheet" href="/style.css"><link rel="stylesheet" href="/wallet.css">');
}

/** POST /wallet: it spends escrow, so: 6 X-rays per hour per IP on top of the daily spend cap. */
export function makeWalletHandler(run: (address: string) => Promise<CheckResult>, allow = makeLimiter(6, 3_600_000)) {
  return async (req: Request, res: Response) => {
    const raw = typeof req.body?.address === 'string' ? req.body.address.trim().slice(0, 100) : '';
    const form = (status: number, error: string) => res.status(status).type('html').send(walletFormPage({ error, address: raw.slice(0, 60) }));
    if (!raw) { form(200, 'Paste a Solana wallet address first.'); return; }
    if (!isSolanaAddress(raw)) {
      form(200, /^0x[0-9a-fA-F]{40}$/.test(raw) ? 'That is an Ethereum address. Wallet X-ray only reads Solana (it is 32–44 letters and numbers, no 0x). Use the home page for Ethereum.' : 'That does not look like a Solana address (32–44 letters and numbers).');
      return;
    }
    if (!allow(req.ip ?? 'unknown')) { form(429, 'Too many X-rays from your connection. Please try again in an hour.'); return; }
    try {
      const r = await run(raw);
      res.redirect(303, `/w/${r.id}`);
    } catch (e) {
      console.error('wallet x-ray failed:', (e as Error).message);
      form(500, 'Sorry, I could not read that wallet right now. Please try again in a minute.');
    }
  };
}
