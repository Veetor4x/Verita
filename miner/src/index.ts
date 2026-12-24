// Verità Solana miner: two POST endpoints for Telegraph + /health + the miner.yaml file. No LLM, no API keys, no database.
import express, { type NextFunction, type Request, type Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { walletBalance } from './balance.js';
import { CHAINS } from './chains.js';
import { HttpError, withDeadline } from './errors.js';
import { field } from './input.js';
import { lookupTx } from './tx.js';

const PORT = Number(process.env.PORT ?? 8080);
const DEADLINE_MS = 9_000; // every answer comes back in under 10s
// miner.yaml sits one level above this file; on Vercel it can also be in the working directory.
const YAML = [path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'miner.yaml'), path.resolve('miner.yaml')].find((p) => existsSync(p)) ?? path.resolve('miner.yaml');
const started = Date.now();

export const app = express();
app.set('trust proxy', 1); // Render sits behind a proxy: use the real client IP for rate limiting
app.disable('x-powered-by');
app.use(express.json({ limit: '4kb' }));

// Log method, path, status and time. Never headers. Question fields (address, chain, token / tx hash) are logged separately as "Q ..." lines.
app.use((req, res, next) => {
  const t = Date.now();
  res.on('finish', () => { if (req.path !== '/health') console.log(`${req.method} ${req.path} ${res.statusCode} ${Date.now() - t}ms`); });
  next();
});

app.get('/health', (_req, res) => { res.json({ status: 'ok', service: 'verita-solana-miner', chains: CHAINS, uptime_s: Math.round((Date.now() - started) / 1000) }); });
app.get('/', (_req, res) => { res.json({ service: 'verita-solana-miner', intents: ['WALLET_BALANCE_CHECK_GENERAL', 'ONCHAIN_TX_LOOKUP_GENERAL'], endpoints: ['POST /balance', 'POST /tx', 'GET /health', 'GET /miner.yaml'] }); });
// The exact bytes of miner.yaml: the on-chain sha256 is computed over this file.
app.get('/miner.yaml', (_req, res) => { res.type('text/yaml; charset=utf-8').sendFile(YAML); });

const limiter = rateLimit({
  windowMs: 60_000, limit: Number(process.env.RATE_LIMIT_PER_MIN ?? 120), standardHeaders: 'draft-7', legacyHeaders: false,
  handler: (_req, res) => { res.status(429).json({ error: 'rate_limited', message: 'Too many requests. Slow down.' }); },
});

const logQuestion = (kind: string, q: Record<string, string | undefined>) => console.log(`Q ${kind} ${JSON.stringify(q).slice(0, 300)}`);

/** Wrap a handler: deadline, and any HttpError becomes a clean JSON 4xx/5xx. */
const route = (fn: (body: unknown) => Promise<object>) => async (req: Request, res: Response, next: NextFunction) => {
  try { res.json(await withDeadline(fn(req.body), DEADLINE_MS)); } catch (e) { next(e); }
};

app.post('/balance', limiter, route(async (b) => {
  const address = field(b, ['address', 'wallet', 'account', 'owner'], { required: true })!;
  const chain = field(b, ['chain', 'network', 'blockchain']), token = field(b, ['token', 'token_symbol', 'symbol', 'asset', 'token_address']);
  logQuestion('balance', { address, chain, token }); // public question fields only, so a failed grading can be understood afterwards
  const a = await walletBalance(address, chain, token);
  console.log(`A balance ${a.chain} ${a.token_symbol} ${a.balance}`);
  return a;
}));

app.post('/tx', limiter, route(async (b) => {
  const hash = field(b, ['tx_hash', 'hash', 'txhash', 'signature', 'tx', 'txid', 'transaction'], { required: true })!;
  const chain = field(b, ['chain', 'network', 'blockchain']);
  logQuestion('tx', { tx_hash: hash, chain });
  return lookupTx(hash, chain);
}));

app.use((_req, res) => { res.status(404).json({ error: 'not_found', message: 'Use POST /balance, POST /tx, GET /health or GET /miner.yaml.' }); });

// Last stop for errors: known errors keep their status; bad JSON is a 400; anything unexpected is a 500 with no details.
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof HttpError) { res.status(err.status).json({ error: err.code, message: err.message }); return; }
  const status = (err as { status?: number })?.status;
  if (status && status >= 400 && status < 500) { res.status(400).json({ error: 'invalid_request', message: 'Send a small JSON body, e.g. {"address":"…","chain":"solana"}.' }); return; }
  console.error('unexpected error:', (err as Error)?.message);
  res.status(500).json({ error: 'internal_error', message: 'Something went wrong on our side.' });
});

// Vercel runs the exported app itself; everywhere else we listen on PORT.
if (process.env.NO_LISTEN !== '1' && !process.env.VERCEL) app.listen(PORT, () => console.log(`verita-solana-miner listening on :${PORT}`));

export default app;
