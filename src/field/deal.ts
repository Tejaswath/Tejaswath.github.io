/**
 * Decide which character goes where when the picture changes. Bright characters take the bright
 * places first, and both sides are ordered left to right so they stream across instead of tangling.
 * Every slot gets exactly one particle.
 */
export function deal(px: Float32Array, pLit: Uint8Array, sx: Float32Array, sLit: Uint8Array, rand: () => number): Int32Array<ArrayBuffer> {
  const n = px.length;
  const order = (x: Float32Array, lit: Uint8Array, want: number) => {
    const ids: number[] = [];
    const key = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      if (lit[i] !== want) continue;
      ids.push(i);
      key[i] = x[i]! + rand() * 70;
    }
    return ids.sort((a, b) => key[a]! - key[b]!);
  };
  const brightP = order(px, pLit, 1);
  const darkP = order(px, pLit, 0);
  const brightS = order(sx, sLit, 1);
  const darkS = order(sx, sLit, 0);

  const slot = new Int32Array(n);
  const spare = pair(brightP, brightS, slot);
  // Whatever is left on either side fills the remaining places in the same left-to-right order.
  const restP = merge(spare.particles, darkP, px);
  const restS = merge(spare.slots, darkS, sx);
  restP.forEach((p, i) => (slot[p] = restS[i]!));
  return slot;
}

/** Pair two lists, spreading the shorter one evenly over the longer one. Returns what's left over. */
function pair(particles: number[], slots: number[], out: Int32Array) {
  const short = Math.min(particles.length, slots.length);
  const long = Math.max(particles.length, slots.length);
  const left = { particles: [] as number[], slots: [] as number[] };
  if (!short) return { particles, slots };
  const fromP = particles.length === long;
  let next = 0;
  for (let i = 0; i < long; i++) {
    const taken = next < short && i === Math.floor((next * long) / short);
    if (taken) {
      out[fromP ? particles[i]! : particles[next]!] = fromP ? slots[next]! : slots[i]!;
      next++;
    } else if (fromP) left.particles.push(particles[i]!);
    else left.slots.push(slots[i]!);
  }
  return left;
}

function merge(a: number[], b: number[], x: Float32Array): number[] {
  const out: number[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (j >= b.length || (i < a.length && x[a[i]!]! <= x[b[j]!]!)) out.push(a[i++]!);
    else out.push(b[j++]!);
  }
  return out;
}
