import React, { Suspense } from "react";
import { connection } from "next/server";
import { Navbar } from "@/components/ui/Navbar";
import { Footer } from "@/components/ui/Footer";
import { getPublicHomeData } from "@/lib/data/publicQueries";

async function PublicChrome({ children }: { children: React.ReactNode }) {
  await connection();
  const { settings, colleges } = await getPublicHomeData();

  return (
    <div className="min-h-dvh flex flex-col">
      <Navbar tournamentName={settings.name} />
      <main id="main-content" tabIndex={-1} className="flex-1">
        {children}
      </main>
      <Footer
        tournamentName={settings.name}
        organizer={settings.organizer}
        contactEmail={settings.contact_email}
        colleges={colleges}
      />
    </div>
  );
}

export default function PublicLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh bg-[var(--bg)] text-[var(--text)] flex flex-col">
          <div className="h-18 border-b border-[var(--border)] bg-[var(--bg)]" />
          <main id="main-content" className="flex-1" />
        </div>
      }
    >
      <PublicChrome>{children}</PublicChrome>
    </Suspense>
  );
}
