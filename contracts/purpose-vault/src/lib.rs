#![cfg_attr(not(test), no_std)]

//! PurposeVault Soroban contract — scaffolding only.
//!
//! No contract logic, storage, or error types are implemented yet. This
//! crate intentionally has no soroban-sdk dependency until Aryan confirms
//! the approved SDK version (see /Cargo.toml and root README).
//!
//! Planned module split (not yet created):
//!   - types.rs    Bridge, Bucket, BucketInput, Rule, SpendRequest
//!   - errors.rs   ContractError
//!   - storage.rs  ledger read/write helpers
//!   - contract.rs the 8 frozen entrypoint functions

#[cfg(test)]
mod tests {
    #[test]
    fn scaffold_compiles() {
        assert!(true);
    }
}
