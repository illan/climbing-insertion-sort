// Classic insertion sort vs. "climbing" insertion sort: operation counts.
// Run with: node operation-counts.js
//
// Both sort in ascending order, scanning from the end of the array towards the
// start: the sorted part is the suffix a[i+1..n-1].
//
// "Climbing" is a working name for the variant (suggested by an AI assistant; it is
// not an established name and only loosely related to hill climbing). Before
// inserting x = a[i], x is repeatedly swapped with a randomly chosen element of the
// unsorted prefix a[0..i-1] as long as that element is larger than x. The loop stops
// at the first pick that is <= x (with a strict "<", duplicates could loop forever).
//
// Counters (object s):
//   s.cmp = comparisons between elements (random picks included)
//   s.mov = array writes (a swap counts as 2)

// --- Classic insertion sort ---------------------------------------------------
function classic(a, s) {
  const n = a.length;
  for (let i = n - 2; i >= 0; i--) {
    const x = a[i];
    let k = i;
    while (k + 1 < n) {
      s.cmp++;
      if (a[k + 1] < x) { a[k] = a[k + 1]; s.mov++; k++; }
      else break;
    }
    a[k] = x; s.mov++;
  }
  return a;
}

// --- Climbing insertion sort --------------------------------------------------
function climbing(a, s) {
  const n = a.length;
  for (let i = n - 2; i >= 0; i--) {
    let x = a[i];

    // Climb: swap x with random larger elements of the unsorted prefix.
    // Note: i does not change inside this loop; only the value of x does,
    // and it strictly increases, so the loop always terminates.
    while (i > 0) {
      const j = Math.floor(Math.random() * i);
      s.cmp++;
      if (a[j] > x) {
        a[i] = a[j]; a[j] = x;   // swap
        x = a[i];                // new x = old a[j], strictly larger
        s.mov += 2;
      } else break;
    }

    // Ordinary insertion into the sorted suffix
    let k = i;
    while (k + 1 < n) {
      s.cmp++;
      if (a[k + 1] < x) { a[k] = a[k + 1]; s.mov++; k++; }
      else break;
    }
    a[k] = x; s.mov++;
  }
  return a;
}

// --- Measurement --------------------------------------------------------------
const isSorted = (a) => a.every((v, i) => i === 0 || a[i - 1] <= v);

const inputs = {
  sorted:   (n) => Array.from({ length: n }, (_, i) => i),
  reversed: (n) => Array.from({ length: n }, (_, i) => n - i),
  random:   (n) => Array.from({ length: n }, () => Math.floor(Math.random() * n * 2)),
};

const RUNS = 5;

for (const n of [2000, 8000]) {
  console.log(`\nn=${n} (average of ${RUNS} runs)`);
  console.log(
    'input'.padEnd(10) + 'algorithm'.padEnd(10) +
    'comparisons'.padStart(14) + 'moves'.padStart(14) + 'ms'.padStart(8)
  );
  for (const [kind, generate] of Object.entries(inputs)) {
    for (const [name, sort] of [['classic', classic], ['climbing', climbing]]) {
      let cmp = 0, mov = 0, ms = 0;
      for (let r = 0; r < RUNS; r++) {
        const a = generate(n);
        const s = { cmp: 0, mov: 0 };
        const t0 = performance.now();
        sort(a, s);
        ms += performance.now() - t0;
        if (!isSorted(a)) throw new Error(`${name} did not sort (${kind})`);
        cmp += s.cmp; mov += s.mov;
      }
      console.log(
        kind.padEnd(10) + name.padEnd(10) +
        String(Math.round(cmp / RUNS)).padStart(14) +
        String(Math.round(mov / RUNS)).padStart(14) +
        (ms / RUNS).toFixed(2).padStart(8)
      );
    }
  }
}
// Note: times depend on the machine, the engine and timer rounding. Prefer the
// operation counts (comparisons and moves) when comparing the two algorithms.
