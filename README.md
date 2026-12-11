# Puente

Send money with a purpose. Senders split USDC into labelled spending buckets
(Free / MerchantLocked / ApprovalRequired) for a recipient, enforced by the
`PurposeVault` Soroban contract. Built for the Stellar "Build Your Bridge"
hackathon (team DUNE DEV).

## Status

Ground-zero scaffold. No contract logic, no frontend, no backend yet — this
commit establishes the monorepo foundation only.

## Structure

```
contracts/purpose-vault/   Soroban contract crate (Aryan) — no logic yet
packages/bindings/         Generated TS bindings (Aryan) — placeholder only
packages/shared/           Shared types.ts + config.ts (Aryan-approved edits)
web/                        Frontend (Ankit) — not yet implemented
server/                     Backend (Ayush) — not yet implemented
```

## Ownership

- **Aryan** — `/contracts`, `/packages/bindings`
- **Ankit** — `/web`
- **Ayush** — `/server`
- **`/packages/shared`** — anyone may propose, but only Aryan approves

Never redefine a type from `@puente/shared` locally in `/web` or `/server`.
Never hard-code RPC URLs, asset codes, or contract IDs — they belong in
`@puente/shared`'s `config.ts`.

## Tooling

- pnpm workspaces only — never npm or yarn.
- Node 20 LTS (see `.nvmrc`).
- TypeScript strict mode in `/web` and `/server`.
- Rust workspace at the repo root; `contracts/purpose-vault` is its only
  member for now.

## Pending decisions (need Aryan)

Dependency versions were pinned by Aryan on Dec 9, but that pin was never
committed to this repo (it was empty before this scaffold), so the exact
versions could not be recovered from history. Nothing below was guessed or
installed — these are open decisions, not defaults:

- `soroban-sdk` version for `contracts/purpose-vault/Cargo.toml`
- `@stellar/stellar-sdk` version for `/web` and `/server`
- Next.js 14.x exact version for `/web`
- Express version for `/server`
- TypeScript / ESLint / Prettier tooling versions (needed before
  `pnpm install` can produce a real lockfile)
- Stellar CLI version used for `stellar contract bindings typescript`

Once versions are confirmed, add them to the relevant `package.json` /
`Cargo.toml` and run `pnpm install` to generate the root lockfile.

## Scripts (root)

```
pnpm build          # pnpm -r --if-present run build
pnpm test           # pnpm -r --if-present run test
pnpm lint           # pnpm -r --if-present run lint
pnpm format         # prettier --write .
pnpm format:check   # prettier --check .
```

These will no-op per-package until each package defines the corresponding
script and the relevant tooling is installed.
