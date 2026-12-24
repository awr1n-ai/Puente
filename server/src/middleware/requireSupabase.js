// Guards endpoints that genuinely need the database.
//
// Returns 503 with an explicit configuration error rather than letting the
// request fail deep inside the Supabase client — and rather than returning a
// misleading success. Routes that touch no database (notably /api/contract)
// must NOT use this.
const { isSupabaseConfigured } = require("../config/supabase");

function requireSupabase(req, res, next) {
  if (!isSupabaseConfigured()) {
    return res.status(503).json({
      ok: false,
      error:
        "This endpoint requires Supabase, which is not configured on this server. Set SUPABASE_URL and SUPABASE_SECRET_KEY (or SUPABASE_PUBLISHABLE_KEY).",
      code: "SUPABASE_NOT_CONFIGURED",
      detail:
        "On-chain endpoints under /api/contract do not depend on Supabase and remain available.",
    });
  }
  return next();
}

module.exports = requireSupabase;
