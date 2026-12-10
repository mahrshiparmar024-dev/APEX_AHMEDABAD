import React from "react";
import { ButtonLink, Card } from "@/components/ui";

export function PhasePlaceholder({
  phase,
  title,
  description,
}: {
  phase: string;
  title: string;
  description: string;
}) {
  return (
    <section className="section-pad bg-[var(--bg)]">
      <div className="container-public max-w-[760px]">
        <Card>
          <p className="label-caps text-[var(--accent)] mb-2">{phase}</p>
          <h1 className="font-display font-black text-[length:var(--text-2xl)] text-[var(--text)] mb-3">
            {title}
          </h1>
          <p className="text-[16px] text-[var(--muted)] mb-6">{description}</p>
          <ButtonLink href="/" variant="secondary">
            Return Home
          </ButtonLink>
        </Card>
      </div>
    </section>
  );
}
