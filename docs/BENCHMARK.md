# Model report

Run `python evaluate.py`. Seed 137 generates 160 chronological families for each context. Each persona sees the same feature pairs but follows a different hidden linear utility. Families 0–95 are available for training. Families 96–159 supply 64 held-out trials per context. Reversed copies are used for symmetry checks only and stay with their original pair. No tuning uses the later families.

The initial model uses the first four eligible lessons. The personal model uses all eligible early lessons. Every method defers below an absolute margin of 0.20. Agreement divides correct calls by issued calls. Coverage divides issued calls by feasible A/B outcomes. Budget cases are counted first. Ties and skips are then excluded. Generated scores are deterministic for a fixed seed.

| Persona | Context | Method | Agreement | Coverage | Deferred | Ties | Skips | Budget cases |
|---|---|---|---:|---:|---:|---:|---:|---:|
| explorer | projects | rule | 84.1% | 78.6% | 12 | 0 | 2 | 6 |
| explorer | projects | initial | 77.1% | 85.7% | 8 | 0 | 2 | 6 |
| explorer | projects | personal (84) | 100.0% | 98.2% | 1 | 0 | 2 | 6 |
| explorer | courses | rule | 81.4% | 79.6% | 11 | 1 | 2 | 7 |
| explorer | courses | initial | 90.0% | 74.1% | 14 | 1 | 2 | 7 |
| explorer | courses | personal (79) | 100.0% | 96.3% | 2 | 1 | 2 | 7 |
| pragmatist | projects | rule | 79.5% | 78.6% | 12 | 0 | 2 | 6 |
| pragmatist | projects | initial | 76.9% | 69.6% | 17 | 0 | 2 | 6 |
| pragmatist | projects | personal (86) | 100.0% | 96.4% | 2 | 0 | 2 | 6 |
| pragmatist | courses | rule | 81.4% | 79.6% | 11 | 1 | 2 | 7 |
| pragmatist | courses | initial | 97.6% | 75.9% | 13 | 1 | 2 | 7 |
| pragmatist | courses | personal (77) | 100.0% | 96.3% | 2 | 1 | 2 | 7 |

## One correction

Choose the first mistaken project call after warm-up in the training prefix. Teach it through the real journal, compare the same later families, then withdraw the example. Cells show agreement / coverage.

| Persona | Lesson | Before | Taught | Withdrawn | Courses before and after |
|---|---:|---|---|---|---|
| explorer | 22 | 94.3% / 94.6% | 100.0% / 96.4% | 94.3% / 94.6% | 90.0% / 74.1% |
| pragmatist | 6 | 68.2% / 78.6% | 84.4% / 80.4% | 68.2% / 78.6% | 97.6% / 75.9% |

The separate course model was unchanged in both runs. No infeasible recommendation, invalid training label or score-sign reversal failure was observed. [Raw counts and correction snapshots](results.json) include issued and correct counts.

**Interpretation** · The explorer's first four lessons hurt agreement on project decisions even as coverage rose. The full model matches the script closely because the synthetic preferences are linear, stable and use the same four features the learner sees. A real reviewer may change priorities or use omitted features. A four-example minimum enables a demonstration. It gives no reliability guarantee. No real-user pilot data is included.
