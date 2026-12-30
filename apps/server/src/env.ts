// Reads configuration from environment variables (see .env.example)
// and stops the server early if something required is missing.

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing environment variable: ${name}`);
  }
  return value;
}

export const env = {
  port: Number(process.env.PORT ?? 3000),
  databaseUrl: required("DATABASE_URL"),
  jwtSecret: required("JWT_SECRET"),
  // Folder for uploaded photos (relative to apps/server, or an absolute path).
  uploadDir: process.env.UPLOAD_DIR ?? "uploads",
  isProduction: process.env.NODE_ENV === "production",
  // Public demo: one-click logins, accounts and roles read-only, and the
  // database rebuilt from the demo data at every start (see demo.ts).
  // NEVER turn this on for a real studio – it wipes the database.
  demoMode: process.env.DEMO_MODE === "1",
  // Folder with the built web app (apps/web/dist). When set, the server
  // serves the app itself, so one service is enough in production.
  webDir: process.env.WEB_DIR || null,
  // Behind a hosting proxy (Render etc.) the real client IP is in the
  // X-Forwarded-For header. Only trust it there: elsewhere it can be faked.
  trustProxy: process.env.TRUST_PROXY === "1",
};
