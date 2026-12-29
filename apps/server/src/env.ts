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
};
