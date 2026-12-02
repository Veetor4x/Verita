// Free public Solana RPC. Tries each endpoint in turn (public nodes rate-limit), retries once on 429.
const ENDPOINTS = [
  ...(process.env.SOLANA_RPC_URL ? [process.env.SOLANA_RPC_URL] : []),
  'https://api.mainnet-beta.solana.com',
  'https://solana-rpc.publicnode.com',
];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function solRpc<T = any>(method: string, params: unknown[], timeoutMs = 20_000): Promise<T> {
  let last = 'no endpoint answered';
  for (let round = 0; round < 2; round++) {
    for (const url of ENDPOINTS) {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), timeoutMs);
      try {
        const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, signal: ctl.signal, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
        if (res.status === 429) { last = 'rate limited'; continue; }
        if (!res.ok) { last = `HTTP ${res.status}`; continue; }
        const j: any = await res.json();
        if (j.error) { last = String(j.error.message ?? 'rpc error').slice(0, 120); continue; }
        return j.result as T;
      } catch (e) { last = (e as Error).name === 'AbortError' ? 'timeout' : (e as Error).message; } finally { clearTimeout(timer); }
    }
    await sleep(800);
  }
  throw new Error(`Solana RPC ${method} failed: ${last}`);
}
