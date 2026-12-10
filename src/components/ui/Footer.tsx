import React from "react";
import Link from "next/link";
import type { College } from "@/types/database";

export function Footer({
  tournamentName,
  organizer,
  contactEmail,
  colleges,
}: {
  tournamentName: string;
  organizer: string;
  contactEmail: string;
  colleges: College[];
}) {
  return (
    <footer className="bg-[var(--bg)] border-t-2 border-[var(--border)] mt-auto">
      <div className="container-public py-12 flex flex-col gap-10">
        {/* Giant Full-Width Tournament Wordmark */}
        <div className="border-b border-[var(--border)] pb-8">
          <p className="label-caps text-[var(--muted)] mb-2">{organizer}</p>
          <p
            aria-hidden="true"
            className="font-display font-black uppercase text-[clamp(44px,9.5vw,136px)] leading-[0.88] tracking-[0.01em] text-[var(--text)] break-words"
          >
            {tournamentName}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {/* Links */}
          <div>
            <p className="label-caps text-[var(--muted)] mb-4">TOURNAMENT</p>
            <ul className="grid grid-cols-2 gap-y-2 gap-x-4 text-[14px]">
              <li><Link href="/bracket" className="hover:text-[var(--accent)]">Live Bracket</Link></li>
              <li><Link href="/schedule" className="hover:text-[var(--accent)]">Schedule (IST)</Link></li>
              <li><Link href="/leaderboard" className="hover:text-[var(--accent)]">Leaderboard</Link></li>
              <li><Link href="/rules" className="hover:text-[var(--accent)]">Official Rules</Link></li>
              <li><Link href="/register" className="hover:text-[var(--accent)]">Register Team</Link></li>
              <li><Link href="/status" className="hover:text-[var(--accent)]">Captain Status</Link></li>
              <li><Link href="/announcements" className="hover:text-[var(--accent)]">Announcements</Link></li>
              <li><Link href="/contact" className="hover:text-[var(--accent)]">Help & Support</Link></li>
            </ul>
          </div>

          {/* Contact */}
          <div>
            <p className="label-caps text-[var(--muted)] mb-4">OPERATIONS DESK</p>
            <p className="text-[14px] text-[var(--text)] mb-2">
              Host: DAIICT Campus, Gandhinagar-Ahmedabad
            </p>
            <a
              href={`mailto:${contactEmail}`}
              className="font-mono-tabular text-[14px] text-[var(--accent)] hover:underline"
            >
              {contactEmail}
            </a>
            <div className="mt-4">
              <Link
                href="/admin/login"
                className="label-caps text-[var(--muted)] hover:text-[var(--text)] border border-[var(--border)] px-3 py-2 inline-block rounded-[var(--radius-sm)]"
              >
                Admin & Referee Login
              </Link>
            </div>
          </div>

          {/* 9 College Tiles */}
          <div>
            <p className="label-caps text-[var(--muted)] mb-4">
              9 AHMEDABAD INSTITUTIONS
            </p>
            <div className="grid grid-cols-3 gap-2">
              {colleges.map((c) => (
                <div
                  key={c.id}
                  title={c.name}
                  className="bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-sm)] px-2 py-2 text-center"
                >
                  <span className="font-mono-tabular text-[12px] text-[var(--text)] font-medium block truncate">
                    {c.short_code}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="pt-6 border-t border-[var(--border)] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-[12px] font-mono-tabular text-[var(--muted)]">
          <span>AHMEDABAD INTER-COLLEGE ESPORTS CIRCUIT</span>
          <span>ALL TIMES IN IST (UTC+05:30)</span>
        </div>
      </div>
    </footer>
  );
}
