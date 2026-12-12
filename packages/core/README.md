# @fit/core

Training calculations in plain TypeScript: no UI, no dependencies, no clock. Loads are whole grams
([ADR 0001](../../docs/adr/0001-integer-measurements.md)).

```ts
import {
  displayMass,
  estimateOneRepMax,
  stepLoad,
  suggestProgression,
  toGrams,
  totalVolume,
} from "@fit/core";

const load = toGrams(225, "lb"); // 102058
displayMass(stepLoad(load, "lb", 5, 1), "lb"); // 230
estimateOneRepMax(100_000, 5); // 116667 (Epley)
totalVolume([{ weightG: 100_000, reps: 5, kind: "working" }]); // 500000 gram-reps
suggestProgression(
  [
    { weightG: 60_000, reps: 12 },
    { weightG: 60_000, reps: 12 },
  ],
  { sets: 2, repsMin: 8, repsMax: 12 },
  "kg",
  2.5,
); // { fromG: 60000, toG: 62500, reps: 12, nextReps: 8 }
```

| Command              | What it does                       |
| -------------------- | ---------------------------------- |
| `pnpm build`         | Compiles to `dist/`                |
| `pnpm test`          | Runs the tests                     |
| `pnpm test:coverage` | Tests with a 95 % coverage minimum |
