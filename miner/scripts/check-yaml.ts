// Checks miner.yaml the way the docs say to, before anyone spends gas:
//   1. valid YAML  2. only keys the closed schema allows  3. V2 rules (intents, descriptions, params)
//   4. every intent is canonical on-chain (isCanonicalIntent on the Telegraph Diamond, Sepolia)  5. slug is free  6. prints the sha256
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import yaml from 'js-yaml';
import { createPublicClient, http, parseAbi } from 'viem';
import { sepolia } from 'viem/chains';

const file = new URL('../miner.yaml', import.meta.url);
const bytes = readFileSync(file);
const y: any = yaml.load(bytes.toString('utf8'));
const problems: string[] = [];
const need = (cond: unknown, msg: string) => { if (!cond) problems.push(msg); };

const TOP = new Set(['version', 'kind', 'id', 'slug', 'protocol', 'name', 'description', 'base_url', 'docs', 'limitations', 'errors', 'auth', 'endpoints', 'semantics', 'input_schema', 'output_schema', 'intent_mapping', 'polling', 'cache_ttl_sec', 'rate_limit_per_sec', 'circuit_threshold', 'circuit_cooldown_seconds', 'on_chain']);
const EP = new Set(['path', 'external_path', 'method', 'description', 'intents', 'params', 'endpoint_base_url', 'content_type', 'multipart_fields', 'param_map']);
for (const k of Object.keys(y)) need(TOP.has(k), `top-level key not allowed: ${k}`);
for (const k of ['version', 'kind', 'slug', 'name', 'base_url']) need(y[k], `missing required ${k}`);
need(/^[a-z0-9]+(-[a-z0-9]+)*$/.test(y.slug) && /[a-z]/.test(y.slug), 'slug must be kebab-case with a letter');
need(/^https?:\/\//.test(y.base_url), 'base_url must start with http(s)://');
for (const k of Object.keys(y.semantics?.signal_mapping ?? {})) need(['confidence_field', 'label_field', 'reason_field'].includes(k), `signal_mapping key not allowed: ${k}`);

const supported: string[] = y.semantics?.supported_intents ?? [];
need(supported.length > 0, 'supported_intents is empty');
for (const ep of y.endpoints ?? []) {
  for (const k of Object.keys(ep)) need(EP.has(k), `endpoint ${ep.path}: key not allowed: ${k}`);
  need(ep.description, `endpoint ${ep.path}: no description`);
  need(ep.intents?.length, `endpoint ${ep.path}: no intents`);
  need(ep.params, `endpoint ${ep.path}: no params`);
  for (const i of ep.intents ?? []) need(supported.includes(i), `endpoint ${ep.path}: intent ${i} not in supported_intents`);
  for (const group of Object.values<any>(ep.params ?? {})) for (const list of Object.values<any[]>(group)) for (const p of list) need(p.name && p.type && p.intents, `endpoint ${ep.path}: param ${p.name} needs name, type, intents`);
}
const paths = new Set((y.endpoints ?? []).map((e: any) => e.path));
for (const [intent, m] of Object.entries<any>(y.intent_mapping ?? {})) { need(supported.includes(intent), `intent_mapping for unsupported ${intent}`); need(paths.has(m.endpoint), `intent_mapping ${intent}: endpoint ${m.endpoint} not declared`); }

const DIAMOND = '0x72a70e949362670Bf8bceAd24eFC5b8f950aa08b';
const chain = createPublicClient({ chain: sepolia, transport: http('https://ethereum-sepolia-rpc.publicnode.com') });
const abi = parseAbi(['function isCanonicalIntent(string) view returns (bool)']);
for (const i of supported) {
  const ok = await chain.readContract({ address: DIAMOND, abi, functionName: 'isCanonicalIntent', args: [i] });
  console.log(`canonical on-chain: ${i} = ${ok}`); need(ok, `${i} is not canonical`);
}
const slugRes = await (await fetch(`https://devnode.telegraphprotocol.com/engine/validator/v1/miners/${y.slug}`)).text();
console.log(`slug "${y.slug}": ${slugRes.trim()}`); need(/miner not found/.test(slugRes), `slug ${y.slug} is already used`);

console.log(`sha256: 0x${createHash('sha256').update(bytes).digest('hex')}`);
console.log(problems.length ? `\nPROBLEMS:\n- ${problems.join('\n- ')}` : '\nYAML looks valid.');
process.exit(problems.length ? 1 : 0);
