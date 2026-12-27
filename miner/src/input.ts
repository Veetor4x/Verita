// Read fields from the request body. Accepts a few common alternative names so a slightly different request still works.
import { bad } from './errors.js';

export function field(body: unknown, names: string[], opts: { required?: boolean; max?: number } = {}): string | undefined {
  const obj = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  for (const n of names) {
    const v = obj[n];
    if (v === undefined || v === null) continue;
    if (typeof v !== 'string' && typeof v !== 'number') throw bad('invalid_field', `"${n}" must be a string.`);
    const s = String(v).trim();
    if (s.length > (opts.max ?? 256)) throw bad('field_too_long', `"${n}" is too long.`);
    if (s) return s;
  }
  if (opts.required) throw bad('missing_field', `"${names[0]}" is required.`);
  return undefined;
}
