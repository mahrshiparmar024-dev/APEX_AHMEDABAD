import React, { Suspense } from "react";
import { connection } from "next/server";
import { RegisterWizard } from "@/components/registration/RegisterWizard";
import { getCurrentProfile } from "@/lib/auth/session";
import { loadDatabaseState } from "@/lib/data/repository";

async function RegisterContent() {
  await connection();
  const store = await loadDatabaseState();
  const profile = await getCurrentProfile();

  return (
    <section className="section-pad bg-[var(--bg)]">
      <div className="container-public max-w-[980px]">
        <div className="border-b border-[var(--border)] pb-6 mb-8">
          <p className="label-caps text-[var(--accent)] mb-2">
            CAPTAIN REGISTRATION // {store.settings.name}
          </p>
          <h1 className="font-display font-black text-[length:var(--text-2xl)] text-[var(--text)]">
            REGISTER YOUR COLLEGE SQUAD
          </h1>
          <p className="text-[16px] text-[var(--muted)] mt-2">
            Complete all four steps. Your draft saves automatically once your
            captain email is verified via OTP.
          </p>
        </div>

        <RegisterWizard
          colleges={store.colleges}
          games={store.games.filter((g) => g.is_active)}
          initialVerifiedEmail={profile?.email ?? null}
        />
      </div>
    </section>
  );
}

export default function RegisterPage() {
  return (
    <Suspense
      fallback={
        <div className="container-public py-16">
          <div className="h-64 bg-[var(--surface-2)] animate-skeleton rounded-[var(--radius-sm)]" />
        </div>
      }
    >
      <RegisterContent />
    </Suspense>
  );
}
