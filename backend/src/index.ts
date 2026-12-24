// Express app: health, webhook for the Telegram bot, result pages.
import express from 'express';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { waitUntil } from '@vercel/functions';
import { config } from './config.js';
import { sourceFile } from './files.js';
import { migrate, getCheck, getStats } from './db/index.js';
import { createBot } from './bot/index.js';
import { resultPage, statsPage, landingPage } from './web/pages.js';
import { makeCheckHandler } from './web/checkRoute.js';
import { runCheck, runWalletCheck } from './engine/run.js';
import { walletFormPage, walletResultPage, makeWalletHandler } from './web/wallet.js';
import { serveHostedImage } from './web/imageRoute.js';

process.on('unhandledRejection', (e) => console.error('unhandled:', (e as Error)?.message ?? e));

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1); // behind the host's proxy: req.ip is the visitor (used by the paste-box rate limit)
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: false, limit: '20kb' }));
// One route per file in web/public (Vercel ignores express.static).
const PUBLIC = sourceFile('web/public');
for (const f of readdirSync(PUBLIC)) app.get(`/${f}`, (_req, res) => { res.sendFile(join(PUBLIC, f)); });

app.get('/health', (_req, res) => { res.json({ ok: true }); });

// Home page: pitch, paste box, Add to Telegram, how it works.
app.get('/', (_req, res) => { res.type('html').send(landingPage()); });
app.post('/check', makeCheckHandler(runCheck));

// Wallet X-ray (Solana): paste an address -> findings + receipts. Own pages, nothing above is touched.
app.get('/wallet', (_req, res) => { res.type('html').send(walletFormPage()); });
app.post('/wallet', makeWalletHandler(runWalletCheck));
app.get('/w/:id', async (req, res) => {
  const r = await getCheck(req.params.id).catch(() => null);
  r?.kind === 'WALLET' && r.details.wallet ? res.type('html').send(walletResultPage(r)) : res.status(404).type('text').send('Not found');
});

// A checked image, hosted for about a minute so forensic miners can fetch it (see engine/imagehost.ts).
app.get('/i/:name', serveHostedImage);

app.get('/api/check/:id', async (req, res) => {
  const r = await getCheck(req.params.id).catch(() => null);
  r ? res.json(r) : res.status(404).json({ error: 'not found' });
});

// Public stats: counts and signal hashes only (never the links people checked).
app.get('/api/stats', async (_req, res) => {
  try { res.set('Cache-Control', 'public, max-age=30').json(await getStats()); } catch { res.status(500).json({ error: 'stats unavailable' }); }
});
app.get('/stats', async (_req, res) => {
  try { res.set('Cache-Control', 'public, max-age=30').type('html').send(statsPage(await getStats())); }
  catch { res.status(500).type('text').send('Stats are not available right now.'); }
});

app.get('/c/:id', async (req, res) => {
  const r = await getCheck(req.params.id).catch(() => null);
  if (r?.kind === 'WALLET') { res.redirect(302, `/w/${r.id}`); return; }
  r ? res.type('html').send(resultPage(r)) : res.status(404).type('text').send('Not found');
});

if (config.telegramToken) {
  const bot = createBot(config.telegramToken);
  // grammY checks the X-Telegram-Bot-Api-Secret-Token header against this secret.
  if (!config.webhookSecret) console.warn('TELEGRAM_WEBHOOK_SECRET is not set: webhook is NOT protected');
  // Answer Telegram right away (a paid check can take longer than its timeout, and a retry would buy it twice),
  // then process the update in the background. Seen update ids are skipped.
  const seen = new Set<number>();
  const ready = bot.init();
  app.post('/telegram/webhook', async (req, res) => {
    if (config.webhookSecret && req.get('X-Telegram-Bot-Api-Secret-Token') !== config.webhookSecret) { res.sendStatus(401); return; }
    res.sendStatus(200);
    const update = req.body;
    if (!update || typeof update.update_id !== 'number' || seen.has(update.update_id)) return;
    seen.add(update.update_id);
    if (seen.size > 1000) seen.delete(seen.values().next().value as number);
    const work = (async () => {
      try { await ready; await bot.handleUpdate(update); } catch (e) { console.error('update failed:', (e as Error).message); }
    })();
    waitUntil(work); // Vercel pauses the process after the reply: keep it alive until the check is done. Does nothing elsewhere.
    await work;
  });
  if (config.publicUrl) {
    waitUntil(bot.api.setWebhook(`${config.publicUrl}/telegram/webhook`, { secret_token: config.webhookSecret || undefined, allowed_updates: ['message', 'callback_query'] })
      .then(() => console.log('webhook set'))
      .catch((e) => console.error('setWebhook failed:', e.message)));
  } else console.warn('PUBLIC_URL not set: webhook not registered');
} else console.warn('TELEGRAM_BOT_TOKEN not set: bot disabled');

// On Vercel without a database (a build with no secrets yet), only the pages and this photo-reader self-test run.
if (process.env.VERCEL && !config.databaseUrl) {
  app.get('/health/ocr', async (_req, res) => {
    try {
      const { ocr } = await import('./engine/ocr.js');
      const { readFile } = await import('node:fs/promises');
      const t = Date.now();
      const r = await ocr(await readFile(join(PUBLIC, 'og.png')));
      res.json({ ok: true, ms: Date.now() - t, text: r.text.slice(0, 200), confidence: r.confidence });
    } catch (e) { res.status(500).json({ ok: false, error: (e as Error).message }); }
  });
} else await migrate();

// Vercel runs the exported app itself; everywhere else we listen on PORT.
if (!process.env.VERCEL) app.listen(config.port, () => console.log(`Verità listening on :${config.port}`));

export default app;
