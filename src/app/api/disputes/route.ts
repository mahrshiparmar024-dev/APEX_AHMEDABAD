import { NextRequest, NextResponse } from "next/server";
import { getCurrentProfile } from "@/lib/auth/session";
import { getSupabaseDbClient, loadDatabaseState } from "@/lib/data/repository";
import { mutateLocalStore } from "@/lib/data/store";
import { applyMatchAdvancementInMemory } from "@/lib/bracket/advancement";
import {
  isSupabaseConfigured,
  requireSupabaseProductionResponse,
} from "@/lib/supabase/config";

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
  const blocked = requireSupabaseProductionResponse();
  if (blocked) return blocked;

  const profile = await getCurrentProfile();
  if (!profile) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as DisputeBody | null;
  if (!body) {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const now = new Date().toISOString();
  const store = await loadDatabaseState();

  if (body.action === "raise") {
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

    if (isSupabaseConfigured()) {
      const db = await getSupabaseDbClient();
      if (!db) return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
      const { error } = await db.from("disputes").insert(dispute);
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      await db
        .from("matches")
        .update({ status: "disputed", updated_at: now })
        .eq("id", match.id);
      await db.from("audit_log").insert({
        actor_id: profile.id,
        actor_role: profile.role,
        action: "dispute.raised",
        entity_type: "dispute",
        entity_id: dispute.id,
        reason: body.text.trim(),
        metadata: { matchCode: match.match_code, teamName: team.name },
      });
    } else {
      mutateLocalStore((draft) => {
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
      });
    }

    return NextResponse.json({ dispute });
  }

  if (body.action === "counter") {
    const team = store.teams.find(
      (t) => t.id === body.teamId && t.captain_id === profile.id
    );
    const match = store.matches.find((m) => m.id === body.matchId);
    if (!team || !match || (match.team_a_id !== team.id && match.team_b_id !== team.id)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    if (isSupabaseConfigured()) {
      const db = await getSupabaseDbClient();
      const target = store.disputes.find(
        (x) => x.match_id === match.id && x.status === "open"
      );
      if (db && target) {
        await db
          .from("disputes")
          .update({
            counter_claim: body.text.trim(),
            counter_evidence_urls: body.evidenceUrls ?? [],
          })
          .eq("id", target.id);
      }
    } else {
      mutateLocalStore((draft) => {
        const d = draft.disputes.find(
          (x) => x.match_id === match.id && x.status === "open"
        );
        if (d) {
          d.counter_claim = body.text.trim();
          d.counter_evidence_urls = body.evidenceUrls ?? [];
        }
      });
    }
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

    if (isSupabaseConfigured()) {
      const db = await getSupabaseDbClient();
      if (!db) return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
      const dispute = store.disputes.find((d) => d.id === body.disputeId);
      if (!dispute) return NextResponse.json({ error: "Dispute not found" }, { status: 404 });

      await db
        .from("disputes")
        .update({
          status: body.resolution,
          resolution_notes: body.resolutionNotes.trim(),
          resolved_by: profile.id,
          resolved_at: now,
        })
        .eq("id", dispute.id);

      const match = store.matches.find((m) => m.id === dispute.match_id);
      if (match) {
        if (body.resolution === "upheld") {
          await db.rpc("advance_match_winner", {
            p_match_id: match.id,
            p_winner_id: match.winner_id,
            p_score_a: match.score_a,
            p_score_b: match.score_b,
            p_map_scores: null,
            p_status: "completed",
            p_actor_id: profile.id,
            p_reason: `Dispute upheld: ${body.resolutionNotes.trim()}`,
          });
        } else if (body.resolution === "overridden") {
          await db.rpc("advance_match_winner", {
            p_match_id: match.id,
            p_winner_id: body.winnerId ?? null,
            p_score_a: Number(body.scoreA) || 0,
            p_score_b: Number(body.scoreB) || 0,
            p_map_scores: null,
            p_status: "completed",
            p_actor_id: profile.id,
            p_reason: `Dispute overridden: ${body.resolutionNotes.trim()}`,
          });
        } else if (body.resolution === "replay_ordered") {
          const prevWinner = match.winner_id;
          await db
            .from("matches")
            .update({
              status: "scheduled",
              winner_id: null,
              score_a: 0,
              score_b: 0,
              team_a_confirmed: false,
              team_b_confirmed: false,
              override_reason: `Replay ordered: ${body.resolutionNotes.trim()}`,
              updated_at: now,
            })
            .eq("id", match.id);
          if (prevWinner && match.next_match_id) {
            const nextM = store.matches.find((x) => x.id === match.next_match_id);
            if (nextM) {
              if (match.next_match_slot === "a" && nextM.team_a_id === prevWinner) {
                await db.from("matches").update({ team_a_id: null, updated_at: now }).eq("id", nextM.id);
              }
              if (match.next_match_slot === "b" && nextM.team_b_id === prevWinner) {
                await db.from("matches").update({ team_b_id: null, updated_at: now }).eq("id", nextM.id);
              }
            }
          }
          await db.from("audit_log").insert({
            actor_id: profile.id,
            actor_role: profile.role,
            action: "dispute.replay_ordered",
            entity_type: "dispute",
            entity_id: dispute.id,
            reason: body.resolutionNotes.trim(),
            metadata: { matchCode: match.match_code },
          });
        }
      }
    } else {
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
    }

    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
}
