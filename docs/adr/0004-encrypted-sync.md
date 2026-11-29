# ADR 0004: Encrypted sync with a recovery code

- Status: accepted
- Date: 2026-11-29

## Context

One person logs workouts on a phone and reviews progress on a laptop. Both must keep working
offline (ADR 0002), end with the same data, and the server that relays changes must not be able
to read workouts or body weight. There is one user, so the design can be small, but it must not
lose a workout logged offline on one device while a template is edited on the other.

## Decision

### What travels

- The unit of sync is an **aggregate**: a workout with its exercises and sets, a template with its
  rows, or a single exercise, body weight or setting row (ADR 0003). An aggregate always arrives
  whole.
- Triggers on every synced table write the aggregate's type and id to a local `sync_outbox`. The
  code that writes data does not change. Changes applied from another device run with
  `SET LOCAL fit.applying = 'on'`, which the triggers skip.
- Each aggregate has a **hybrid logical clock** (wall time, counter, device id) encoded as a
  fixed-width string, so comparing strings compares clocks. The version with the later clock wins,
  a deletion included. Every device applies the same rule, so all converge whatever order changes
  arrive in (property-tested in `@fit/sync`).
- Theme and language stay on each device and do not sync.

### Keys

- A random 256-bit **data key** encrypts every batch: JSON, gzipped, then AES-256-GCM under a fresh
  96-bit IV.
- A **recovery code** of 128 random bits, shown once as 26 base32 characters, is the only secret the
  user keeps. HKDF-SHA-256 derives two values from it:
  - a key that wraps the data key (AES-KW); the server stores only the wrapped data key;
  - an auth token sent as `Authorization: Bearer`; the server stores only its SHA-256.
- 128 bits of entropy make a slow key derivation unnecessary.
- A passkey can be added later: it wraps the same data key, and nothing else changes.
- Each device keeps the data key and the recovery code next to the data it already stores in plain
  form, so the code can be shown again to add a device.

### Server

- A few functions next to the static app: create a space (needs `SIGNUP_CODE`, so strangers cannot
  store data), fetch the wrapped key, push a batch (up to 1 MB), pull batches after a sequence
  number, and upload or download a snapshot.
- Three tables: `spaces` (auth hash, wrapped key), `changes` (sequence, device, IV, ciphertext) and
  `snapshots`. The server orders and stores ciphertext and nothing else. Handlers take a small SQL
  interface, so tests run them on PGlite and production on Postgres.

### Devices

- The first device uploads a snapshot of every aggregate. A new device unwraps the data key with
  the recovery code, downloads the snapshot, then pulls later changes. A device that already has
  data must choose to replace it, after a backup download. Two datasets are never merged.
- Push a few seconds after each write; pull when the app opens, when the tab becomes visible and
  every five minutes.

## Consequences

- Phone and laptop share one dataset, each usable offline; the cloud copy is unreadable without
  the recovery code. Losing the code means the cloud copy is lost; each device keeps its data.
- The server sees the number of devices and the time and size of each batch, so it can infer when
  workouts happen. It never sees exercises, loads, notes or body weight.
- Two edits of the same aggregate on two devices between syncs keep only the later one. With one
  person, this is rare.

## Alternatives

- **Snapshots only**: smallest, but an offline workout and a template edit made between two syncs
  lose one of them.
- **Row-level last write wins**: can deliver half a workout.
- **CRDTs**: merge every field, at the cost of a second data model beside SQL.
- **Passkeys from the start**: more code (WebAuthn, PRF, sessions) for one user; kept for later.
