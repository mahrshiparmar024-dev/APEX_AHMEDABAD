import type { Metadata } from "next";
import localFont from "next/font/local";
import { ToastProvider } from "@/components/ui/Toast";
import "./globals.css";

const bigShoulders = localFont({
  src: [
    { path: "./fonts/big-shoulders-display-latin-700-normal.woff2", weight: "700", style: "normal" },
    { path: "./fonts/big-shoulders-display-latin-800-normal.woff2", weight: "800", style: "normal" },
    { path: "./fonts/big-shoulders-display-latin-900-normal.woff2", weight: "900", style: "normal" },
  ],
  variable: "--next-font-display",
  display: "swap",
});

const manrope = localFont({
  src: [
    { path: "./fonts/manrope-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "./fonts/manrope-latin-500-normal.woff2", weight: "500", style: "normal" },
    { path: "./fonts/manrope-latin-600-normal.woff2", weight: "600", style: "normal" },
    { path: "./fonts/manrope-latin-700-normal.woff2", weight: "700", style: "normal" },
  ],
  variable: "--next-font-sans",
  display: "swap",
});

const jetbrainsMono = localFont({
  src: [
    { path: "./fonts/jetbrains-mono-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "./fonts/jetbrains-mono-latin-500-normal.woff2", weight: "500", style: "normal" },
  ],
  variable: "--next-font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "APEX AHMEDABAD '26 | Inter-College Esports Championship",
  description:
    "Official broadcast and tournament platform for 9 Ahmedabad colleges competing across VALORANT, BGMI, Counter-Strike 2, and EA FC 25.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${bigShoulders.variable} ${manrope.variable} ${jetbrainsMono.variable}`}
    >
      <body className="min-h-dvh flex flex-col bg-[var(--bg)] text-[var(--text)] font-[var(--font-sans)]">
        <a
          href="#main-content"
          className="visually-hidden fixed top-2 left-2 z-50 bg-[var(--accent)] text-[var(--accent-ink)] px-4 py-2 font-bold uppercase text-xs rounded-[var(--radius-sm)]"
        >
          Skip to main content
        </a>
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
