"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { ButtonLink } from "./Button";

const NAV_LINKS = [
  { href: "/bracket", label: "Bracket" },
  { href: "/schedule", label: "Schedule" },
  { href: "/leaderboard", label: "Standings" },
  { href: "/rules", label: "Rules" },
  { href: "/announcements", label: "Feed" },
  { href: "/status", label: "Status" },
];

export function Navbar({ tournamentName }: { tournamentName: string }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [prevPathname, setPrevPathname] = useState(pathname);

  if (pathname !== prevPathname) {
    setPrevPathname(pathname);
    setMobileOpen(false);
  }

  return (
    <header className="sticky top-0 z-40 bg-[var(--bg)] border-b border-[var(--border)]">
      <div className="container-public h-18 flex items-center justify-between gap-4">
        <Link
          href="/"
          className="font-display font-black text-[28px] tracking-[0.01em] text-[var(--text)] uppercase shrink-0 hover:text-[var(--accent)] transition-colors"
        >
          {tournamentName}
        </Link>

        {/* Desktop Nav */}
        <nav aria-label="Primary" className="hidden lg:flex items-center gap-6">
          {NAV_LINKS.map((link) => {
            const active =
              pathname === link.href || pathname.startsWith(`${link.href}/`);
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={`relative label-caps py-2 transition-colors ${
                  active
                    ? "text-[var(--accent)]"
                    : "text-[var(--text)] hover:text-[var(--accent)]"
                }`}
              >
                {link.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-[2px] bg-[var(--accent)]"
                  />
                )}
              </Link>
            );
          })}
        </nav>

        <div className="hidden lg:flex items-center gap-3">
          <Link
            href="/admin/login"
            className="label-caps text-[var(--muted)] hover:text-[var(--text)] px-3 py-2"
          >
            Host Desk
          </Link>
          <ButtonLink href="/register" variant="primary">
            Register
          </ButtonLink>
        </div>

        {/* Mobile Menu Trigger */}
        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          aria-expanded={mobileOpen}
          aria-controls="mobile-nav-overlay"
          aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
          className="lg:hidden h-12 w-12 inline-flex items-center justify-center border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] rounded-[var(--radius-sm)] cursor-pointer"
        >
          {mobileOpen ? (
            <X className="w-5 h-5" strokeWidth={1.5} aria-hidden="true" />
          ) : (
            <Menu className="w-5 h-5" strokeWidth={1.5} aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Full-screen Solid Mobile Menu */}
      {mobileOpen && (
        <nav
          id="mobile-nav-overlay"
          aria-label="Mobile Primary"
          className="lg:hidden fixed inset-x-0 top-18 bottom-0 z-50 bg-[var(--bg)] border-t border-[var(--border)] p-6 flex flex-col justify-between overflow-y-auto"
        >
          <ul className="flex flex-col divide-y divide-[var(--border)]">
            {NAV_LINKS.map((link) => {
              const active =
                pathname === link.href || pathname.startsWith(`${link.href}/`);
              return (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    aria-current={active ? "page" : undefined}
                    className={`block py-4 font-display text-[32px] uppercase ${
                      active ? "text-[var(--accent)]" : "text-[var(--text)]"
                    }`}
                  >
                    {link.label}
                  </Link>
                </li>
              );
            })}
            <li>
              <Link
                href="/contact"
                className="block py-4 font-display text-[32px] uppercase text-[var(--muted)]"
              >
                Help & Support
              </Link>
            </li>
            <li>
              <Link
                href="/admin/login"
                className="block py-4 font-display text-[32px] uppercase text-[var(--muted)]"
              >
                Host Dashboard
              </Link>
            </li>
          </ul>

          <div className="pt-6 border-t border-[var(--border)]">
            <ButtonLink href="/register" variant="primary" fullWidth>
              Register Team
            </ButtonLink>
          </div>
        </nav>
      )}
    </header>
  );
}
