// Root ESLint flat config.
//
// Intentionally minimal: TypeScript-aware rules (@typescript-eslint/*) and any
// framework-specific presets (eslint-config-next, etc.) are NOT wired in yet
// because their exact versions were not recoverable from repo history and
// have not been confirmed by Aryan. See README.md "Pending decisions".
export default [
  {
    ignores: ["**/node_modules/**", "**/.next/**", "**/dist/**", "**/target/**"],
  },
  {
    rules: {},
  },
];
