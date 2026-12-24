# @puente/bindings

Generated TypeScript bindings for the **PurposeVault** Soroban contract.

## ⚠️ `src/index.ts` is generated — never hand-edit it

It is produced verbatim by the Stellar CLI from the contract's on-chain spec.
Any manual edit will be silently destroyed the next time the bindings are
regenerated. To change the interface, change the contract, redeploy, and
regenerate.

`package.json` and this README are the only hand-maintained files here:
the generator names the package after its output directory (`bindings`) and
emits generic boilerplate, neither of which fits this monorepo.

## What this is bound to

| Field       | Value                                                              |
| ----------- | ------------------------------------------------------------------ |
| Contract ID | `CBMB2OCWSTAWBQ62AQ2MOE7QPPP22RTMETVB5E5DE6KIDUFA4U7UOS76`         |
| WASM hash   | `4f5d65eb96c807bde004725aad593bdf47444071f8b3843b04607638609cd25e` |
| Network     | Stellar Testnet (`Test SDF Network ; September 2015`)              |

The contract ID and network passphrase are embedded in the generated
`networks.testnet` constant, so consumers do not need to supply them.

Full deployment record: [`contracts/purpose-vault/DEPLOYMENT.md`](../../contracts/purpose-vault/DEPLOYMENT.md).

## Regenerating

Rust and Stellar tooling **only works inside WSL Ubuntu** on this machine —
Windows Application Control blocks `stellar.exe` and `cargo` with
`os error 4551`. Write a script and run it; do not inline a `&&` chain into
`wsl ... bash -lc`, which silently produces no output and still exits 0.

```bash
stellar contract bindings typescript \
  --network testnet \
  --contract-id CBMB2OCWSTAWBQ62AQ2MOE7QPPP22RTMETVB5E5DE6KIDUFA4U7UOS76 \
  --output-dir packages/bindings \
  --overwrite
```

Then restore the two hand-maintained files (the generator overwrites both):
set `package.json` back to `@puente/bindings` / `private: true` with the
`typecheck` script, and restore this README.

> The CLI prints a deprecation warning: `stellar contract bindings typescript`
> is deprecated in favour of the JavaScript Stellar SDK's own CLI. It still
> works and remains the official Stellar-shipped generator, but expect this
> command to need replacing before long.

## Exported contract methods

Nine callable methods, plus a static `deploy` covering the constructor:

| Method          | Signature (TS argument object)                                   | Returns                               |
| --------------- | ---------------------------------------------------------------- | ------------------------------------- |
| `create_bridge` | `{ sender, recipient, buckets }`                                 | `Result<u64>` — new bridge id         |
| `get_bridge`    | `{ bridge_id }`                                                  | `Result<Bridge>`                      |
| `spend`         | `{ recipient, bridge_id, bucket_id, destination, amount }`       | `Result<void>`                        |
| `request_spend` | `{ recipient, bridge_id, bucket_id, destination, amount, memo }` | `Result<u64>` — request id            |
| `approve_spend` | `{ sender, bridge_id, request_id }`                              | `Result<void>`                        |
| `set_allowlist` | `{ recipient, bridge_id, bucket_id, merchants }`                 | `Result<void>`                        |
| `reclaim`       | `{ sender, bridge_id, bucket_id }`                               | `Result<void>`                        |
| `quote_local`   | `{ bridge_id, bucket_id }`                                       | `Result<LocalQuote>`                  |
| `usdc_token`    | _(none)_                                                         | `Result<string>` — the configured SAC |
| `Client.deploy` | `{ usdc_token }`                                                 | a new contract instance               |

Also exported: the `Bridge`, `Bucket`, `BridgeMeta`, `BucketInput` and
`LocalQuote` types, the `Rule` union (`Free` / `MerchantLocked` /
`ApprovalRequired`), and the `ContractError` map of codes 1–21.

**All amounts are USDC base units — 7 decimals, so 1 USDC = `10_000_000`.**

`quote_local` always fails with `#15 MissingOraclePrice` on the current
deployment; no oracle is configured. That is deliberate fail-closed
behaviour, not a bug in these bindings.

## Usage

```ts
import { Client, networks } from "@puente/bindings";

const client = new Client({
  ...networks.testnet,
  rpcUrl: "https://soroban-testnet.stellar.org/",
  publicKey: callerPublicKey,
});

const tx = await client.get_bridge({ bridge_id: 1n });
console.log(tx.result);
```

Read-only calls can be simulated directly; state-changing calls
(`create_bridge`, `spend`, `reclaim`, …) require `signAndSend()` and the
authorizing account's signature.

Build before consuming — the package exports `./dist/index.js`:

```bash
pnpm --filter @puente/bindings build
```
