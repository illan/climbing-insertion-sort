// Numerical checks of the analysis of the climbing insertion sort.
// Run with: node analysis.js
//
// Part 1: solve the exact recurrences for the climb on random input and compare
//         with the closed forms in the limit of large m:
//           picks per element   -> e - 1
//           swaps per element   -> e - 2
//           final rank / m      -> e - 2   (fraction of larger elements: 3 - e)
//
//         m = i + 1 is the size of the unsorted prefix, r the rank of x in it
//         (1 = smallest, m = largest), assumed uniform; values are distinct.
//         Pick j uniformly among the other m - 1 elements:
//           smaller (prob. (r-1)/(m-1))  -> stop at rank r
//           larger  (prob. (m-r)/(m-1))  -> swap, new rank uniform in r+1..m
//           E[r] = ((r-1)/(m-1)) * r + (1/(m-1)) * sum_{k>r} E[k],   E[m] = m
//           P[r] = 1 + (1/(m-1)) * sum_{k>r} P[k],                   P[m] = 1
//           S[r] = (m-r)/(m-1) + (1/(m-1)) * sum_{k>r} S[k],         S[m] = 0
//
// Part 2: check the identity behind the saving in shifts:
//           total shifts = sum over steps of (number of elements of the unsorted
//                          prefix still larger than x when x is inserted)
//                          + (number of elements larger than the original last element)
//         Classic insertion sort has about half of the prefix larger than x
//         (n^2/4 shifts); the climb leaves a fraction 3 - e (about 0.282),
//         giving (3 - e)/2 * n^2 (about 0.1409 n^2).
'use strict';

// --- Part 1: recurrences ------------------------------------------------------
console.log('=== 1) Recurrences, averaged over r uniform in 1..m ===');
for (const m of [100, 1000, 5000]) {
  const E = new Float64Array(m + 2), P = new Float64Array(m + 2), S = new Float64Array(m + 2);
  E[m] = m; P[m] = 1; S[m] = 0;
  let sumE = E[m], sumP = P[m], sumS = S[m];           // running sums of E[k], P[k], S[k] for k > r
  for (let r = m - 1; r >= 1; r--) {
    E[r] = ((r - 1) / (m - 1)) * r + sumE / (m - 1);
    P[r] = 1 + sumP / (m - 1);
    S[r] = (m - r) / (m - 1) + sumS / (m - 1);
    sumE += E[r]; sumP += P[r]; sumS += S[r];
  }
  let aE = 0, aP = 0, aS = 0;
  for (let r = 1; r <= m; r++) { aE += E[r]; aP += P[r]; aS += S[r]; }
  console.log(`m=${m}: picks=${(aP / m).toFixed(4)}  swaps=${(aS / m).toFixed(4)}  ` +
              `final rank/m=${(aE / m / m).toFixed(4)}  fraction larger than x=${(1 - aE / m / m).toFixed(4)}`);
}
console.log(`theory: e-1=${(Math.E - 1).toFixed(4)}  e-2=${(Math.E - 2).toFixed(4)}  ` +
            `3-e=${(3 - Math.E).toFixed(4)}  (3-e)/2=${((3 - Math.E) / 2).toFixed(4)}`);

// --- Part 2: shift identity ---------------------------------------------------
function run(n) {
  // random permutation of 0..n-1 (distinct values)
  const a = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  const last = a[n - 1];            // the original last element is the initial sorted suffix
  let shifts = 0, larger = 0;
  for (let i = n - 2; i >= 0; i--) {
    let x = a[i];
    while (i > 0) {
      const j = Math.floor(Math.random() * i);
      if (a[j] > x) { a[i] = a[j]; a[j] = x; x = a[i]; } else break;
    }
    for (let t = 0; t < i; t++) if (a[t] > x) larger++;   // elements still larger than x in the prefix
    let k = i;
    while (k + 1 < n && a[k + 1] < x) { a[k] = a[k + 1]; k++; shifts++; }
    a[k] = x;
  }
  const extra = (n - 1) - last;     // elements larger than the original last element
  return { shifts, larger, extra, holds: shifts === larger + extra };
}

console.log('\n=== 2) Identity: shifts = sum(larger than x) + extra ===');
console.log('n'.padEnd(6) + 'shifts'.padStart(10) + 'sum larger'.padStart(12) + 'extra'.padStart(8) +
            'identity'.padStart(10) + 'shifts/n^2'.padStart(12));
for (const n of [50, 500, 2000, 4000]) {
  for (let r = 0; r < 3; r++) {
    const q = run(n);
    console.log(String(n).padEnd(6) + String(q.shifts).padStart(10) + String(q.larger).padStart(12) +
                String(q.extra).padStart(8) + String(q.holds).padStart(10) + (q.shifts / (n * n)).toFixed(4).padStart(12));
  }
}
