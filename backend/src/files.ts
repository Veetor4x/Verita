// Finds a file that ships next to the code (schema.sql, web/public). On Vercel the bundled code can sit elsewhere, so look in the working directory too.
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export function sourceFile(rel: string): string {
  const next = fileURLToPath(new URL(`./${rel}`, import.meta.url));
  return existsSync(next) ? next : path.resolve('src', rel);
}
