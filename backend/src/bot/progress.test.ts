// The "alive" behaviour: typing, placeholder -> verdict edit, Round 2 note, slow note, errors. Fake Telegram, no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createBot } from './index.js';
import { CHECKING, MORE_SOURCES, STILL_CHECKING, COULD_NOT, startProgress } from './progress.js';
import { config } from '../config.js';
import type { CheckResult } from '../../../shared/types.js';
import type { Item } from '../engine/extract.js';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const result = (input: string): CheckResult => ({
  id: 'abc12345', kind: 'LINK', input, verdict: 'SCAM', reasons: ['x'], officialCheck: { status: 'NOT_FOUND', links: [] },
  details: { sources: [], miners: [], receipts: [], totalCostUsd: 0.05, cached: false }, createdAt: 0,
});

type Call = { method: string; payload: any };
let n = 5000;
async function drive(chatType: 'private' | 'supergroup', o: { run?: (i: Item) => Promise<CheckResult>; round2?: (ms: number) => Promise<boolean>; failEdit?: boolean; progress?: { typingMs?: number; pollMs?: number; slowMs?: number } } = {}) {
  const calls: Call[] = []; const msgs: { id: number; text: string; markup?: any }[] = []; let mid = 900;
  const bot = createBot('123:TEST', o.run ?? (async (i) => result(i.value)), {
    botInfo: { id: 123, is_bot: true, first_name: 'V', username: 'AskVeritaBot', can_join_groups: true, can_read_all_group_messages: true, supports_inline_queries: false, can_connect_to_business: false, has_main_web_app: false } as any,
  }, { lookalike: { known: async () => [], remember: async () => {} }, loadCheck: async () => null, usage: async () => {}, round2: o.round2 ?? (async () => false), progress: o.progress });
  bot.api.config.use(async (_prev, method, payload: any) => {
    calls.push({ method, payload });
    if (method === 'sendMessage') { const id = ++mid; msgs.push({ id, text: String(payload.text), markup: payload.reply_markup }); return { ok: true, result: { message_id: id, date: 0, chat: { id: 1, type: chatType } } } as any; }
    if (method === 'editMessageText') {
      if (o.failEdit && !/Checking|Still/.test(String(payload.text))) return { ok: false, error_code: 400, description: 'Bad Request: message to edit not found' } as any;
      const m = msgs.find((x) => x.id === payload.message_id); if (m) { m.text = String(payload.text); m.markup = payload.reply_markup; } return { ok: true, result: true } as any;
    }
    return { ok: true, result: true } as any;
  });
  const chat = { id: 1, type: chatType, ...(chatType === 'supergroup' ? { title: 'g' } : { first_name: 'u' }) };
  const message_id = ++n;
  await bot.handleUpdate({ update_id: ++n, message: { message_id, date: 0, chat, from: { id: 20_000 + n, is_bot: false, first_name: 'u' }, text: 'look http://evil-site.xyz/x' } } as any);
  const of = (m: string) => calls.filter((c) => c.method === m);
  return { calls, msgs, message_id, sends: of('sendMessage'), edits: of('editMessageText'), typing: of('sendChatAction'), deletes: of('deleteMessage') };
}
const withUrl = async (fn: () => Promise<void>) => { const old = config.publicUrl; (config as any).publicUrl = 'https://verita.example.com'; try { await fn(); } finally { (config as any).publicUrl = old; } };

for (const chatType of ['private', 'supergroup'] as const) {
  test(`${chatType}: typing at once and every tick; placeholder is a reply; it is EDITED into the verdict with its buttons`, async () => {
    await withUrl(async () => {
      const r = await drive(chatType, { run: async (i) => { await sleep(110); return result(i.value); }, progress: { typingMs: 30 } });
      assert.ok(r.typing.length >= 3, `typing sent ${r.typing.length} times`);
      assert.ok(r.typing.every((c) => c.payload.action === 'typing'));
      assert.equal(r.sends.length, 1); // ONE message
      assert.equal(r.sends[0].payload.text, CHECKING);
      assert.equal(r.sends[0].payload.reply_parameters.message_id, r.message_id); // a reply to the link
      const final = r.edits[r.edits.length - 1];
      assert.match(final.payload.text, /^🔴 Scam/);
      assert.ok(final.payload.reply_markup.inline_keyboard.flat().some((b: any) => b.text === 'More details'));
      assert.equal(r.deletes.length, 0);
    });
  });
}

test('typing stops when the check is done', async () => {
  const r = await drive('private', { progress: { typingMs: 20 } });
  const before = r.typing.length;
  await sleep(100);
  assert.equal(r.calls.filter((c) => c.method === 'sendChatAction').length, before);
});

test('Round 2 starts -> placeholder says "Checking more sources…", then the verdict', async () => {
  let asked = 0;
  const r = await drive('private', { run: async (i) => { await sleep(150); return result(i.value); }, round2: async () => ++asked >= 2, progress: { pollMs: 20 } });
  const texts = r.edits.map((e) => e.payload.text);
  assert.equal(texts[0], MORE_SOURCES);
  assert.equal(texts.filter((t) => t === MORE_SOURCES).length, 1); // only once
  assert.match(texts[texts.length - 1], /^🔴 Scam/);
});

test('slow check -> "Still checking, almost done…", then the verdict', async () => {
  const r = await drive('private', { run: async (i) => { await sleep(120); return result(i.value); }, progress: { slowMs: 40 } });
  const texts = r.edits.map((e) => e.payload.text);
  assert.equal(texts[0], STILL_CHECKING);
  assert.match(texts[texts.length - 1], /^🔴 Scam/);
});

test('a status edit never lands after the verdict', async () => {
  const r = await drive('private', { run: async (i) => result(i.value), progress: { slowMs: 1 } });
  assert.match(r.edits[r.edits.length - 1].payload.text, /^🔴 Scam/);
});

test('error: the placeholder becomes a short "could not check" message (nothing left hanging)', async () => {
  for (const chatType of ['private', 'supergroup'] as const) {
    const r = await drive(chatType, { run: async () => { throw new Error('boom'); } });
    assert.equal(r.msgs.length, 1);
    assert.equal(r.msgs[0].text, COULD_NOT);
    assert.notEqual(r.msgs[0].text, CHECKING);
  }
});

test('editing fails -> verdict sent as a NEW message, placeholder deleted', async () => {
  const r = await drive('supergroup', { failEdit: true });
  assert.equal(r.sends.length, 2);
  assert.match(r.sends[1].payload.text, /^🔴 Scam/);
  assert.equal(r.sends[1].payload.reply_parameters.message_id, r.message_id);
  assert.equal(r.deletes.length, 1);
  assert.equal(r.deletes[0].payload.message_id, r.msgs[0].id);
});

test('startProgress: status edits are skipped after stop()', async () => {
  const edits: string[] = [];
  const p = startProgress({ typing: async () => {}, edit: async (t) => { edits.push(t); }, slowMs: 30 });
  await p.stop();
  await sleep(60);
  assert.deepEqual(edits, []);
});
