# PurposeVault — Deployment Record

> Every value in this file was read back from the live network or produced by
> the build/deploy tooling. Nothing here is estimated or placeholder. No
> private keys, seeds, or credentials are recorded.

## Stellar Testnet — current deployment

| Field | Value |
|---|---|
| **Network** | Stellar Testnet |
| **Network passphrase** | `Test SDF Network ; September 2015` |
| **RPC** | `https://soroban-testnet.stellar.org/` |
| **Contract ID** | `CBMB2OCWSTAWBQ62AQ2MOE7QPPP22RTMETVB5E5DE6KIDUFA4U7UOS76` |
| **WASM hash** | `4f5d65eb96c807bde004725aad593bdf47444071f8b3843b04607638609cd25e` |
| **USDC SAC (constructor arg)** | `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA` |
| **Deployer (public)** | `GAM2NCUTORBSS5IBZUEDXSUV3A6OPHCWRUGCPJJVPUDG34QQRK5ZA5OK` |
| **CLI alias** | `purpose_vault_audited` |

### Transactions

| Step | Tx hash | Ledger | Closed at (UTC) |
|---|---|---|---|
| WASM upload | `8ae787e3df5ae001cbc709776aae2af83bcb5f46d99406f4ddb45aaa042cf684` | 6283234 | 2026-12-16T16:50:24Z |
| Deploy + constructor | `97a3351f5121d7ffc2bf4edd4a387a62f97d4b6b19053eeea15bfde50853863e` | 6283249 | 2026-12-16T16:51:39Z |

In Soroban the constructor executes inside the deploy transaction, so deploy
and initialization are the **same** atomic transaction — there is no separate
`initialize` call, and the contract cannot be observed uninitialized.

Explorer:
- <https://stellar.expert/explorer/testnet/contract/CBMB2OCWSTAWBQ62AQ2MOE7QPPP22RTMETVB5E5DE6KIDUFA4U7UOS76>
- <https://lab.stellar.org/r/testnet/contract/CBMB2OCWSTAWBQ62AQ2MOE7QPPP22RTMETVB5E5DE6KIDUFA4U7UOS76>

## USDC token verification

The constructor argument was **not** taken on trust. It was established four
independent ways:

1. **Issuer from authoritative docs.** Circle's official USDC test-network
   documentation lists the Stellar Testnet issuer as
   `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5`; Stellar's
   developer docs list the same issuer.
2. **SAC derived, not guessed.** `stellar contract id asset --asset
   USDC:GBBD47IF… --network testnet` deterministically derives
   `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA`.
3. **Network binding proven.** The same asset derived against the *mainnet*
   passphrase yields a different contract
   (`CAMXTUKKGSRVMA3QOQEQBEZO56DBEO4EEWJJVDGNGX2VWSNE5BDBGACQ`), confirming
   the deployed configuration is Testnet-bound and no mainnet address is in use.
4. **The contract self-identifies on-chain.** Read-only calls to the SAC return
   `symbol = "USDC"`, `name = "USDC:GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5"`,
   and `decimals = 7`. The issuer account's home domain is `centre.io`.

**USDC on Stellar has 7 decimals**, so 1 USDC = `10_000_000` base units. All
contract amounts are in base units.

> Testnet is full of impostor assets also coded `USDC` (a Horizon query returns
> dozens of unrelated issuers). Only the Circle issuer above is correct; never
> select a testnet USDC issuer by asset code alone.

## Build verification

| Check | Result |
|---|---|
| `cargo fmt --check` | pass |
| `cargo check --locked` | pass, zero warnings |
| `cargo test --locked` | pass — 89/89 |
| `stellar contract build` | pass — 33,964 bytes optimized (from 44,646) |
| `git diff --check` | pass |
| Local `sha256sum` of artifact | `4f5d65eb…c25e` — **identical** to the uploaded WASM hash and to the hash the network reports for the deployed instance |

Exported entrypoints confirmed on-chain (10): `__constructor`, `create_bridge`,
`get_bridge`, `spend`, `request_spend`, `approve_spend`, `set_allowlist`,
`reclaim`, `quote_local`, `usdc_token`.

### Toolchain

| Tool | Version |
|---|---|
| `stellar` CLI | 30.0.1 (`f2a7b74175c34585f3b30a1abf42a2d41cbcc390`) |
| `stellar-xdr` | 30.0.0 |
| `soroban-sdk` | pinned `=30.0.0` |
| `rustc` / `cargo` | 1.97.1 |
| Build target | `wasm32v1-none` |

Release profile (workspace root `Cargo.toml`): `opt-level="z"`,
`overflow-checks=true`, `panic="abort"`, `codegen-units=1`, `lto=true`.

## Post-deployment end-to-end verification

Executed against the live deployment using **real Circle Testnet USDC**
(obtained via a testnet DEX path payment — no faucet or mainnet funds).
Accounts: sender = deployer, recipient =
`GBM7FMMKPIL62E6H6SQFC2DA3AJOUSHIHBSRAPFGF67EXTCPBSQLGTQM`.

| # | Action | Tx / result |
|---|---|---|
| 1 | `create_bridge` — 1 Free bucket, 10 USDC, 150 s expiry | `a33fd5bf4dbbfffd15f6526338a3192438180aafe7ba444a77f686edbcf44056` — SAC `transfer` event 10 USDC sender → contract; `BridgeCreated` (bridge_id 1) |
| 2 | `get_bridge(1)` | `allocated=100000000, remaining=100000000, spent_total=0, reclaimed_total=0`; `meta.token` = the configured SAC |
| 3 | `quote_local(1,0)` | `Error(#15) MissingOraclePrice` — **fails closed**, as designed |
| 4 | `spend` 4 USDC → recipient | `5d7c8418935553ee6a4edf5b678798c91e3721476ed66ad5ee19d8422c0a69d4` — SAC `transfer` contract → recipient; `Spent` event |
| 5 | Balances after spend | contract `60000000`, recipient `40000000` — exact |
| 6 | `reclaim` by **recipient** (negative test) | `Error(#1) Unauthorized` — authorization boundary holds on-chain |
| 7 | `reclaim` by sender after expiry | `48386fe9037b554a9666c0e64afed9a95deb3c3b97c234654321d2072fd73dfa` — SAC `transfer` 6 USDC contract → sender; `Reclaimed` event |
| 8 | Contract balance after reclaim | `0` — nothing stranded |
| 9 | Duplicate `reclaim` | `Error(#12) BucketReclaimed` — double-reclaim prevented on-chain |
| 10 | Final `get_bridge(1)` | `allocated=100000000, remaining=0, spent_total=40000000, reclaimed_total=60000000, reclaimed=true` |

**Accounting invariant verified on-chain at every stage:**
`allocated == remaining + spent_total + reclaimed_total`
→ final: `100000000 == 0 + 40000000 + 60000000` ✅

**Custody reconciliation:** the contract's USDC balance equalled the bucket's
`remaining` at every checkpoint (100000000 → 60000000 → 0), confirming funds
genuinely moved and were never merely book-kept.

## Known limitations of this deployment

- **`quote_local` is non-functional by design.** No oracle is configured, so it
  always returns `MissingOraclePrice` (#15). It performs no token calls and
  cannot affect balances. Live FX conversion still needs: the Reflector
  contract address, its per-currency feed identifiers, confirmation of its
  price-decimals convention, and a product decision on the staleness threshold
  (currently a placeholder `300 s`).
- **Buckets created without an `expiry` can never be reclaimed.** This is the
  specified behaviour, but it means such funds are permanently unrecoverable if
  the recipient never spends them. Pending product sign-off.

## Prior deployment (superseded — do not use)

A different, earlier contract was deployed on 2026-12-12 under the CLI alias
`purpose_vault`:

- `CCBMFGARYTTBOVXBZNUD6NMRLVFQ7MGXF5MOAXUK3CBZO75EL2NC5VBQ`

It is **not** this audited contract and has a materially different, weaker
interface — verified by querying its on-chain spec:

- `create_bridge(sender, recipient, token, buckets)` accepts the token as a
  **caller-supplied parameter**, so a caller could point a bridge at an
  arbitrary token. The audited contract takes the token only from immutable
  constructor configuration.
- `spend(bridge_id, bucket_id, to, amount, memo)`, `reclaim(bridge_id,
  bucket_id)` and `approve_spend(bridge_id, request_id)` take **no
  authenticating address**, so they lack the sender/recipient identity checks
  the audited contract enforces.

The alias was deliberately left intact and a new alias
(`purpose_vault_audited`) was used, so neither deployment overwrote the other.
Clients must target the contract ID at the top of this file.
