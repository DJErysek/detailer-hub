// Lint rules for the whole repository: `npm run lint`.
// ESLint reads the code without running it and points out likely bugs
// (unused variables, wrong React hook usage…). Formatting is not its job.
import js from "@eslint/js";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["**/dist/", "**/node_modules/", "apps/server/uploads/", "test-results/", "playwright-report/"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      // `_name` marks something unused on purpose.
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrors: "none" }],
    },
  },
  // Server, scripts, tests: Node.js.
  {
    files: ["apps/server/**", "e2e/**", "*.config.*"],
    languageOptions: { globals: globals.node },
  },
  // The web app: a browser, with React hooks.
  {
    files: ["apps/web/**/*.{ts,tsx}"],
    languageOptions: { globals: globals.browser },
    plugins: { "react-hooks": reactHooks },
    rules: {
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "warn",
    },
  },
);
