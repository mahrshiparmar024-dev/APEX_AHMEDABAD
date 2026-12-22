import { connection, NextResponse } from "next/server";
import { loadDatabaseState } from "@/lib/data/repository";
import { requireSupabaseProductionResponse } from "@/lib/supabase/config";

function escapePdfText(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function buildMinimalPdf(lines: string[]): Uint8Array {
  const textCommands = [
    "BT",
    "/F1 12 Tf",
    "50 760 Td",
    "16 TL",
    ...lines.slice(0, 40).map((line) => `(${escapePdfText(line)}) Tj T*`),
    "ET",
  ].join("\n");

  const objects: string[] = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n",
    "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n",
    `5 0 obj\n<< /Length ${Buffer.byteLength(textCommands, "utf8")} >>\nstream\n${textCommands}\nendstream\nendobj\n`,
  ];

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, "utf8"));
    pdf += obj;
  }
  const xrefStart = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;

  return new TextEncoder().encode(pdf);
}

export async function GET() {
  await connection();
  const blocked = requireSupabaseProductionResponse();
  if (blocked) return blocked;
  const { settings, games } = await loadDatabaseState();
  const lines = [
    `${settings.name} - OFFICIAL RULEBOOK`,
    `Organizer: ${settings.organizer} | Dates: ${settings.dates_label}`,
    `Mode: ${settings.mode}`,
    "------------------------------------------------------------",
    ...settings.rules_markdown
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .flatMap((line) => {
        const chunks: string[] = [];
        for (let i = 0; i < line.length; i += 78) {
          chunks.push(line.slice(i, i + 78));
        }
        return chunks;
      }),
    "------------------------------------------------------------",
    "OFFICIAL GAME TITLES:",
    ...games.map(
      (g) => `- ${g.name}: ${g.team_size} starters + ${g.subs_allowed} sub (${g.format_summary})`
    ),
  ];

  const pdfBytes = buildMinimalPdf(lines);
  return new NextResponse(Buffer.from(pdfBytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": 'attachment; filename="apex-ahmedabad-26-rulebook.pdf"',
      "Cache-Control": "no-store",
    },
  });
}
