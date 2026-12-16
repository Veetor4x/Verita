// "Alive" signals while a check runs: Telegram "typing" every 4 s, and the placeholder note changes with the work.
//   - typing is sent at once, then every 4 s, until stop()
//   - a purchase from Round 2 appeared  -> "🔍 Checking more sources…"
//   - still running after 45 s          -> "Still checking, almost done…"
// The engine has no progress hook (we only change src/bot), so Round 2 is seen by asking the database whether a Round 2
// purchase was saved since the check started. With two checks at once this can show "more sources" a little early. That
// only changes a status line, never a verdict.
import { config } from '../config.js';
import { sql } from '../db/index.js';

export const CHECKING = '🔍 Checking… this takes a few seconds';
export const READING_IMAGE = '🔍 Reading your picture… this takes a few seconds';
export const MORE_SOURCES = '🔍 Checking more sources…';
export const STILL_CHECKING = 'Still checking, almost done…';
export const COULD_NOT = 'Could not check this, try again.';

/** Has any Round 2 purchase been saved in the last `elapsedMs` (plus a small margin)? Uses the database clock. */
export async function roundTwoSeen(elapsedMs: number): Promise<boolean> {
  if (!config.databaseUrl) return false;
  const secs = Math.ceil(elapsedMs / 1000) + 2;
  const rows = (await sql().query(`select 1 from purchases where round = 2 and created_at > now() - ($1 || ' seconds')::interval limit 1`, [String(secs)])) as any[];
  return rows.length > 0;
}

export type ProgressOpts = {
  /** Send the "typing" chat action. */
  typing: () => Promise<unknown>;
  /** Replace the text of the placeholder (does nothing if there is none yet). */
  edit: (text: string) => Promise<unknown>;
  round2?: (elapsedMs: number) => Promise<boolean>;
  typingMs?: number; pollMs?: number; slowMs?: number;
};

/** Start the signals. Call stop() when the check is done (success or error): it waits for any edit in flight. */
export function startProgress(o: ProgressOpts): { stop: () => Promise<void> } {
  const started = Date.now();
  let done = false; let slow = false; let more = false;
  let queue: Promise<unknown> = Promise.resolve();
  // Edits run one after another and never after stop(), so a late status can not overwrite the verdict.
  const edit = (text: string) => { queue = queue.then(() => (done ? undefined : o.edit(text))).catch(() => {}); };

  const ping = () => { if (!done) o.typing().catch(() => {}); };
  ping();
  const typingTimer = setInterval(ping, o.typingMs ?? 4000);

  const check = o.round2;
  let polling = false;
  const pollTimer = check ? setInterval(async () => {
    if (done || more || polling) return;
    polling = true;
    try { if (await check(Date.now() - started)) { more = true; if (!slow && !done) edit(MORE_SOURCES); } } catch { /* a failed look just means "not yet" */ } finally { polling = false; }
  }, o.pollMs ?? 2500) : null;

  const slowTimer = setTimeout(() => { slow = true; edit(STILL_CHECKING); }, o.slowMs ?? 45_000);

  return {
    async stop() {
      done = true;
      clearInterval(typingTimer); if (pollTimer) clearInterval(pollTimer); clearTimeout(slowTimer);
      await queue;
    },
  };
}
