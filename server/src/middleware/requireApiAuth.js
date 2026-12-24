function requireApiAuth(req, res, next) {
  const configuredKey = (
    process.env.PUENTE_API_KEY ||
    process.env.INTERNAL_API_KEY ||
    ''
  ).trim();

  if (!configuredKey) {
    if (process.env.NODE_ENV === 'production') {
      return res.status(503).json({
        ok: false,
        error: 'Server API key is not configured for protected endpoints.',
      });
    }
    return next();
  }

  const headerKey = (req.headers['x-api-key'] || '').trim();
  const authHeader = (req.headers.authorization || '').trim();
  const bearerKey = authHeader.startsWith('Bearer ')
    ? authHeader.slice(7).trim()
    : '';

  if (headerKey !== configuredKey && bearerKey !== configuredKey) {
    return res.status(401).json({
      ok: false,
      error: 'Unauthorized: valid x-api-key or Bearer token is required.',
    });
  }

  return next();
}

module.exports = requireApiAuth;
