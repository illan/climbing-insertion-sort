// Statistics of the climbing insertion sort on random input, plus termination checks.
// Run with: node statistics.js
//
// Part 1: per element, how many random picks and swaps does the climb make, how
//         many shifts does the insertion need (relative to n^2), and which fraction
//         of the unsorted prefix is still larger than x after the climb.
// Part 2: termination and correctness on inputs with many duplicates, sorted and
//         reversed input.
'use strict';

const isSorted = (a) => a.every((v, i) => i === 0 || a[i - 1] <= v);

// Climbing insertion sort with counters.
//   st.picks  = random picks
//   st.swaps  = swaps done by the climb
//   st.shifts = elements moved by the final insertion
//   st.frac / st.cnt = sum / number of samples of (fraction of the unsorted prefix
//                      a[0..i-1] that is larger than x after the climb)
//                      (only measured when measureFraction is true: O(n^2) extra work)
function climbing(a, st, measureFraction) {
  const n = a.length;
  for (let i = n - 2; i >= 0; i--) {
    let x = a[i];
    while (i > 0) {
      const j = Math.floor(Math.random() * i);
      st.picks++;
      if (a[j] > x) { a[i] = a[j]; a[j] = x; x = a[i]; st.swaps++; }
      else break;
    }
    if (measureFraction && i > 0) {
      let larger = 0;
      for (let t = 0; t < i; t++) if (a[t] > x) larger++;
      st.frac += larger / i; st.cnt++;
    }
    let k = i;
    while (k + 1 < n && a[k + 1] < x) { a[k] = a[k + 1]; k++; st.shifts++; }
    a[k] = x;
  }
}

console.log('=== 1) Random input ===');
console.log('n'.padEnd(7) + 'picks/elem'.padStart(11) + 'swaps/elem'.padStart(12) +
            'shifts/n^2'.padStart(12) + 'frac. larger than x'.padStart(21));
for (const n of [1000, 2000, 4000, 8000, 16000]) {
  const a = Array.from({ length: n }, () => Math.floor(Math.random() * n * 2));
  const st = { picks: 0, swaps: 0, shifts: 0, frac: 0, cnt: 0 };
  const measureFraction = n <= 8000;
  climbing(a, st, measureFraction);
  if (!isSorted(a)) throw new Error('did not sort');
  console.log(
    String(n).padEnd(7) + (st.picks / n).toFixed(2).padStart(11) + (st.swaps / n).toFixed(2).padStart(12) +
    (st.shifts / (n * n)).toFixed(3).padStart(12) +
    (measureFraction ? (st.frac / st.cnt).toFixed(3) : '-').padStart(21)
  );
}

console.log('\n=== 2) Termination and correctness (n = 8000) ===');
const n = 8000;
const cases = {
  'all equal':       () => Array.from({ length: n }, () => 0),
  '3 distinct values': () => Array.from({ length: n }, () => Math.floor(Math.random() * 3)),
  'sorted':          () => Array.from({ length: n }, (_, i) => i),
  'reversed':        () => Array.from({ length: n }, (_, i) => n - i),
};
for (const [name, generate] of Object.entries(cases)) {
  const a = generate();
  const st = { picks: 0, swaps: 0, shifts: 0, frac: 0, cnt: 0 };
  const t0 = Date.now();
  climbing(a, st, false);
  console.log(name.padEnd(18) + 'sorted: ' + isSorted(a) + '  picks/elem: ' + (st.picks / n).toFixed(2) +
              '  ms: ' + (Date.now() - t0));
}
