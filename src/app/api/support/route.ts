import { NextRequest, NextResponse } from "next/server";
import { mutateLocalStore } from "@/lib/data/store";
import { checkRateLimit } from "@/lib/security/rateLimit";

export async function POST(request: NextRequest) {
  const ip = request.headers.get("x-forwarded-for") ?? "local";
  const rate = checkRateLimit(`support-ticket:${ip}`, 5, 15 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: `Too many requests. Retry in ${rate.retryAfterSeconds}s.` },
      { status: 429 }
    );
  }

  const body = (await request.json().catch(() => null)) as
    | {
        name?: string;
        email?: string;
        collegeId?: string | null;
        subject?: string;
        message?: string;
      }
    | null;

  if (
    !body?.name?.trim() ||
    !body?.email?.includes("@") ||
    !body?.subject?.trim() ||
    !body?.message?.trim()
  ) {
    return NextResponse.json(
      { error: "Name, valid email, subject, and message are required." },
      { status: 400 }
    );
  }

  const ticket = mutateLocalStore((draft) => {
    const created = {
      id: crypto.randomUUID(),
      name: body.name!.trim(),
      email: body.email!.trim().toLowerCase(),
      college_id: body.collegeId || null,
      subject: body.subject!.trim(),
      message: body.message!.trim(),
      status: "open" as const,
      admin_reply: null,
      created_at: new Date().toISOString(),
    };
    draft.supportTickets.unshift(created);
    return created;
  });

  return NextResponse.json({ ticketId: ticket.id });
}
