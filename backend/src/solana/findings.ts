// Wallet X-ray rules: plain data in -> findings out. No network here, so every rule is easy to test.
import type { Verdict, WalletFinding } from '../../../shared/types.js';
import { knownByMint, impersonates } from './known.js';

export type Holding = {
  mint: string; symbol: string; name: string; amount: number; usd: number | null; known: boolean;
  /** Delegate set on the token account, and how much it may move. */
  delegate?: string; delegatedAmount?: number;
};

export const LEVEL_EMOJI: Record<Verdict, string> = { SAFE: '🟢', CAREFUL: '🟡', SCAM: '🔴' };
const RANK: Record<Verdict, number> = { SAFE: 0, CAREFUL: 1, SCAM: 2 };
export const worstLevel = (ls: Verdict[]): Verdict => ls.reduce<Verdict>((w, l) => (RANK[l] > RANK[w] ? l : w), 'SAFE');

export const shortAddr = (a: string) => (a.length > 12 ? `${a.slice(0, 4)}…${a.slice(-4)}` : a);
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

const SPAM_WORDS = /(claim|airdrop|reward|voucher|bonus|gift|free|visit|giveaway|winner|redeem|http|www\.|\.com|\.io|\.xyz|\.net|\.app|\.org|t\.me|\.top|\.site|\.fun|\.live)/i;
/** Why a token looks like spam (empty = nothing odd). Only unknown tokens are judged. */
export function spamHints(h: Pick<Holding, 'symbol' | 'name'>): string[] {
  const text = `${h.symbol} ${h.name}`;
  const hints: string[] = [];
  if (SPAM_WORDS.test(text)) hints.push('promo or link in the name');
  if (/[^\x20-\x7e]/.test(text) && /[A-Za-z]/.test(text)) hints.push('odd letters in the name');
  return hints;
}

/** 1. Unknown or scam tokens. */
export function tokensFinding(holdings: Holding[]): WalletFinding {
  const unknown = holdings.filter((h) => !h.known && h.amount > 0);
  const fakes = unknown.filter((h) => impersonates(h.symbol, h.name, h.mint));
  const spam = unknown.filter((h) => !impersonates(h.symbol, h.name, h.mint) && spamHints(h).length > 0);
  if (fakes.length > 0) {
    const real = [...new Set(fakes.map((h) => impersonates(h.symbol, h.name, h.mint)!.symbol))].slice(0, 2).join(' and ');
    return { id: 'tokens', level: 'SCAM', text: `${fakes.length} ${plural(fakes.length, 'token pretends', 'tokens pretend')} to be ${real}. ${plural(fakes.length, 'It is', 'They are')} fake: do not swap or click ${plural(fakes.length, 'it', 'them')}.` };
  }
  if (spam.length > 0) return { id: 'tokens', level: 'CAREFUL', text: `${spam.length} ${plural(spam.length, 'token looks', 'tokens look')} like spam (links or promos in the name). Leave ${plural(spam.length, 'it', 'them')} alone.` };
  if (unknown.length >= 10) return { id: 'tokens', level: 'CAREFUL', text: `${unknown.length} unknown tokens with no price. Most are junk: do not click or swap them.` };
  if (unknown.length > 0) return { id: 'tokens', level: 'SAFE', text: `${unknown.length} small unknown ${plural(unknown.length, 'token', 'tokens')}, nothing that looks fake.` };
  return { id: 'tokens', level: 'SAFE', text: 'No unknown or fake tokens found.' };
}

/** 2. Token approvals (SPL "delegate"): someone else may move your tokens. */
export function approvalsFinding(holdings: Holding[], totalUsd: number | null): WalletFinding {
  const open = holdings.filter((h) => h.delegate && (h.delegatedAmount ?? 0) > 0);
  if (open.length === 0) return { id: 'approvals', level: 'SAFE', text: 'No token approvals: nobody else can move these tokens.' };
  const pricedUsd = open.reduce((s, h) => s + (h.usd !== null && h.amount > 0 ? h.usd * Math.min(1, (h.delegatedAmount ?? 0) / h.amount) : 0), 0);
  const big = pricedUsd >= 500 || (totalUsd ? pricedUsd >= 0.25 * totalUsd && pricedUsd >= 50 : false);
  const who = [...new Set(open.map((h) => shortAddr(h.delegate!)))].slice(0, 2).join(', ');
  const amt = pricedUsd > 0 ? ` (about $${Math.round(pricedUsd).toLocaleString('en-US')})` : '';
  return {
    id: 'approvals', level: big ? 'SCAM' : 'CAREFUL',
    text: `${open.length} ${plural(open.length, 'token lets', 'tokens let')} another address (${who}) move the tokens${amt}. Revoke it if you do not know why.`,
  };
}

/** 3. Concentration: more than half in one asset. Steady dollars (USDC, USDT) are fine. */
export function concentrationFinding(holdings: Holding[], totalUsd: number | null): WalletFinding {
  const priced = holdings.filter((h) => h.usd !== null && h.usd > 0);
  if (!totalUsd || totalUsd <= 0 || priced.length === 0) return { id: 'concentration', level: 'SAFE', text: 'Not enough priced tokens to judge how spread out you are.' };
  const top = [...priced].sort((a, b) => (b.usd ?? 0) - (a.usd ?? 0))[0];
  const share = (top.usd ?? 0) / totalUsd;
  const pct = Math.round(share * 100);
  if (share > 0.5) {
    const stable = knownByMint(top.mint)?.stable;
    return stable
      ? { id: 'concentration', level: 'SAFE', text: `${pct}% is in ${top.symbol}, a steady dollar coin. That is calm.` }
      : { id: 'concentration', level: 'CAREFUL', text: `Most of the money (${pct}%) is in one asset (${top.symbol}). If its price drops, the whole wallet drops.` };
  }
  return { id: 'concentration', level: 'SAFE', text: `Spread out: the biggest asset (${top.symbol}) is ${pct}% of the total.` };
}

// ---- compromised-wallet signs ----
export type TxFacts = {
  sig: string; time: number;
  /** The wallet signed this transaction (so it chose to send). */
  walletSigned: boolean;
  solDelta: number;
  /** Token amount change per mint, for the wallet's own token accounts. */
  tokenDeltas: Record<string, number>;
  /** Who got the most in this transaction (not the wallet). */
  to: string | null;
};
export type Sweep = { asset: string; inSig: string; outSig: string; seconds: number; to: string | null };

export const SWEEP_SECONDS = 10;
export const MIN_SOL = 0.001;

/** Funds that arrive and are sent out again within seconds, almost in full: the classic sign that someone else controls the wallet. */
export function detectSweeps(txs: TxFacts[]): Sweep[] {
  const sorted = [...txs].sort((a, b) => a.time - b.time);
  const sweeps: Sweep[] = [];
  const used = new Set<string>();
  sorted.forEach((inTx, i) => {
    if (inTx.walletSigned) return;
    const assets: [string, number][] = [];
    if (inTx.solDelta >= MIN_SOL) assets.push(['SOL', inTx.solDelta]);
    for (const [mint, d] of Object.entries(inTx.tokenDeltas)) if (d > 0) assets.push([mint, d]);
    for (const [asset, got] of assets) {
      const out = sorted.slice(i + 1).find((o) => {
        if (!o.walletSigned || used.has(o.sig) || o.time - inTx.time > SWEEP_SECONDS) return false;
        const sent = asset === 'SOL' ? -o.solDelta : -(o.tokenDeltas[asset] ?? 0);
        return sent >= 0.8 * got;
      });
      if (out) { used.add(out.sig); sweeps.push({ asset, inSig: inTx.sig, outSig: out.sig, seconds: out.time - inTx.time, to: out.to }); }
    }
  });
  return sweeps;
}

/** A wallet that did dozens of things in two minutes is an exchange or a bot: the sweep test does not apply. */
export const isBusy = (txs: TxFacts[]) => txs.length >= 15 && Math.max(...txs.map((t) => t.time)) - Math.min(...txs.map((t) => t.time)) < 120;

export function sweepsFinding(txs: TxFacts[], opts: { flaggedTo?: boolean; sampled: number }): WalletFinding {
  if (opts.sampled === 0) return { id: 'sweeps', level: 'SAFE', text: 'No recent activity to check.' };
  if (isBusy(txs)) return { id: 'sweeps', level: 'SAFE', text: 'Very busy wallet (like an exchange or a bot), so the "drained fast" test does not apply.' };
  const sweeps = detectSweeps(txs);
  if (sweeps.length === 0) return { id: 'sweeps', level: 'SAFE', text: `Looked at the last ${opts.sampled} moves: no money was drained within seconds.` };
  const fastest = Math.min(...sweeps.map((s) => s.seconds));
  const flag = opts.flaggedTo ? ' The receiving address is flagged by Telegraph miners.' : '';
  return {
    id: 'sweeps', level: sweeps.length >= 2 || opts.flaggedTo ? 'SCAM' : 'CAREFUL',
    text: `Money came in and was sent out again ${fastest === 0 ? 'in the same second' : `within ${fastest} seconds`}${sweeps.length > 1 ? `, ${sweeps.length} times` : ''}. This can mean someone else controls the wallet.${flag}`,
  };
}

const ORDER: WalletFinding['id'][] = ['approvals', 'tokens', 'sweeps', 'concentration'];
/** Worst first; ties keep the order above. Top 3. */
export function topFindings(all: WalletFinding[]): WalletFinding[] {
  return [...all].sort((a, b) => RANK[b.level] - RANK[a.level] || ORDER.indexOf(a.id) - ORDER.indexOf(b.id)).slice(0, 3);
}
