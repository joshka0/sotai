# Authorization scale gate

Run: 2026-10-22T17:18:22.255Z. Source under test: `911e525c1995090afbe92d8318eeb2217db355af`. Command: `npm run gate:authz-scale`.

Result: PASS. Pages reached: 5000 of 5000. Measured time: 127 s of 900 s.

Machine: 16 CPUs, load average 20.6 / 22.0 / 17.7 at start and 20.9 / 21.7 / 18.2 at end. Other agents share this machine.

| Measure | Value | Threshold |
|---|---|---|
| Create, last 100 before 1000 pages | p50 19.1 ms, p95 33 ms, max 95.7 ms | none |
| Create, last 100 before 2500 pages | p50 19.6 ms, p95 65.6 ms, max 390.4 ms | none |
| Create, last 100 before 5000 pages | p50 21.1 ms, p95 36.5 ms, max 190.8 ms | p95 < 200 ms |
| `GET /api/pages/:id` by a viewer, 300 reads at 5000 pages | p50 4.7 ms, p95 10.9 ms, max 34.6 ms | p95 < 50 ms |
| `GET /api/nodes/:id` by a viewer, 300 reads at 5000 pages | p50 3.1 ms, p95 6.2 ms, max 35.3 ms | none |
| Control: outsider reads a page | 404 | 404 |

Failures:

- none

Create curve (each row: the 250 creates that end at that size):

| Pages | p50 ms | p95 ms | max ms | Elapsed s |
|---:|---:|---:|---:|---:|
| 250 | 15.8 | 25.5 | 190.3 | 6 |
| 500 | 18.5 | 45.9 | 170.5 | 11 |
| 750 | 20.3 | 55.9 | 213.8 | 18 |
| 1000 | 19.5 | 37 | 98.6 | 24 |
| 1250 | 19.3 | 35.5 | 123.4 | 29 |
| 1500 | 20.1 | 34.7 | 117.7 | 35 |
| 1750 | 22 | 32.7 | 125.1 | 42 |
| 2000 | 18.1 | 37.9 | 131.6 | 47 |
| 2250 | 19.1 | 40 | 589.9 | 54 |
| 2500 | 20.1 | 61.2 | 390.4 | 60 |
| 2750 | 18.5 | 66.5 | 240.1 | 67 |
| 3000 | 16.7 | 40.6 | 213.4 | 72 |
| 3250 | 16.8 | 24.4 | 162.4 | 77 |
| 3500 | 17.4 | 30.9 | 143.3 | 82 |
| 3750 | 18.8 | 39.8 | 116.7 | 88 |
| 4000 | 21.3 | 65.7 | 194.7 | 95 |
| 4250 | 23.4 | 77 | 257.4 | 103 |
| 4500 | 22.6 | 49.9 | 117.3 | 109 |
| 4750 | 23.7 | 43.4 | 168.4 | 117 |
| 5000 | 23.1 | 48.3 | 207.5 | 124 |

Read samples (30 reads of each route by the viewer every 500 pages):

| Pages | page p50 ms | page p95 ms | node p50 ms | node p95 ms |
|---:|---:|---:|---:|---:|
| 500 | 3.3 | 4.8 | 2.1 | 2.9 |
| 1000 | 3.2 | 4.8 | 2.1 | 3 |
| 1500 | 4.5 | 6 | 3 | 4 |
| 2000 | 3.8 | 5.3 | 2.4 | 3.3 |
| 2500 | 3.5 | 15.8 | 2.1 | 9.2 |
| 3000 | 3 | 4.1 | 2 | 2.5 |
| 3500 | 3 | 3.8 | 2 | 3 |
| 4000 | 3.5 | 4.9 | 2.4 | 3.7 |
| 4500 | 5.4 | 7.1 | 3.6 | 4.7 |
