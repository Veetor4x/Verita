// Tiny base58 + ed25519 "is this point on the curve" check. Needed to derive Metaplex metadata addresses without a big SDK.
import { createHash } from 'node:crypto';

const ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

export function b58decode(s: string): Uint8Array {
  let n = 0n;
  for (const ch of s) { const i = ALPHABET.indexOf(ch); if (i < 0) throw new Error('bad base58'); n = n * 58n + BigInt(i); }
  const bytes: number[] = [];
  while (n > 0n) { bytes.unshift(Number(n & 0xffn)); n >>= 8n; }
  for (const ch of s) { if (ch === '1') bytes.unshift(0); else break; }
  return Uint8Array.from(bytes);
}

export function b58encode(bytes: Uint8Array): string {
  let n = 0n;
  for (const b of bytes) n = (n << 8n) | BigInt(b);
  let out = '';
  while (n > 0n) { out = ALPHABET[Number(n % 58n)] + out; n /= 58n; }
  for (const b of bytes) { if (b === 0) out = '1' + out; else break; }
  return out;
}

/** A Solana address is 32 bytes in base58 (43-44 characters). */
export function isSolanaAddress(s: string): boolean {
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s)) return false;
  try { return b58decode(s).length === 32; } catch { return false; }
}

const P = 2n ** 255n - 19n;
const D = (-121665n * modInv(121666n)) % P;
function mod(a: bigint) { const r = a % P; return r >= 0n ? r : r + P; }
function modPow(b: bigint, e: bigint) { let r = 1n; b = mod(b); while (e > 0n) { if (e & 1n) r = mod(r * b); b = mod(b * b); e >>= 1n; } return r; }
function modInv(a: bigint) { return modPow(a, P - 2n); }

/** true when 32 bytes decode to a real ed25519 point (a normal wallet key). Program-derived addresses are NOT on the curve. */
export function isOnCurve(bytes: Uint8Array): boolean {
  const b = Uint8Array.from(bytes);
  b[31] &= 0x7f; // drop the sign bit
  let y = 0n;
  for (let i = 31; i >= 0; i--) y = (y << 8n) | BigInt(b[i]);
  if (y >= P) return false;
  const y2 = mod(y * y);
  const u = mod(y2 - 1n);
  const v = mod(D * y2 + 1n);
  const x2 = mod(u * modInv(v));
  if (x2 === 0n) return true;
  return modPow(x2, (P - 1n) / 2n) === 1n; // x2 is a square -> point exists
}

/** findProgramAddress: the first bump (255 down) whose hash is off the curve. */
export function findProgramAddress(seeds: Uint8Array[], programId: string): string {
  const program = b58decode(programId);
  for (let bump = 255; bump >= 0; bump--) {
    const h = createHash('sha256');
    for (const s of seeds) h.update(s);
    h.update(Uint8Array.of(bump)); h.update(program); h.update(Buffer.from('ProgramDerivedAddress'));
    const out = new Uint8Array(h.digest());
    if (!isOnCurve(out)) return b58encode(out);
  }
  throw new Error('no PDA found');
}

const METADATA_PROGRAM = 'metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s';
/** Where Metaplex keeps a token's name and symbol. */
export const metadataAddress = (mint: string) =>
  findProgramAddress([Buffer.from('metadata'), b58decode(METADATA_PROGRAM), b58decode(mint)], METADATA_PROGRAM);
