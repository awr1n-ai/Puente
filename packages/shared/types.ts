// Single source of truth for Puente's contract + API types.
//
// Owned by Aryan — changes here require his approval (see repo README,
// "Folder ownership"). Never redefine these types inside /web or /server;
// import from "@puente/shared" instead.
//
// Everything below is a placeholder. The frozen PurposeVault interface
// (create_bridge, spend, request_spend, approve_spend, set_allowlist,
// reclaim, get_bridge, quote_local) and its types are approved but not
// yet implemented in the contract, so the concrete shapes are TODOs here
// too — they must mirror the contract exactly once it exists.

// ---- Contract core types (mirror PurposeVault Soroban contract) ----

// TODO(Aryan): define once the contract's Bucket type is implemented.
export type Bucket = unknown;

// TODO(Aryan): define once the contract's BucketInput type is implemented.
export type BucketInput = unknown;

// TODO(Aryan): define once the contract's Bridge type is implemented.
export type Bridge = unknown;

// TODO(Aryan): define once the contract's Rule enum is implemented.
// Expected variants: Free | MerchantLocked | ApprovalRequired
export type Rule = unknown;

// TODO(Aryan): define once the contract's SpendRequest type is implemented.
export type SpendRequest = unknown;

// TODO(Aryan): define once the contract's ContractError enum is implemented.
export type ContractError = unknown;

// ---- API request types (web <-> server) ----
// TODO(Ankit/Ayush, Aryan-approved): add as endpoints are built.

// ---- API response types (web <-> server) ----
// TODO(Ankit/Ayush, Aryan-approved): add as endpoints are built.
