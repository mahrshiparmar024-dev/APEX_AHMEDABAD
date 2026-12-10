"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  AlertOctagon,
  CalendarClock,
  CheckSquare,
  ClipboardList,
  Download,
  FileText,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Search,
  Settings,
  Shield,
  Swords,
  Trophy,
  Users,
  X,
} from "lucide-react";
import type { Profile, UserRole } from "@/types/database";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  roles: UserRole[];
}

const ADMIN_NAV: NavItem[] = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard, roles: ["super_admin", "college_coordinator", "referee"] },
  { href: "/admin/registrations", label: "Registrations", icon: ClipboardList, roles: ["super_admin", "college_coordinator"] },
  { href: "/admin/teams", label: "Teams & Rosters", icon: Users, roles: ["super_admin", "college_coordinator"] },
  { href: "/admin/tournaments", label: "Tournaments", icon: Trophy, roles: ["super_admin"] },
  { href: "/admin/brackets", label: "Bracket Manager", icon: Swords, roles: ["super_admin"] },
  { href: "/admin/schedule", label: "Schedule", icon: CalendarClock, roles: ["super_admin"] },
  { href: "/admin/check-in", label: "Check-In", icon: CheckSquare, roles: ["super_admin", "referee"] },
  { href: "/admin/results", label: "Results", icon: Activity, roles: ["super_admin", "referee"] },
  { href: "/admin/disputes", label: "Disputes", icon: AlertOctagon, roles: ["super_admin", "referee"] },
  { href: "/admin/rooms", label: "Room Access", icon: KeyRound, roles: ["super_admin", "referee"] },
  { href: "/admin/announcements", label: "Announcements", icon: Megaphone, roles: ["super_admin"] },
  { href: "/admin/exports", label: "Exports", icon: Download, roles: ["super_admin", "college_coordinator"] },
  { href: "/admin/audit-log", label: "Audit Log", icon: FileText, roles: ["super_admin"] },
  { href: "/admin/settings", label: "Settings", icon: Settings, roles: ["super_admin"] },
];

export function AdminShell({
  profile,
  tournamentName,
  children,
}: {
  profile: Profile;
  tournamentName: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [search, setSearch] = useState("");

  const visibleItems = ADMIN_NAV.filter((item) =>
    item.roles.includes(profile.role)
  );

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/admin/login");
    router.refresh();
  };

  const roleLabel = profile.role.replace("_", " ").toUpperCase();

  return (
    <div className="min-h-dvh bg-[var(--bg)] text-[var(--text)] flex flex-col lg:flex-row">
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-[var(--surface)] border-r border-[var(--border)]">
        <div className="h-16 px-5 border-b border-[var(--border)] flex items-center justify-between">
          <Link
            href="/"
            className="font-display font-black text-[22px] uppercase text-[var(--text)] hover:text-[var(--accent)] truncate"
          >
            {tournamentName}
          </Link>
        </div>

        <nav aria-label="Host dashboard navigation" className="flex-1 py-3 overflow-y-auto">
          <ul className="flex flex-col">
            {visibleItems.map((item) => {
              const Icon = item.icon;
              const active =
                item.href === "/admin"
                  ? pathname === "/admin"
                  : pathname.startsWith(item.href);

              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`flex items-center gap-3 px-5 py-3 text-[13px] font-semibold uppercase tracking-[0.06em] border-l-4 transition-colors ${
                      active
                        ? "border-l-[var(--accent)] bg-[var(--surface-2)] text-[var(--accent)]"
                        : "border-l-transparent text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface-2)]"
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                    <span className="truncate">{item.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="p-4 border-t border-[var(--border)] flex flex-col gap-2">
          <div className="flex items-center gap-2 text-[12px] font-mono-tabular text-[var(--muted)]">
            <Shield className="w-4 h-4 text-[var(--accent)] shrink-0" strokeWidth={1.5} aria-hidden="true" />
            <span className="truncate">{profile.email}</span>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full h-10 px-3 flex items-center justify-center gap-2 border border-[var(--border)] text-[var(--text)] hover:border-[var(--danger)] hover:text-[var(--danger)] rounded-[var(--radius-sm)] label-caps cursor-pointer"
          >
            <LogOut className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {sidebarOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div className="w-72 bg-[var(--surface)] border-r border-[var(--border)] h-full flex flex-col">
            <div className="h-16 px-4 border-b border-[var(--border)] flex items-center justify-between">
              <span className="font-display font-black text-[22px] uppercase">
                HOST MENU
              </span>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                aria-label="Close sidebar"
                className="h-10 w-10 inline-flex items-center justify-center border border-[var(--border)] rounded-[var(--radius-sm)] cursor-pointer"
              >
                <X className="w-5 h-5" strokeWidth={1.5} aria-hidden="true" />
              </button>
            </div>
            <nav aria-label="Mobile dashboard navigation" className="flex-1 overflow-y-auto py-2">
              {visibleItems.map((item) => {
                const Icon = item.icon;
                const active =
                  item.href === "/admin"
                    ? pathname === "/admin"
                    : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setSidebarOpen(false)}
                    className={`flex items-center gap-3 px-4 py-3 text-[13px] font-semibold uppercase tracking-[0.06em] border-l-4 ${
                      active
                        ? "border-l-[var(--accent)] bg-[var(--surface-2)] text-[var(--accent)]"
                        : "border-l-transparent text-[var(--muted)]"
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
            <div className="p-4 border-t border-[var(--border)]">
              <button
                type="button"
                onClick={handleLogout}
                className="w-full h-10 border border-[var(--border)] text-[var(--danger)] label-caps cursor-pointer"
              >
                Sign Out
              </button>
            </div>
          </div>
          <div
            className="flex-1 bg-[var(--backdrop)]"
            onClick={() => setSidebarOpen(false)}
          />
        </div>
      )}

      {/* Main Fluid Content Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="h-16 bg-[var(--surface)] border-b border-[var(--border)] px-4 lg:px-6 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open dashboard menu"
              className="lg:hidden h-10 w-10 inline-flex items-center justify-center border border-[var(--border)] rounded-[var(--radius-sm)] cursor-pointer shrink-0"
            >
              <Menu className="w-5 h-5" strokeWidth={1.5} aria-hidden="true" />
            </button>

            <div className="relative w-full max-w-[360px]">
              <Search
                className="w-4 h-4 text-[var(--muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Quick search dashboard"
                placeholder="Search teams, match IDs..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && search.trim()) {
                    router.push(
                      `/admin/registrations?q=${encodeURIComponent(search.trim())}`
                    );
                  }
                }}
                className="w-full h-10 bg-[var(--bg)] border border-[var(--border)] rounded-[var(--radius-sm)] pl-9 pr-3 text-[14px] text-[var(--text)] placeholder:text-[var(--muted)]"
              />
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="font-mono-tabular text-[12px] px-2.5 py-1 bg-[var(--surface-2)] border border-[var(--accent)] text-[var(--accent)] rounded-[var(--radius-pill)]">
              {roleLabel}
            </span>
            <span className="hidden sm:inline text-[13px] font-medium text-[var(--text)]">
              {profile.full_name ?? profile.email}
            </span>
          </div>
        </header>

        <main id="main-content" className="flex-1 p-4 lg:p-6 overflow-x-clip">
          {children}
        </main>
      </div>
    </div>
  );
}
