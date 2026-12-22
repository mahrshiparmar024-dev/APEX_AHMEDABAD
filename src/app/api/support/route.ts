import { readValidatedJson } from "@/lib/security/input";
import { NextRequest, NextResponse } from "next/server";
import { getSupabaseDbClient } from "@/lib/data/repository";
import { mutateLocalStore } from "@/lib/data/store";
import { checkRateLimitAsync } from "@/lib/security/rateLimit";
import { getClientAddress } from "@/lib/security/request";
import {
  isSupabaseConfigured,
  requireSupabaseProductionResponse,
} from "@/lib/supabase/config";

export async function POST(request: NextRequest) {
  const blocked = requireSupabaseProductionResponse();
  if (blocked) return blocked;

  const ip = getClientAddress(request);
  const rate = await checkRateLimitAsync(`support-ticket:${ip}`, 5, 15 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: `Too many requests. Retry in ${rate.retryAfterSeconds}s.` },
      { status: 429 }
    );
  }

  const body = (await readValidatedJson(request, "support")) as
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

  if (isSupabaseConfigured()) {
    const db = await getSupabaseDbClient();
    if (!db) return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
    const { data, error } = await db
      .from("support_tickets")
      .insert({
        name: body.name.trim(),
        email: body.email.trim().toLowerCase(),
        college_id: body.collegeId || null,
        subject: body.subject.trim(),
        message: body.message.trim(),
        status: "open",
      })
      .select("id")
      .single();
    if (error || !data) {
      return NextResponse.json({ error: error?.message ?? "Could not save ticket." }, { status: 400 });
    }
    return NextResponse.json({ ticketId: data.id });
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
