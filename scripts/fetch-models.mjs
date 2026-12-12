// The weights that are not in git (models.json): each goes to web/<file>, its sha256 is checked, and web/core.js must
// name that file. A file already in place with the right hash is kept; otherwise it is downloaded from the pinned URL.
//   node scripts/fetch-models.mjs           fetch what is missing, check everything
//   node scripts/fetch-models.mjs --check   check only: exit 1 if a file is missing or wrong
// A private Hugging Face repository needs a token: HF_TOKEN, or the one `huggingface-cli login` saved.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const CHECK = process.argv.includes('--check');
const { models } = JSON.parse(readFileSync(join(ROOT, 'models.json'), 'utf8'));
const core = readFileSync(join(ROOT, 'web/core.js'), 'utf8');
const sha = (buf) => createHash('sha256').update(buf).digest('hex');
function token() {
  if (process.env.HF_TOKEN) return process.env.HF_TOKEN;
  const p = join(homedir(), '.cache/huggingface/token');
  return existsSync(p) ? readFileSync(p, 'utf8').trim() : '';
}

let bad = 0;
for (const m of models) {
  const out = join(ROOT, 'web', m.file);
  if (!core.includes(`'${m.file}'`)) { console.error(`models: web/core.js does not name ${m.file}`); bad++; }
  if (existsSync(out) && sha(readFileSync(out)) === m.sha256) { console.log(`models: ${m.file} ok`); continue; }
  if (CHECK) { console.error(`models: ${m.file} ${existsSync(out) ? 'has the wrong sha256' : 'is missing'}`); bad++; continue; }
  console.log(`models: downloading ${m.file} (${(m.bytes / 1e6).toFixed(1)} MB)`);
  const t = token();
  const r = await fetch(m.url, { headers: t ? { Authorization: `Bearer ${t}` } : {} });
  if (!r.ok) { console.error(`models: ${m.url} answered ${r.status}${r.status === 401 || r.status === 404 ? ' (private repository: set HF_TOKEN)' : ''}`); bad++; continue; }
  const buf = Buffer.from(await r.arrayBuffer());
  if (sha(buf) !== m.sha256 || buf.length !== m.bytes) { console.error(`models: ${m.file}: the download does not match its sha256`); bad++; continue; }
  writeFileSync(out + '.part', buf); renameSync(out + '.part', out);
  console.log(`models: ${m.file} ok`);
}
if (bad) { console.error('models: stopped'); process.exit(1); }
