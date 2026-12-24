// Tests for the lazy Supabase client and the requireSupabase guard.
//
// The whole point: the Express app must boot and serve the on-chain
// /api/contract routes when Supabase credentials are absent, while
// Supabase-backed endpoints say so explicitly instead of pretending to work.

const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");

const SUPABASE_ENV = ["SUPABASE_URL", "SUPABASE_SECRET_KEY", "SUPABASE_PUBLISHABLE_KEY"];

function clearSupabaseEnv() {
  const saved = {};
  for (const key of SUPABASE_ENV) {
    saved[key] = process.env[key];
    delete process.env[key];
  }
  return saved;
}

function restoreEnv(saved) {
  for (const [key, value] of Object.entries(saved)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}

test("isSupabaseConfigured is false when credentials are absent", () => {
  const saved = clearSupabaseEnv();
  try {
    const { isSupabaseConfigured, resetSupabaseClient } = require("../src/config/supabase");
    resetSupabaseClient();
    assert.equal(isSupabaseConfigured(), false);
  } finally {
    restoreEnv(saved);
  }
});

test("requiring the supabase config module does not throw without credentials", () => {
  const saved = clearSupabaseEnv();
  try {
    // The original module called createClient() at import time and threw
    // "supabaseUrl is required", taking the entire server down.
    assert.doesNotThrow(() => {
      delete require.cache[require.resolve("../src/config/supabase")];
      require("../src/config/supabase");
    });
  } finally {
    restoreEnv(saved);
  }
});

test("getSupabase throws a clear error rather than returning a dud client", () => {
  const saved = clearSupabaseEnv();
  try {
    const { getSupabase, resetSupabaseClient } = require("../src/config/supabase");
    resetSupabaseClient();
    assert.throws(() => getSupabase(), /Supabase is not configured/);
  } finally {
    restoreEnv(saved);
  }
});

test("isSupabaseConfigured is true once a URL and key are present", () => {
  const saved = clearSupabaseEnv();
  try {
    process.env.SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SECRET_KEY = "test-key-not-a-real-secret";

    const { isSupabaseConfigured, resetSupabaseClient } = require("../src/config/supabase");
    resetSupabaseClient();
    assert.equal(isSupabaseConfigured(), true);
  } finally {
    restoreEnv(saved);
  }
});

test("a key without a URL is still treated as unconfigured", () => {
  const saved = clearSupabaseEnv();
  try {
    process.env.SUPABASE_SECRET_KEY = "test-key-not-a-real-secret";
    const { isSupabaseConfigured, resetSupabaseClient } = require("../src/config/supabase");
    resetSupabaseClient();
    assert.equal(isSupabaseConfigured(), false);
  } finally {
    restoreEnv(saved);
  }
});

test("requireSupabase returns 503 with a machine-readable code", async () => {
  const saved = clearSupabaseEnv();
  try {
    delete require.cache[require.resolve("../src/config/supabase")];
    delete require.cache[require.resolve("../src/middleware/requireSupabase")];
    const requireSupabase = require("../src/middleware/requireSupabase");

    const app = express();
    app.get("/guarded", requireSupabase, (_req, res) => res.json({ ok: true, reached: true }));

    const server = await new Promise((resolve) => {
      const s = app.listen(0, "127.0.0.1", () => resolve(s));
    });

    try {
      const res = await fetch(`http://127.0.0.1:${server.address().port}/guarded`);
      const body = await res.json();

      assert.equal(res.status, 503);
      assert.equal(body.ok, false);
      assert.equal(body.code, "SUPABASE_NOT_CONFIGURED");
      // Must not have reached the handler — no silent pretend-success.
      assert.equal(body.reached, undefined);
      assert.match(body.detail, /\/api\/contract/);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  } finally {
    restoreEnv(saved);
  }
});

test("requireSupabase passes the request through when configured", async () => {
  const saved = clearSupabaseEnv();
  try {
    process.env.SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SECRET_KEY = "test-key-not-a-real-secret";

    delete require.cache[require.resolve("../src/config/supabase")];
    delete require.cache[require.resolve("../src/middleware/requireSupabase")];
    const requireSupabase = require("../src/middleware/requireSupabase");

    const app = express();
    app.get("/guarded", requireSupabase, (_req, res) => res.json({ ok: true, reached: true }));

    const server = await new Promise((resolve) => {
      const s = app.listen(0, "127.0.0.1", () => resolve(s));
    });

    try {
      const res = await fetch(`http://127.0.0.1:${server.address().port}/guarded`);
      const body = await res.json();
      assert.equal(res.status, 200);
      assert.equal(body.reached, true);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  } finally {
    restoreEnv(saved);
    delete require.cache[require.resolve("../src/config/supabase")];
    delete require.cache[require.resolve("../src/middleware/requireSupabase")];
  }
});
