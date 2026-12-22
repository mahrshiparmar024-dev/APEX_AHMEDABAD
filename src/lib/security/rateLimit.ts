interface Bucket {
  count: number;
  resetAt: number;
}

import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

const memoryBuckets = new Map<string, Bucket>();

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export function checkRateLimit(
  key: string,
  maxAttempts: number,
  windowMs: number
): RateLimitResult {
  const now = Date.now();
  if (memoryBuckets.size > 10000) {
    for (const [key, bucket] of memoryBuckets) if (bucket.resetAt <= now) memoryBuckets.delete(key);
    if (memoryBuckets.size > 10000) return { allowed: false, remaining: 0, retryAfterSeconds: 60 };
  }
  const existing = memoryBuckets.get(key);
  if (!existing || existing.resetAt <= now) {
    memoryBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return {
      allowed: true,
      remaining: Math.max(0, maxAttempts - 1),
      retryAfterSeconds: Math.ceil(windowMs / 1000),
    };
  }

  if (existing.count >= maxAttempts) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }

  existing.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, maxAttempts - existing.count),
    retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
  };
}

export async function checkRateLimitAsync(
  key: string,
  maxAttempts: number,
  windowMs: number
): Promise<RateLimitResult> {
  const admin = createAdminSupabaseClient();
  if (!admin) return isSupabaseConfigured() || process.env.NODE_ENV === "production"
    ? { allowed: false, remaining: 0, retryAfterSeconds: 60 }
    : checkRateLimit(key, maxAttempts, windowMs);

  const { data, error } = await admin.rpc("consume_rate_limit", {
    p_key: key,
    p_max_attempts: maxAttempts,
    p_window_seconds: Math.ceil(windowMs / 1000),
  });
  if (error || !data) return { allowed: false, remaining: 0, retryAfterSeconds: 60 };

  const row = Array.isArray(data) ? data[0] : data;
  return {
    allowed: Boolean(row?.allowed),
    remaining: Math.max(0, Number(row?.remaining ?? 0)),
    retryAfterSeconds: Math.max(1, Number(row?.retry_after_seconds ?? 1)),
  };
}
