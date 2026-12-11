import type { NextRequest } from "next/server";

/**
 * Forwarded headers are only trusted when the deployment explicitly sits
 * behind a proxy that overwrites them. This prevents clients from choosing
 * their own rate-limit identity in direct deployments.
 */
export function getClientAddress(request: NextRequest): string {
  if (process.env.TRUST_PROXY === "true") {
    const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
    const realIp = request.headers.get("x-real-ip")?.trim();
    if (forwarded && forwarded.length <= 128) return forwarded;
    if (realIp && realIp.length <= 128) return realIp;
  }
  return "trusted-proxy-or-platform";
}
