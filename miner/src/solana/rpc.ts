// Free public Solana RPC, no API key. Public nodes rate-limit and sometimes hang, so calls are "hedged":
// the first endpoint is asked; if it fails, or has not answered after HEDGE_MS, the next one is asked too. First good answer wins.
// Adapted from the Verità Wallet X-ray (backend/src/solana/rpc.ts): shorter timeouts, no sleeping, hedging.
import { upstream } from '../errors.js';

const ENDPOINTS = [
  ...(process.env.SOLANA_RPC_URL ? process.env.SOLANA_RPC_URL.split(',').map((s) => s.trim()).filter(Boolean) : []),
  'https://api.mainnet-beta.solana.com',
  'https://solana-rpc.publicnode.com',
];
const HEDGE_MS = 1_500;

async function call<T>(url: string, method: string, params: unknown[], timeoutMs: number): Promise<T> {
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(timeoutMs), body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
  if (res.status === 429) throw new Error('rate limited');
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const j: any = await res.json();
  if (j.error) throw new Error(String(j.error.message ?? 'rpc error').slice(0, 120));
  return j.result as T;
}

/** nullIsMiss: a pruned node answers "null" (not found) for old data. Do not let that fast answer win; use it only if no other node has the data. */
export function solRpc<T = any>(method: string, params: unknown[], timeoutMs = 4_000, nullIsMiss = false): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let started = 0, failed = 0, nulls = 0, done = false, last = 'no endpoint answered';
    const startNext = () => {
      if (done || started >= ENDPOINTS.length) return;
      const url = ENDPOINTS[started++];
      const hedge = setTimeout(startNext, HEDGE_MS);
      call<T>(url, method, params, timeoutMs).then(
        (r) => {
          clearTimeout(hedge);
          if (done) return;
          if (nullIsMiss && r === null) { // keep asking the other nodes; only if all of them are done is "null" the answer
            if (++nulls + failed >= ENDPOINTS.length) { done = true; resolve(r); } else startNext();
            return;
          }
          done = true; resolve(r);
        },
        (e: Error) => {
          clearTimeout(hedge);
          last = e.name === 'TimeoutError' ? 'timeout' : e.message;
          if (++failed + nulls >= ENDPOINTS.length) { if (!done) { done = true; if (nulls > 0) resolve(null as T); else reject(upstream(`Solana RPC ${method} failed: ${last}`)); } } else startNext();
        },
      );
    };
    startNext();
  });
}
