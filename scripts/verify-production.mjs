const required = ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY", "ROOM_ENCRYPTION_KEY", "AUTH_SESSION_SECRET", "NEXT_PUBLIC_SITE_URL", "CRON_SECRET", "RESEND_API_KEY", "EMAIL_FROM"];
const failures = required.filter((key) => !process.env[key]).map((key) => `${key} is missing`);
for (const key of ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SITE_URL"]) {
  try { if (new URL(process.env[key]).protocol !== "https:") failures.push(`${key} must use HTTPS`); }
  catch { failures.push(`${key} must be an absolute HTTPS URL`); }
}
if (!/^[a-f\d]{64}$/i.test(process.env.ROOM_ENCRYPTION_KEY ?? "")) failures.push("ROOM_ENCRYPTION_KEY must contain 64 hex characters");
for (const key of ["AUTH_SESSION_SECRET", "CRON_SECRET"]) if ((process.env[key]?.length ?? 0) < 32) failures.push(`${key} must contain at least 32 random characters`);
if (process.env.ALLOW_LOCAL_FALLBACK === "true") failures.push("Remove ALLOW_LOCAL_FALLBACK=true from production");
if (process.env.ALLOW_DEV_OTP_HINT === "true") failures.push("Remove ALLOW_DEV_OTP_HINT=true from production");
if (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY === process.env.SUPABASE_SERVICE_ROLE_KEY) failures.push("The public and service role keys must be different");
if (failures.length) {
  console.error("Production configuration is incomplete:\n" + failures.map((s) => `- ${s}`).join("\n"));
  process.exitCode = 1;
} else console.log("Production environment shape passed. Verify migrations, SMTP, policies, cron, backups, and staging workflows before release.");
