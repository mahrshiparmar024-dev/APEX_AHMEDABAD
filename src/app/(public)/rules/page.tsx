import React, { Suspense } from "react";
import { connection } from "next/server";
import { Download, ShieldAlert, Scale } from "lucide-react";
import { ButtonLink, Card } from "@/components/ui";
import { getPublicHomeData } from "@/lib/data/publicQueries";

interface ParsedRuleSection {
  id: string;
  heading: string;
  body: string[];
}

function parseRulesMarkdown(markdown: string): ParsedRuleSection[] {
  const sections: ParsedRuleSection[] = [];
  const lines = markdown.split("\n");
  let current: ParsedRuleSection | null = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (line.startsWith("# ")) {
      if (current) sections.push(current);
      const heading = line.replace(/^#\s+/, "");
      const id = heading
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      current = { id, heading, body: [] };
    } else if (line.length > 0 && current) {
      current.body.push(line);
    }
  }
  if (current) sections.push(current);
  return sections;
}

async function RulesContent() {
  await connection();
  const { settings, games } = await getPublicHomeData();
  const sections = parseRulesMarkdown(settings.rules_markdown);

  return (
    <div className="section-pad bg-[var(--bg)]">
      <div className="container-public">
        <div className="border-b border-[var(--border)] pb-8 mb-10 flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div>
            <p className="label-caps text-[var(--accent)] mb-2">
              OFFICIAL RULEBOOK // {settings.name}
            </p>
            <h1 className="font-display font-black text-[length:var(--text-2xl)] text-[var(--text)]">
              TOURNAMENT REGULATIONS & CODE OF CONDUCT
            </h1>
          </div>
          <a
            href="/api/rules/pdf"
            download="apex-ahmedabad-26-rulebook.pdf"
            className="inline-flex items-center justify-center gap-2 h-12 px-6 bg-[var(--accent)] text-[var(--accent-ink)] font-[var(--font-sans)] font-bold text-[14px] uppercase tracking-[0.06em] rounded-[var(--radius-sm)] border-2 border-[var(--accent)] hover:shadow-[var(--shadow-hard)] transition-all shrink-0"
          >
            <Download className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
            Download PDF
          </a>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          {/* Sticky Left TOC */}
          <aside className="lg:col-span-4 lg:sticky lg:top-24">
            <Card>
              <p className="label-caps text-[var(--muted)] mb-4">
                TABLE OF CONTENTS
              </p>
              <nav aria-label="Rulebook sections">
                <ul className="flex flex-col divide-y divide-[var(--border)]">
                  {sections.map((sec) => (
                    <li key={sec.id}>
                      <a
                        href={`#${sec.id}`}
                        className="block py-3 text-[14px] font-medium text-[var(--text)] hover:text-[var(--accent)] transition-colors"
                      >
                        {sec.heading}
                      </a>
                    </li>
                  ))}
                  <li>
                    <a
                      href="#game-specific-limits"
                      className="block py-3 text-[14px] font-medium text-[var(--text)] hover:text-[var(--accent)] transition-colors"
                    >
                      06. Game-Specific Roster & Format Rules
                    </a>
                  </li>
                  <li>
                    <a
                      href="#forfeit-dispute-policy"
                      className="block py-3 text-[14px] font-medium text-[var(--text)] hover:text-[var(--accent)] transition-colors"
                    >
                      07. Forfeit & Dispute Policy
                    </a>
                  </li>
                </ul>
              </nav>
            </Card>
          </aside>

          {/* Main Rule Sections */}
          <div className="lg:col-span-8 flex flex-col gap-10">
            {sections.map((sec) => (
              <section
                key={sec.id}
                id={sec.id}
                className="scroll-mt-24 pb-8 border-b border-[var(--border)]"
              >
                <h2 className="font-display font-black text-[length:var(--text-xl)] text-[var(--text)] mb-4">
                  {sec.heading}
                </h2>
                <div className="flex flex-col gap-3 text-[16px] text-[var(--muted)]">
                  {sec.body.map((para, i) => (
                    <p key={i}>{para}</p>
                  ))}
                </div>
              </section>
            ))}

            <section
              id="game-specific-limits"
              className="scroll-mt-24 pb-8 border-b border-[var(--border)]"
            >
              <h2 className="font-display font-black text-[length:var(--text-xl)] text-[var(--text)] mb-4">
                06. Game-Specific Roster & Format Rules
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {games.map((g) => (
                  <Card key={g.id}>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <h3 className="font-display text-[24px] text-[var(--text)]">
                        {g.name}
                      </h3>
                      <span className="font-mono-tabular text-[12px] text-[var(--accent)]">
                        {g.team_size} + {g.subs_allowed} SUB
                      </span>
                    </div>
                    <p className="font-mono-tabular text-[12px] text-[var(--muted)] mb-2">
                      {g.format_summary}
                    </p>
                    <p className="text-[14px] text-[var(--text)]">
                      {g.rules_summary}
                    </p>
                  </Card>
                ))}
              </div>
            </section>

            <section id="forfeit-dispute-policy" className="scroll-mt-24">
              <h2 className="font-display font-black text-[length:var(--text-xl)] text-[var(--text)] mb-4">
                07. Forfeit & Dispute Policy
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Card>
                  <div className="flex items-center gap-2 text-[var(--warning)] mb-2">
                    <ShieldAlert className="w-5 h-5" strokeWidth={1.5} aria-hidden="true" />
                    <span className="label-caps">AUTO-FORFEIT CUTOFF</span>
                  </div>
                  <p className="text-[14px] text-[var(--muted)]">
                    Captains must click Check-In inside the Captain Status portal
                    during the pre-match window. Teams missing check-in at kickoff
                    receive an automated walkover loss.
                  </p>
                </Card>
                <Card>
                  <div className="flex items-center gap-2 text-[var(--info)] mb-2">
                    <Scale className="w-5 h-5" strokeWidth={1.5} aria-hidden="true" />
                    <span className="label-caps">DISPUTE ADJUDICATION</span>
                  </div>
                  <p className="text-[14px] text-[var(--muted)]">
                    Super Admins may uphold the posted result, override the score
                    with logged evidence, or order an immediate replay match. All
                    decisions are visible to both teams.
                  </p>
                </Card>
              </div>
              <div className="mt-6">
                <ButtonLink href="/register" variant="primary">
                  Accept Rules & Register
                </ButtonLink>
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function RulesPage() {
  return (
    <Suspense
      fallback={
        <div className="container-public py-16">
          <div className="h-64 bg-[var(--surface-2)] animate-skeleton rounded-[var(--radius-sm)]" />
        </div>
      }
    >
      <RulesContent />
    </Suspense>
  );
}
