import { NextRequest, NextResponse } from "next/server";
import { getCurrentProfile } from "@/lib/auth/session";
import { mutateLocalStore, readLocalStore } from "@/lib/data/store";
import { applyMatchAdvancementInMemory } from "@/lib/bracket/advancement";

type DisputeBody =
  | {
      action: "raise" | "counter";
      matchId: string;
      teamId: string;
      text: string;
      evidenceUrls?: string[];
    }
  | {
      action: "resolve";
      disputeId: string;
      resolution: "upheld" | "overridden" | "replay_ordered";
      resolutionNotes: string;
      scoreA?: number;
      scoreB?: number;
      winnerId?: string | null;
    };

export async function POST(request: NextRequest) {
  const profile = await getCurrentProfile();
  if (!profile) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as DisputeBody | null;
  if (!body) {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const now = new Date().toISOString();

  if (body.action === "raise") {
    const store = readLocalStore();
    const team = store.teams.find(
      (t) => t.id === body.teamId && t.captain_id === profile.id
    );
    const match = store.matches.find((m) => m.id === body.matchId);
    if (!team || !match || (match.team_a_id !== team.id && match.team_b_id !== team.id)) {
      return NextResponse.json(
        { error: "Only participating team captains can file a match dispute." },
        { status: 403 }
      );
    }
    if (!body.text?.trim()) {
      return NextResponse.json(
        { error: "Dispute reason is required." },
        { status: 400 }
      );
    }

    const created = mutateLocalStore((draft) => {
      const dispute = {
        id: crypto.randomUUID(),
        match_id: match.id,
        raised_by_team_id: team.id,
        raised_by_user_id: profile.id,
        reason: body.text.trim(),
        evidence_urls: body.evidenceUrls ?? [],
        counter_claim: null,
        counter_evidence_urls: [],
        status: "open" as const,
        resolution_notes: null,
        resolved_by: null,
        resolved_at: null,
        created_at: now,
      };
      draft.disputes.unshift(dispute);
      const m = draft.matches.find((x) => x.id === match.id);
      if (m) {
        m.status = "disputed";
        m.updated_at = now;
      }
      draft.auditLog.unshift({
        id: crypto.randomUUID(),
        actor_id: profile.id,
        actor_role: profile.role,
        action: "dispute.raised",
        entity_type: "dispute",
        entity_id: dispute.id,
        reason: body.text.trim(),
        metadata: { matchCode: match.match_code, teamName: team.name },
        created_at: now,
      });
      return dispute;
    });

    return NextResponse.json({ dispute: created });
  }

  if (body.action === "counter") {
    const store = readLocalStore();
    const team = store.teams.find(
      (t) => t.id === body.teamId && t.captain_id === profile.id
    );
    const match = store.matches.find((m) => m.id === body.matchId);
    if (!team || !match) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    mutateLocalStore((draft) => {
      const d = draft.disputes.find(
        (x) => x.match_id === match.id && x.status === "open"
      );
      if (d) {
        d.counter_claim = body.text.trim();
        d.counter_evidence_urls = body.evidenceUrls ?? [];
      }
    });
    return NextResponse.json({ ok: true });
  }

  if (body.action === "resolve") {
    if (profile.role !== "super_admin") {
      return NextResponse.json(
        { error: "Only Super Admins can resolve disputes." },
        { status: 403 }
      );
    }
    if (!body.resolutionNotes?.trim()) {
      return NextResponse.json(
        { error: "Resolution notes are required." },
        { status: 400 }
      );
    }

    mutateLocalStore((draft) => {
      const dispute = draft.disputes.find((d) => d.id === body.disputeId);
      if (!dispute) throw new Error("Dispute not found");

      dispute.status = body.resolution;
      dispute.resolution_notes = body.resolutionNotes.trim();
      dispute.resolved_by = profile.id;
      dispute.resolved_at = now;

      const match = draft.matches.find((m) => m.id === dispute.match_id);
      if (match) {
        if (body.resolution === "upheld") {
          applyMatchAdvancementInMemory(draft, {
            matchId: match.id,
            winnerId: match.winner_id,
            scoreA: match.score_a,
            scoreB: match.score_b,
            status: "completed",
            actorId: profile.id,
            actorRole: profile.role,
            reason: `Dispute upheld: ${body.resolutionNotes.trim()}`,
            actionName: "dispute.upheld",
          });
        } else if (body.resolution === "overridden") {
          applyMatchAdvancementInMemory(draft, {
            matchId: match.id,
            winnerId: body.winnerId ?? null,
            scoreA: Number(body.scoreA) || 0,
            scoreB: Number(body.scoreB) || 0,
            status: "completed",
            actorId: profile.id,
            actorRole: profile.role,
            reason: `Dispute overridden: ${body.resolutionNotes.trim()}`,
            actionName: "dispute.overridden",
          });
        } else if (body.resolution === "replay_ordered") {
          const prevWinner = match.winner_id;
          match.status = "scheduled";
          match.winner_id = null;
          match.score_a = 0;
          match.score_b = 0;
          match.team_a_confirmed = false;
          match.team_b_confirmed = false;
          match.override_reason = `Replay ordered: ${body.resolutionNotes.trim()}`;
          match.updated_at = now;
          if (prevWinner && match.next_match_id) {
            const nextM = draft.matches.find((x) => x.id === match.next_match_id);
            if (nextM) {
              if (match.next_match_slot === "a" && nextM.team_a_id === prevWinner)
                nextM.team_a_id = null;
              if (match.next_match_slot === "b" && nextM.team_b_id === prevWinner)
                nextM.team_b_id = null;
            }
          }
          draft.auditLog.unshift({
            id: crypto.randomUUID(),
            actor_id: profile.id,
            actor_role: profile.role,
            action: "dispute.replay_ordered",
            entity_type: "dispute",
            entity_id: dispute.id,
            reason: body.resolutionNotes.trim(),
            metadata: { matchCode: match.match_code },
            created_at: now,
          });
        }
      }
    });

    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
}
