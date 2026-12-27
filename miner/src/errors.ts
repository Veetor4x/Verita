// One error type for every "your input is wrong" case. The route turns it into a clean JSON 4xx.
export class HttpError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message); }
}
export const bad = (code: string, message: string) => new HttpError(400, code, message);          // malformed input
export const unsupported = (code: string, message: string) => new HttpError(422, code, message);  // well-formed, but we cannot serve it
export const upstream = (message: string) => new HttpError(502, 'upstream_unavailable', message);   // the public RPC failed (not the caller's fault)

/** Reject if `p` takes longer than `ms`: keeps every answer under ~10s. */
export function withDeadline<T>(p: Promise<T>, ms: number): Promise<T> {
  let t: NodeJS.Timeout;
  const timeout = new Promise<never>((_, rej) => { t = setTimeout(() => rej(new HttpError(504, 'upstream_timeout', 'The public RPC did not answer in time. Try again.')), ms); });
  return Promise.race([p, timeout]).finally(() => clearTimeout(t));
}
