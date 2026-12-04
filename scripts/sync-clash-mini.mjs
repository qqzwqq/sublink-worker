import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

const SOURCE_URL = 'https://raw.githubusercontent.com/qqzwqq/clash/main/Clash-mini.ini';
const TARGET = resolve('data/clash-mini/Clash-mini.ini');

const response = await fetch(SOURCE_URL, {
  headers: { 'User-Agent': 'sublink-worker-clash-mini-sync' },
  signal: AbortSignal.timeout(30_000)
});
if (!response.ok) {
  throw new Error(`Upstream download failed: HTTP ${response.status}`);
}

const content = (await response.text()).replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
const ruleCount = (content.match(/^\s*ruleset=/gm) || []).length;
const groupCount = (content.match(/^\s*custom_proxy_group=/gm) || []).length;

if (!content.trim() || !ruleCount || !groupCount) {
  throw new Error('Downloaded INI failed validation: expected ruleset= and custom_proxy_group= directives');
}
if (Buffer.byteLength(content, 'utf8') > 2 * 1024 * 1024) {
  throw new Error('Downloaded INI is unexpectedly large; refusing to replace the known-good snapshot');
}

let previous = '';
try {
  previous = await readFile(TARGET, 'utf8');
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}

if (previous === content) {
  console.log(`Clash Mini rules are unchanged (${ruleCount} rulesets, ${groupCount} groups).`);
} else {
  await mkdir(dirname(TARGET), { recursive: true });
  await writeFile(TARGET, content, 'utf8');
  console.log(`Updated ${TARGET}: ${ruleCount} rulesets, ${groupCount} groups.`);
}
