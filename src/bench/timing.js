// Timing benchmarks: classic vs. climbing insertion sort (Node.js).
// Run with: node timing.js           (takes roughly 1-2 minutes)
//           node timing.js --quick   (skips the largest sizes in part B)
//
// Part A: small arrays, Math.random vs. an inlined xorshift32 generator.
// Part B: large arrays, full sorts (Int32Array).
// Part C: extra cost of a random access as the array outgrows the caches.
//
// Times depend on the machine, the Node version and the JIT; compare ratios, not
// absolute values.
'use strict';

const QUICK = process.argv.includes('--quick');

// --- Algorithms (typed arrays, no counters) -----------------------------------
function classic(a) {
  const n = a.length;
  for (let i = n - 2; i >= 0; i--) {
    const x = a[i];
    let k = i;
    while (k + 1 < n && a[k + 1] < x) { a[k] = a[k + 1]; k++; }
    a[k] = x;
  }
}

// Climbing insertion sort using Math.random for the random picks
function climbingMathRandom(a) {
  const n = a.length;
  for (let i = n - 2; i >= 0; i--) {
    let x = a[i];
    while (i > 0) {
      const j = Math.floor(Math.random() * i);
      if (a[j] > x) { a[i] = a[j]; a[j] = x; x = a[i]; }
      else break;
    }
    let k = i;
    while (k + 1 < n && a[k + 1] < x) { a[k] = a[k + 1]; k++; }
    a[k] = x;
  }
}

// Climbing insertion sort with xorshift32 (Marsaglia, 2003) inlined: three
// shift-and-XOR steps on one non-zero 32-bit state. Fast, NOT cryptographically
// secure and not statistically perfect, which does not matter here.
function climbingXorshift(a) {
  const n = a.length;
  let s = 2463534242 | 0;               // fixed non-zero seed
  for (let i = n - 2; i >= 0; i--) {
    let x = a[i];
    while (i > 0) {
      s ^= s << 13; s ^= s >>> 17; s ^= s << 5;
      const j = Math.floor((s >>> 0) / 4294967296 * i);   // uniform in [0, i-1]
      if (a[j] > x) { a[i] = a[j]; a[j] = x; x = a[i]; }
      else break;
    }
    let k = i;
    while (k + 1 < n && a[k + 1] < x) { a[k] = a[k + 1]; k++; }
    a[k] = x;
  }
}

const isSorted = (a) => { for (let i = 1; i < a.length; i++) if (a[i - 1] > a[i]) return false; return true; };
const median = (v) => { v = [...v].sort((p, q) => p - q); return v[v.length >> 1]; };
const makePool = (n, count = 8) =>
  Array.from({ length: count }, () => Int32Array.from({ length: n }, () => Math.floor(Math.random() * n * 2)));

// --- Part A: small arrays -----------------------------------------------------
console.log('=== A) Small arrays: time per sort in microseconds (median of 7 batches, Int32Array) ===');
console.log(
  'n'.padStart(6) + 'classic'.padStart(11) + 'Math.random'.padStart(13) + 'xorshift32'.padStart(12) +
  'MR/classic'.padStart(12) + 'XS/classic'.padStart(12)
);
for (const n of [4, 8, 16, 32, 64, 128, 256, 512, 1024, 2048]) {
  const pool = makePool(n), work = new Int32Array(n);
  const reps = Math.max(200, Math.floor(4e7 / (n * n / 4 + n * 3)));
  // One batch = reps sorts of fresh copies of random arrays; sort === null measures the copying only.
  const batch = (sort) => {
    const times = [];
    for (let b = 0; b < 7; b++) {
      const t0 = performance.now();
      for (let r = 0; r < reps; r++) { work.set(pool[r & 7]); if (sort) sort(work); }
      times.push((performance.now() - t0) * 1000 / reps);
    }
    return median(times);
  };
  for (let w = 0; w < 3; w++) { batch(classic); batch(climbingMathRandom); batch(climbingXorshift); } // warm-up
  const copyOnly = batch(null);                                // subtract the cost of copying the input
  const c = batch(classic) - copyOnly;
  const m = batch(climbingMathRandom) - copyOnly;
  const x = batch(climbingXorshift) - copyOnly;
  work.set(pool[0]); climbingMathRandom(work); if (!isSorted(work)) throw new Error('Math.random version failed');
  work.set(pool[1]); climbingXorshift(work);   if (!isSorted(work)) throw new Error('xorshift version failed');
  console.log(
    String(n).padStart(6) + c.toFixed(3).padStart(11) + m.toFixed(3).padStart(13) + x.toFixed(3).padStart(12) +
    (m / c).toFixed(2).padStart(12) + (x / c).toFixed(2).padStart(12)
  );
}

// --- Part B: large arrays, full sorts -----------------------------------------
console.log('\n=== B) Large arrays: full sort time in seconds (Int32Array) ===');
console.log('n'.padStart(8) + 'classic'.padStart(10) + 'climbing'.padStart(10) + 'ratio'.padStart(8));
for (const n of (QUICK ? [10000, 25000, 50000] : [10000, 25000, 50000, 100000, 200000])) {
  const reps = n >= 100000 ? 1 : 3, tc = [], tm = [];
  for (let r = 0; r < reps; r++) {
    const base = Int32Array.from({ length: n }, () => Math.floor(Math.random() * n * 2));
    let a = Int32Array.from(base);
    let t0 = performance.now(); classic(a); tc.push((performance.now() - t0) / 1000);
    if (!isSorted(a)) throw new Error('classic failed');
    a = Int32Array.from(base);
    t0 = performance.now(); climbingMathRandom(a); tm.push((performance.now() - t0) / 1000);
    if (!isSorted(a)) throw new Error('climbing failed');
  }
  const c = median(tc), m = median(tm);
  console.log(String(n).padStart(8) + c.toFixed(2).padStart(10) + m.toFixed(2).padStart(10) + (m / c).toFixed(2).padStart(8));
}

// --- Part C: cost of random accesses vs. array size ---------------------------
// Compares reading a[random index] with reading a[0], both driven by the same
// xorshift32 index generator, so the difference is the extra memory cost.
// This measures throughput of independent reads; dependent-load latency is higher.
console.log('\n=== C) Extra cost of a random access (ns per access) ===');
console.log('elements'.padStart(10) + 'MB'.padStart(8) + '   extra ns/access');
const ACCESSES = 2e7;
let sink = 0;                                       // keeps the JIT from discarding the loops
function reads(a, mask, randomIndex) {
  let s = 123456789 | 0, sum = 0;
  for (let i = 0; i < ACCESSES; i++) {
    s ^= s << 13; s ^= s >>> 17; s ^= s << 5;
    sum += randomIndex ? a[(s >>> 0) & mask] : a[0];
  }
  return sum;
}
for (const p of [10, 13, 16, 18, 20, 22, 24]) {
  const size = 1 << p, a = Int32Array.from({ length: size }, (_, i) => i), mask = size - 1;
  reads(a, mask, true); reads(a, mask, false);      // warm-up
  const tr = [], tc = [];
  for (let k = 0; k < 5; k++) {
    let t0 = performance.now(); sink += reads(a, mask, true);  tr.push(performance.now() - t0);
    t0 = performance.now();     sink += reads(a, mask, false); tc.push(performance.now() - t0);
  }
  const extra = (median(tr) - median(tc)) * 1e6 / ACCESSES;
  console.log(String(size).padStart(10) + (size * 4 / 1048576).toFixed(2).padStart(8) + '   ' + extra.toFixed(2));
}
if (sink === 0.5) console.log('');                  // never true; uses sink
