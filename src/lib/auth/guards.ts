import { redirect } from "next/navigation";
import { getCurrentProfile, isAdminRole } from "./session";
import type { Profile, UserRole } from "@/types/database";

export async function requireAdminProfile(
  allowedRoles?: UserRole[]
): Promise<Profile> {
  const profile = await getCurrentProfile();
  if (!profile || !isAdminRole(profile.role)) {
    redirect("/admin/login");
  }
  if (profile.must_change_password) {
    redirect("/admin/change-password");
  }
  if (allowedRoles) {
    if (profile.role === "college_coordinator" && !profile.college_id) {
      redirect("/admin?denied=1");
    }
    if (!allowedRoles.includes(profile.role)) {
      redirect("/admin?denied=1");
    }
  }
  return profile;
}
