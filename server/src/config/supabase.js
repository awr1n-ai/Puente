// Supabase client — created LAZILY.
//
// This module used to call createClient() at import time, which threw
// "supabaseUrl is required" whenever credentials were absent and took the
// whole Express app down with it — including the on-chain /api/contract
// routes, which need no database at all.
//
// Creation is now deferred to the first actual query. Supabase-backed
// endpoints guard themselves with requireSupabase and return 503 when it is
// unconfigured; they never pretend a write succeeded. Behaviour with valid
// credentials is unchanged.
require("dotenv").config();

const { createClient } = require("@supabase/supabase-js");

function supabaseUrl() {
  return process.env.SUPABASE_URL;
}

function supabaseKey() {
  return process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_PUBLISHABLE_KEY;
}

/** True when both a URL and a key are present. */
function isSupabaseConfigured() {
  return Boolean(supabaseUrl() && supabaseKey());
}

let client;

/**
 * The Supabase client, created on first use.
 *
 * Throws if credentials are missing — callers must either sit behind
 * requireSupabase or check isSupabaseConfigured() first. Throwing is
 * deliberate: silently returning a null client is how "the write silently did
 * nothing" bugs happen.
 */
function getSupabase() {
  if (!isSupabaseConfigured()) {
    throw new Error(
      "Supabase is not configured. Set SUPABASE_URL and SUPABASE_SECRET_KEY (or SUPABASE_PUBLISHABLE_KEY).",
    );
  }
  client = client || createClient(supabaseUrl(), supabaseKey());
  return client;
}

/** Test seam: forget the memoised client so env changes take effect. */
function resetSupabaseClient() {
  client = undefined;
}

module.exports = { getSupabase, isSupabaseConfigured, resetSupabaseClient };
