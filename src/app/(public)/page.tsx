import React, { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { ArrowUpRight, ShieldCheck, Trophy } from "lucide-react";
import {
  Accordion,
  ButtonLink,
  Card,
  Countdown,
  MatchCard,
  Timeline,
} from "@/components/ui";
import { getPublicHomeData } from "@/lib/data/publicQueries";
import { formatIstDateTime } from "@/lib/utils/time";
import { readServerClock } from "@/lib/utils/serverClock";

function CollegeCrest({ code, isHost }: { code: string; isHost: boolean }) {
  return (
    <svg
      width="40"
      height="40"
      viewBox="0 0 40 40"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect
        x="1"
        y="1"
        width="38"
        height="38"
        fill={isHost ? "#C6FF3D" : "#1C1C1F"}
        stroke={isHost ? "#C6FF3D" : "#2A2A2E"}
        strokeWidth="2"
      />
      <text
        x="20"
        y="25"
        textAnchor="middle"
        fill={isHost ? "#0B0B0C" : "#F2F2EE"}
        fontSize="11"
        fontWeight="700"
        fontFamily="monospace"
      >
        {code.slice(0, 4)}
      </text>
    </svg>
  );
}

async function HomeContent() {
  await connection();
  const { settings, games, colleges, featuredMatches } =
    await getPublicHomeData();
  const initialNow = await readServerClock();

  const marqueeNames = colleges.map((c) => `${c.short_code} // ${c.name.toUpperCase()}`);

  return (
    <div className="flex flex-col">
      {/* 1. HERO — FULL VIEWPORT, SOLID --BG, BLEEDING DISPLAY HEADLINE, ACCENT MARQUEE */}
      <section className="relative min-h-[calc(100dvh-72px)] bg-[var(--bg)] broadcast-grid-bg flex flex-col justify-between border-b border-[var(--border)] overflow-x-clip">
        <div className="container-public pt-10 pb-8 md:pt-16 md:pb-12 flex-1 flex flex-col justify-between gap-10">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-4">
            <span className="label-caps text-[var(--accent)]">
              {settings.organizer} PRESENTS
            </span>
            <span className="font-mono-tabular text-[12px] uppercase text-[var(--muted)]">
              9 AHMEDABAD COLLEGES // {settings.entry_fee_label}
            </span>
          </div>

          <div className="my-auto">
            <h1 className="font-display font-black uppercase text-[length:var(--text-hero)] leading-[0.86] tracking-[0.01em] text-[var(--text)] -mx-1 md:-mx-2 break-words">
              {settings.name}
            </h1>

            {/* Mono Metadata Row */}
            <dl className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-8 pt-6 border-t border-[var(--border)]">
              <div>
                <dt className="label-caps text-[var(--muted)]">DATES</dt>
                <dd className="font-mono-tabular text-[16px] text-[var(--text)] mt-1">
                  {settings.dates_label}
                </dd>
              </div>
              <div>
                <dt className="label-caps text-[var(--muted)]">VENUE / MODE</dt>
                <dd className="font-mono-tabular text-[14px] text-[var(--text)] mt-1">
                  {settings.mode}
                </dd>
              </div>
              <div>
                <dt className="label-caps text-[var(--muted)]">TITLES</dt>
                <dd className="font-mono-tabular text-[16px] text-[var(--text)] mt-1">
                  {games.map((g) => g.name).join(" / ")}
                </dd>
              </div>
              <div>
                <dt className="label-caps text-[var(--muted)]">PRIZE POOL</dt>
                <dd className="font-mono-tabular text-[16px] text-[var(--accent)] font-medium mt-1">
                  {settings.prize_pool_total}
                </dd>
              </div>
            </dl>

            <div className="flex flex-wrap items-center gap-4 mt-8">
              <ButtonLink href="/register" variant="primary">
                Register Team
              </ButtonLink>
              <ButtonLink href="/schedule" variant="secondary">
                View Schedule
              </ButtonLink>
              <Link
                href="/bracket"
                className="label-caps text-[var(--text)] hover:text-[var(--accent)] inline-flex items-center gap-1.5 px-2 py-3"
              >
                <span>Live Bracket</span>
                <ArrowUpRight className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>

        {/* Solid Accent Marquee Strip */}
        <div
          aria-label="Participating Ahmedabad colleges"
          className="bg-[var(--accent)] text-[var(--accent-ink)] border-t-2 border-[var(--bg)] overflow-hidden py-3"
        >
          <div className="animate-marquee">
            {[...marqueeNames, ...marqueeNames].map((item, i) => (
              <span
                key={i}
                className="font-mono-tabular text-[13px] font-medium uppercase tracking-[0.08em] px-6 whitespace-nowrap"
              >
                {item}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* 2. COUNTDOWN + LIVE BROADCAST STRIP */}
      <section className="section-pad bg-[var(--bg)] border-b border-[var(--border)] animate-section-enter">
        <div className="container-public grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-7">
            <Countdown
              initialNow={initialNow}
              targetIso={settings.registration_deadline}
              label="REGISTRATION DEADLINE COUNTDOWN"
            />
          </div>
          <div className="lg:col-span-5 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="label-caps text-[var(--muted)]">
                FEATURED SCOREBOARD
              </span>
              <Link
                href="/bracket"
                className="label-caps text-[var(--accent)] hover:underline"
              >
                ALL MATCHES
              </Link>
            </div>
            {featuredMatches.slice(0, 2).map(({ match, teamA, teamB, game }) => (
              <MatchCard
                key={match.id}
                compact
                matchCode={match.match_code}
                gameLabel={game?.name}
                roundLabel={`ROUND ${match.round}`}
                timeLabel={formatIstDateTime(match.scheduled_at)}
                status={match.status}
                teamAName={teamA?.name ?? "TBD"}
                teamBName={teamB?.name ?? "TBD"}
                scoreA={match.score_a}
                scoreB={match.score_b}
                winnerSide={
                  match.winner_id && match.winner_id === match.team_a_id
                    ? "a"
                    : match.winner_id && match.winner_id === match.team_b_id
                    ? "b"
                    : null
                }
              />
            ))}
          </div>
        </div>
      </section>

      {/* 3. ABOUT — ASYMMETRICAL TWO-COLUMN */}
      <section className="section-pad bg-[var(--surface)] border-b border-[var(--border)] animate-section-enter">
        <div className="container-public grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-7">
            <p className="label-caps text-[var(--accent)] mb-4">
              01 // THE CHAMPIONSHIP
            </p>
            <h2 className="font-display font-black text-[length:var(--text-2xl)] text-[var(--text)]">
              NINE CAMPUSES. ONE CITY CHAMPION. ZERO MERCY IN THE BRACKET.
            </h2>
          </div>
          <div className="lg:col-span-5 flex flex-col gap-5 lg:pt-8">
            <p className="text-[16px] text-[var(--text)]">
              Built for Ahmedabad&apos;s collegiate esports circuit,{" "}
              {settings.name} unites varsity squads from nine engineering,
              design, and management campuses across four premier titles.
            </p>
            <p className="text-[16px] text-[var(--muted)]">
              Online qualifiers run on dedicated Mumbai servers with automated
              captain check-in, encrypted room drops, and referee verification
              before the top four squads clash live on stage at DAIICT.
            </p>
            <div className="flex flex-wrap gap-6 pt-4 border-t border-[var(--border)]">
              <div>
                <span className="font-display text-[32px] text-[var(--accent)] block">
                  09
                </span>
                <span className="label-caps text-[var(--muted)]">COLLEGES</span>
              </div>
              <div>
                <span className="font-display text-[32px] text-[var(--text)] block">
                  04
                </span>
                <span className="label-caps text-[var(--muted)]">GAMES</span>
              </div>
              <div>
                <span className="font-display text-[32px] text-[var(--text)] block">
                  04 DAYS
                </span>
                <span className="label-caps text-[var(--muted)]">SCHEDULE</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. GAMES — LARGE SOLID PANELS THAT INVERT ON HOVER */}
      <section className="section-pad bg-[var(--bg)] border-b border-[var(--border)]">
        <div className="container-public">
          <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
            <div>
              <p className="label-caps text-[var(--accent)] mb-2">
                02 // OFFICIAL TITLES
              </p>
              <h2 className="font-display font-black text-[length:var(--text-2xl)] text-[var(--text)]">
                COMPETITIVE DISCIPLINES
              </h2>
            </div>
            <Link
              href="/rules"
              className="label-caps text-[var(--text)] hover:text-[var(--accent)] border border-[var(--border)] px-4 py-2 rounded-[var(--radius-sm)]"
            >
              READ GAME RULEBOOKS
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {games.map((game, idx) => (
              <Link
                key={game.id}
                href={`/bracket?game=${game.slug}`}
                className="group block bg-[var(--surface)] text-[var(--text)] border border-[var(--border)] rounded-[var(--radius-sm)] p-6 md:p-8 transition-colors duration-[var(--duration-fast)] hover:bg-[var(--text)] hover:text-[var(--bg)] hover:border-[var(--text)]"
              >
                <div className="flex items-center justify-between gap-4 mb-6">
                  <span className="font-mono-tabular text-[12px] text-[var(--muted)] group-hover:text-[var(--bg)]">
                    TITLE 0{idx + 1}
                  </span>
                  <span className="font-mono-tabular text-[14px] font-medium px-2.5 py-1 bg-[var(--surface-2)] text-[var(--accent)] group-hover:bg-[var(--bg)] group-hover:text-[var(--accent)] rounded-[var(--radius-sm)]">
                    {game.prize_pool}
                  </span>
                </div>

                <h3 className="font-display font-black text-[length:var(--text-2xl)] leading-[0.92]">
                  {game.name}
                </h3>

                <div className="grid grid-cols-2 gap-4 mt-6 pt-4 border-t border-[var(--border)] group-hover:border-[var(--bg)]">
                  <div>
                    <span className="label-caps text-[var(--muted)] group-hover:text-[var(--bg)] block">
                      SQUAD SIZE
                    </span>
                    <span className="font-mono-tabular text-[14px] mt-1 block">
                      {game.team_size} STARTERS + {game.subs_allowed} SUB
                    </span>
                  </div>
                  <div>
                    <span className="label-caps text-[var(--muted)] group-hover:text-[var(--bg)] block">
                      FORMAT
                    </span>
                    <span className="font-mono-tabular text-[14px] mt-1 block">
                      {game.format_summary}
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* 5. PARTICIPATING COLLEGES — 9 SOLID TILES WITH LIVE TEAM COUNTS */}
      <section className="section-pad bg-[var(--surface)] border-b border-[var(--border)]">
        <div className="container-public">
          <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
            <div>
              <p className="label-caps text-[var(--accent)] mb-2">
                03 // AHMEDABAD CIRCUIT
              </p>
              <h2 className="font-display font-black text-[length:var(--text-2xl)] text-[var(--text)]">
                9 PARTICIPATING COLLEGES
              </h2>
            </div>
            <span className="font-mono-tabular text-[12px] text-[var(--muted)]">
              LIVE DATABASE ROSTER COUNTS
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {colleges.map((college) => (
              <div
                key={college.id}
                className="bg-[var(--bg)] border border-[var(--border)] rounded-[var(--radius-sm)] p-5 flex items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <CollegeCrest code={college.short_code} isHost={college.is_host} />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono-tabular text-[12px] text-[var(--muted)]">
                        {college.short_code}
                      </span>
                      {college.is_host && (
                        <span className="font-mono-tabular text-[11px] bg-[var(--accent)] text-[var(--accent-ink)] px-1.5 py-0.5 rounded-[var(--radius-sm)] font-medium">
                          HOST
                        </span>
                      )}
                    </div>
                    <p className="font-semibold text-[15px] text-[var(--text)] truncate mt-0.5">
                      {college.name}
                    </p>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <span className="font-display text-[28px] text-[var(--text)] block leading-none">
                    {String(college.registeredCount).padStart(2, "0")}
                  </span>
                  <span className="font-mono-tabular text-[11px] text-[var(--muted)] uppercase">
                    TEAMS
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 6. SCHEDULE TIMELINE */}
      <section className="section-pad bg-[var(--bg)] border-b border-[var(--border)]">
        <div className="container-public grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-4">
            <p className="label-caps text-[var(--accent)] mb-2">
              04 // EVENT TIMELINE
            </p>
            <h2 className="font-display font-black text-[length:var(--text-2xl)] text-[var(--text)] mb-4">
              FOUR DAYS OF COMPETITION
            </h2>
            <p className="text-[16px] text-[var(--muted)] mb-6">
              All match clocks operate in Indian Standard Time (IST). Check-in
              windows open 30 minutes prior to every scheduled match slot.
            </p>
            <ButtonLink href="/schedule" variant="secondary">
              Full Match Schedule
            </ButtonLink>
          </div>
          <div className="lg:col-span-8">
            <Timeline items={settings.schedule_phases} />
          </div>
        </div>
      </section>

      {/* 7. PRIZE POOL & SPONSORS */}
      <section className="section-pad bg-[var(--surface)] border-b border-[var(--border)]">
        <div className="container-public grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-6">
            <div className="flex items-center gap-2 mb-2">
              <Trophy className="w-5 h-5 text-[var(--accent)]" strokeWidth={1.5} aria-hidden="true" />
              <span className="label-caps text-[var(--accent)]">
                05 // PRIZE POOL BREAKDOWN
              </span>
            </div>
            <h2 className="font-display font-black text-[length:var(--text-2xl)] text-[var(--text)] mb-6">
              {settings.prize_pool_total} TOTAL PURSE
            </h2>

            <div className="border border-[var(--border)] rounded-[var(--radius-sm)] divide-y divide-[var(--border)] bg-[var(--bg)]">
              {settings.prize_breakdown.map((tier) => (
                <div
                  key={tier.place}
                  className="px-5 py-4 flex items-center justify-between gap-4"
                >
                  <span className="font-mono-tabular text-[14px] text-[var(--text)]">
                    {tier.place}
                  </span>
                  <div className="flex items-center gap-4">
                    <span className="font-mono-tabular text-[12px] text-[var(--muted)]">
                      {tier.percentage}
                    </span>
                    <span className="font-mono-tabular text-[18px] font-medium text-[var(--accent)]">
                      {tier.amount}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="flex items-center gap-2 mb-2">
              <ShieldCheck className="w-5 h-5 text-[var(--accent)]" strokeWidth={1.5} aria-hidden="true" />
              <span className="label-caps text-[var(--accent)]">
                OFFICIAL PARTNERS
              </span>
            </div>
            <h2 className="font-display font-black text-[length:var(--text-2xl)] text-[var(--text)] mb-6">
              BACKED BY INDUSTRY
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {settings.sponsors.map((sp) => (
                <Card key={sp.id} className="bg-[var(--bg)]">
                  <span className="label-caps text-[var(--muted)] block">
                    {sp.tier}
                  </span>
                  <p className="font-display text-[26px] text-[var(--text)] mt-2">
                    {sp.name}
                  </p>
                  <p className="text-[13px] text-[var(--muted)] mt-1">
                    {sp.tagline}
                  </p>
                </Card>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 8. FAQ ACCORDION */}
      <section className="section-pad bg-[var(--bg)] border-b border-[var(--border)]">
        <div className="container-public grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-4">
            <p className="label-caps text-[var(--accent)] mb-2">
              06 // BRIEFING
            </p>
            <h2 className="font-display font-black text-[length:var(--text-2xl)] text-[var(--text)] mb-4">
              FREQUENTLY ASKED QUESTIONS
            </h2>
            <p className="text-[16px] text-[var(--muted)]">
              Still stuck on college ID verification or match rules? Reach the
              organizers directly.
            </p>
            <div className="mt-6">
              <ButtonLink href="/contact" variant="secondary">
                Contact Desk
              </ButtonLink>
            </div>
          </div>
          <div className="lg:col-span-8">
            <Accordion items={settings.faqs} />
          </div>
        </div>
      </section>

      {/* 9. FINAL CALL-TO-ACTION — INVERTED PAPER SECTION */}
      <section className="section-pad bg-[var(--paper)] text-[var(--paper-ink)]">
        <div className="container-public flex flex-col lg:flex-row lg:items-end justify-between gap-8">
          <div>
            <p className="label-caps text-[var(--paper-ink)] mb-3">
              LOCK YOUR COLLEGE SLOT BEFORE {settings.dates_label}
            </p>
            <h2 className="font-display font-black uppercase text-[clamp(64px,14vw,176px)] leading-[0.84] text-[var(--paper-ink)]">
              REGISTER
            </h2>
          </div>

          <div className="flex flex-col sm:flex-row lg:flex-col items-start gap-4 pb-2">
            <p className="text-[16px] text-[var(--paper-ink)] max-w-[38ch]">
              One varsity squad per college per title. Captain email OTP and
              valid college ID cards required.
            </p>
            <Link
              href="/register"
              className="inline-flex items-center justify-center gap-2 h-14 px-8 bg-[var(--paper-ink)] text-[var(--paper)] font-[var(--font-sans)] font-bold text-[14px] uppercase tracking-[0.08em] rounded-[var(--radius-sm)] border-2 border-[var(--paper-ink)] hover:bg-[var(--accent)] hover:text-[var(--accent-ink)] transition-colors"
            >
              Start 4-Step Registration
              <ArrowUpRight className="w-5 h-5" strokeWidth={1.5} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="container-public py-20">
          <div className="h-40 bg-[var(--surface-2)] animate-skeleton rounded-[var(--radius-sm)]" />
        </div>
      }
    >
      <HomeContent />
    </Suspense>
  );
}
