// Cuts the open model potion-base-4M (MIT licence, by Minish) down to the words that matter here,
// so the manual search can compare meanings in the browser without a server.
// Usage: node scripts/make-vectors.mjs [folder with model.safetensors and tokenizer.json]
import fs from 'node:fs';
import path from 'node:path';
import { manual } from '../src/data/manual.ts';

const COMMON = 9500; // Keep every token this common...
const NEAR = 0.45; // ...and any rarer word whose meaning is this close to a word in the manual.

const dir = process.argv[2] ?? '.cache/potion-base-4M';
fs.mkdirSync(dir, { recursive: true });
for (const file of ['model.safetensors', 'tokenizer.json']) {
  const to = path.join(dir, file);
  if (fs.existsSync(to)) continue;
  const r = await fetch(`https://huggingface.co/minishlab/potion-base-4M/resolve/main/${file}`);
  if (!r.ok) throw new Error(`${file}: HTTP ${r.status}`);
  fs.writeFileSync(to, Buffer.from(await r.arrayBuffer()));
}

const raw = fs.readFileSync(path.join(dir, 'model.safetensors'));
const headSize = Number(raw.readBigUInt64LE(0));
const head = JSON.parse(raw.subarray(8, 8 + headSize).toString());
const [name] = Object.keys(head).filter((k) => k !== '__metadata__' && head[k].shape.length === 2);
const [rows, dim] = head[name].shape;
const [from, to] = head[name].data_offsets;
const slice = raw.subarray(8 + headSize + from, 8 + headSize + to);
const all = new Float32Array(slice.buffer.slice(slice.byteOffset, slice.byteOffset + slice.byteLength));
const vocab = JSON.parse(fs.readFileSync(path.join(dir, 'tokenizer.json'), 'utf8')).model.vocab;

const row = (id) => all.subarray(id * dim, id * dim + dim);
const size = Array.from({ length: rows }, (_, id) => Math.hypot(...row(id)) || 1);
const near = new Float32Array(rows);
const inManual = new Set(manual.flatMap((p) => `${p.title} ${p.text}`.toLowerCase().match(/[a-z]+/g)));
for (const word of inManual) {
  const a = vocab[word];
  if (a === undefined) continue;
  for (let b = 0; b < rows; b++) {
    let s = 0;
    for (let d = 0; d < dim; d++) s += all[a * dim + d] * all[b * dim + d];
    near[b] = Math.max(near[b], s / (size[a] * size[b]));
  }
}

const keep = Object.entries(vocab)
  .filter(([t, id]) => /^(##)?[a-z0-9]+$/.test(t) && (id < COMMON || (t.startsWith('##') ? id < 14000 && t.length < 7 : near[id] >= NEAR)))
  .sort((a, b) => a[1] - b[1]);

// Four bits per number: -7 to 7, two numbers to a byte.
const spread = keep.flatMap(([, id]) => Array.from(row(id), Math.abs)).sort((a, b) => a - b);
const top = spread[Math.floor(spread.length * 0.995)];
const out = new Uint8Array((keep.length * dim) / 2);
keep.forEach(([, id], k) => {
  row(id).forEach((v, d) => {
    const q = Math.round(Math.max(-1, Math.min(1, v / top)) * 7) + 8;
    out[(k * dim + d) >> 1] |= d % 2 ? q << 4 : q;
  });
});
fs.mkdirSync('public/data', { recursive: true });
fs.writeFileSync('public/data/words.bin', out);
fs.writeFileSync('public/data/words.txt', keep.map(([t]) => t).join('\n'));
console.log(`${keep.length} tokens, ${dim} numbers each, ${(out.length / 1024).toFixed(0)} KB`);
