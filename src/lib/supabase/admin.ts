import { createClient } from "@supabase/supabase-js";
import { getSupabaseEnv, isSupabaseConfigured } from "./config";

export function createAdminSupabaseClient() {
  if (!isSupabaseConfigured()) {
    return null;
  }
  const { url, serviceRoleKey } = getSupabaseEnv();
  if (!serviceRoleKey) {
    return null;
  }
  return createClient(url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
