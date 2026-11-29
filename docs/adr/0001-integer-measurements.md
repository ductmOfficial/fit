# ADR 0001: Integer measurements and unit conversion

- Status: accepted
- Date: 2026-11-29

## Context

Loads are entered in kilograms or pounds, and the same history must read correctly in either
unit. Floating-point values drift when they are added, compared or converted back and forth, and
a PR that appears or disappears because of a rounding error would be worse than no PR at all.
Sync (ADR to come) also compares values from different devices, which must agree exactly.

## Decision

- Store every measurement as an integer in the smallest unit: **grams** for load and body weight,
  **metres** for distance, **seconds** for time, **millimetres** for body measurements. RPE is
  stored as tenths (8.5 → 85).
- Convert at the edges only, in `@fit/core`:
  - `toGrams(value, unit)` rounds to the nearest gram; one pound is exactly 453.59237 g.
  - `displayMass(grams, unit)` shows one decimal place.
  - Property tests check that any value typed with one decimal place (0–1000) shows unchanged after
    a round trip through storage, in both units.
- Load steps (2.5 kg or 5 lb by default) are a grid in the **display unit**. `stepLoad` moves to
  the next grid value; a stored load within one gram of a grid value counts as on the grid, because
  pound values are rounded to whole grams.
- Estimated one-rep max uses the Epley formula, `weight × (1 + reps / 30)`, rounded to whole grams.
  Sets above 12 reps give no estimate. Volume is load × reps of working sets, in gram-reps.

## Consequences

- Sums, comparisons and PRs are exact, and every device computes the same numbers.
- A load typed in pounds is stored to the nearest gram (at most 0.5 g away), which is invisible at
  one decimal place.
- Switching the display unit never rewrites stored data.

## Alternatives

- **Store the value with its unit** (225 lb as `225, "lb"`): exact for one unit, but every query
  that compares or sums across sets needs a conversion, and mixed histories are common after a
  unit switch.
- **Store decimal kilograms** (`numeric`): exact in Postgres, but JavaScript reads it as a string
  or a float, so the drift problem moves into the app.
- **Brzycki formula** for 1RM: close to Epley at 2–10 reps; Epley is the more common default.
