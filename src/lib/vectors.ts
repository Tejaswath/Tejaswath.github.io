import type { Vectors } from './search';

const DIM = 128;

/** Word vectors from a small table, four bits per number. Words that aren't in it are spelled out from known pieces. */
export function vectorsFrom(tokens: string[], table: Uint8Array): Vectors {
  const row = new Map(tokens.map((t, i) => [t, i]));
  const memo = new Map<string, Float32Array | null>();

  const pieces = (word: string): number[] | null => {
    const out: number[] = [];
    for (let i = 0; i < word.length; ) {
      let hit = -1;
      let j = word.length;
      for (; j > i; j--) {
        hit = row.get((i ? '##' : '') + word.slice(i, j)) ?? -1;
        if (hit >= 0) break;
      }
      if (hit < 0) return null;
      out.push(hit);
      i = j;
    }
    return out;
  };

  return (word) => {
    if (memo.has(word)) return memo.get(word)!;
    const plain = word.normalize('NFD').replace(/[^a-z0-9]/g, '');
    const parts = plain ? pieces(plain) : null;
    let v: Float32Array | null = null;
    if (parts) {
      v = new Float32Array(DIM);
      for (const p of parts) {
        for (let d = 0; d < DIM; d++) {
          const pair = table[(p * DIM + d) >> 1]!;
          v[d]! += ((d % 2 ? pair >> 4 : pair & 15) - 8) / 7;
        }
      }
    }
    memo.set(word, v);
    return v;
  };
}

/** Fetched once, the first time someone gets near the manual. */
export async function loadVectors(): Promise<Vectors> {
  const get = async (file: string) => {
    const r = await fetch(`${import.meta.env.BASE_URL}data/${file}`);
    if (!r.ok) throw new Error(`${file}: ${r.status}`);
    return r;
  };
  const [tokens, table] = await Promise.all([get('words.txt').then((r) => r.text()), get('words.bin').then((r) => r.arrayBuffer())]);
  return vectorsFrom(tokens.split('\n'), new Uint8Array(table));
}
