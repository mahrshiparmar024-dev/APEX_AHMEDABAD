import { isSameOriginRequest } from "@/lib/security/input";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { getApiProfile } from "@/lib/auth/session";
import { checkRateLimitAsync } from "@/lib/security/rateLimit";
import { getClientAddress } from "@/lib/security/request";
import {
  isSupabaseConfigured,
  requireSupabaseProductionResponse,
} from "@/lib/supabase/config";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { readLocalStore } from "@/lib/data/store";

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "application/pdf": "pdf",
};

function hasValidMagicBytes(buf: Buffer, mime: string): boolean {
  if (buf.length < 4) return false;
  if (mime === "image/png") {
    return buf.subarray(0, 8).equals(Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]));
  }
  if (mime === "image/jpeg") {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mime === "application/pdf") {
    return buf.subarray(0, 4).toString("ascii") === "%PDF";
  }
  return false;
}

export async function POST(request: NextRequest) {
  const blocked = requireSupabaseProductionResponse();
  if (blocked) return blocked;

  const profile = await getApiProfile();
  const ip = getClientAddress(request);
  const rate = await checkRateLimitAsync(`upload:${profile?.id ?? ip}`, 30, 10 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Upload rate limit reached. Try again shortly." },
      { status: 429 }
    );
  }

  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Forbidden origin" }, { status: 403 });
  if (Number(request.headers.get("content-length")) > MAX_BYTES + 65536) return NextResponse.json({ error: "Upload too large" }, { status: 413 });
  const formData = await request.formData().catch(() => null);
  const file = formData?.get("file");
  const folder = String(formData?.get("bucket") ?? "player-ids");
  const matchId = String(formData?.get("matchId") ?? "");

  if (!profile) {
    return NextResponse.json({ error: "Verify captain email before uploading documents." }, { status: 401 });
  }

  const bucketName = folder === "match-proofs" ? "match-proofs" : "player-ids";
  if (folder !== "match-proofs" && folder !== "player-ids") {
    return NextResponse.json({ error: "Invalid upload bucket." }, { status: 400 });
  }

  if (bucketName === "match-proofs") {
    if (!matchId) return NextResponse.json({ error: "Match is required for proof uploads." }, { status: 400 });
    const store = isSupabaseConfigured() ? null : readLocalStore();
    const localMatch = store?.matches.find((match) => match.id === matchId);
    let authorized = false;
    if (isSupabaseConfigured()) {
      const admin = createAdminSupabaseClient();
      const { data: match } = admin
        ? await admin.from("matches").select("id, referee_id, team_a_id, team_b_id").eq("id", matchId).maybeSingle()
        : { data: null };
      const { data: teams } = admin
        ? await admin.from("teams").select("id, captain_id").in("id", [match?.team_a_id, match?.team_b_id].filter(Boolean))
        : { data: [] };
      authorized = Boolean(
        match &&
          (profile.role === "super_admin" ||
            (profile.role === "referee" && match.referee_id === profile.id) ||
            teams?.some((team) => team.captain_id === profile.id))
      );
    } else {
      authorized = Boolean(
        localMatch &&
          (profile.role === "super_admin" ||
            (profile.role === "referee" && localMatch.referee_id === profile.id) ||
            store!.teams.some(
              (team) =>
                team.captain_id === profile.id &&
                (team.id === localMatch.team_a_id || team.id === localMatch.team_b_id)
            ))
      );
    }
    if (!authorized) return NextResponse.json({ error: "Only match participants or assigned officials can upload proof." }, { status: 403 });
  }

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No file uploaded." }, { status: 400 });
  }

  const ext = ALLOWED_EXT[file.type];
  if (!ext || (bucketName === "match-proofs" && file.type === "application/pdf")) {
    return NextResponse.json(
      { error: "Only JPG, PNG, and PDF files are accepted." },
      { status: 400 }
    );
  }

  if (file.size > MAX_BYTES || file.size === 0) {
    return NextResponse.json(
      { error: "File size must be between 1 byte and 5MB." },
      { status: 400 }
    );
  }

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  if (!hasValidMagicBytes(buffer, file.type)) {
    return NextResponse.json(
      { error: "File contents do not match declared file type." },
      { status: 400 }
    );
  }

  const ownerFolder = bucketName === "match-proofs" ? matchId : profile.id;
  const safeName = `${crypto.randomUUID()}.${ext}`;
  const storagePath = `${ownerFolder}/${safeName}`;

  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    if (!supabase) {
      return NextResponse.json({ error: "Storage unavailable" }, { status: 500 });
    }
    const { error } = await supabase.storage
      .from(bucketName)
      .upload(storagePath, buffer, {
        contentType: file.type,
        upsert: false,
      });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({
      url: `/api/uploads/${bucketName}/${storagePath}`,
      storagePath,
      name: file.name,
      size: file.size,
    });
  }

  // Local fallback file persistence
  const destDir = path.join(process.cwd(), ".data", "uploads", bucketName, ownerFolder);
  fs.mkdirSync(destDir, { recursive: true });
  fs.writeFileSync(path.join(destDir, safeName), buffer);

  return NextResponse.json({
    url: `/api/uploads/${bucketName}/${storagePath}`,
    storagePath,
    name: file.name,
    size: file.size,
  });
}
