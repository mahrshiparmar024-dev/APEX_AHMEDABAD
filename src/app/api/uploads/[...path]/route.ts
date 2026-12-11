import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentProfile } from "@/lib/auth/session";
import { readLocalStore } from "@/lib/data/store";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

const CONTENT_TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  pdf: "application/pdf",
};

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  const { path: segments } = await context.params;
  if (!segments || segments.length !== 3) {
    return NextResponse.json({ error: "Invalid file path" }, { status: 400 });
  }

  const [bucket, ownerId, fileName] = segments;
  if (
    !["player-ids", "match-proofs"].includes(bucket) ||
    !/^[a-zA-Z0-9_-]+$/.test(ownerId) ||
    !/^[a-zA-Z0-9._-]+$/.test(fileName)
  ) {
    return NextResponse.json({ error: "Invalid file path" }, { status: 400 });
  }

  if (bucket === "player-ids") {
    const profile = await getCurrentProfile();
    if (!profile) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const isOwner = profile.id === ownerId;
    const isSuperAdmin = profile.role === "super_admin";
    let isCoordinator = false;
    if (profile.role === "college_coordinator") {
      if (isSupabaseConfigured()) {
        const admin = createAdminSupabaseClient();
        const { data: teams } = admin
          ? await admin.from("teams").select("id").eq("captain_id", ownerId).eq("college_id", profile.college_id)
          : { data: [] };
        isCoordinator = Boolean(teams?.length);
      } else {
        isCoordinator = readLocalStore().teams.some(
          (t) => t.captain_id === ownerId && t.college_id === profile.college_id
        );
      }
    }

    if (!isOwner && !isSuperAdmin && !isCoordinator) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
  }

  if (isSupabaseConfigured()) {
    const admin = createAdminSupabaseClient();
    if (!admin) {
      return NextResponse.json({ error: "Storage unavailable" }, { status: 500 });
    }
    const { data, error } = await admin.storage
      .from(bucket)
      .download(`${ownerId}/${fileName}`);
    if (error || !data) {
      return NextResponse.json({ error: "File not found" }, { status: 404 });
    }
    const ext = fileName.split(".").pop()?.toLowerCase() ?? "png";
    const arrayBuffer = await data.arrayBuffer();
    return new NextResponse(Buffer.from(arrayBuffer), {
      headers: {
        "Content-Type": CONTENT_TYPES[ext] ?? "application/octet-stream",
        "Cache-Control": "private, max-age=300",
      },
    });
  }

  const localPath = path.join(
    process.cwd(),
    ".data",
    "uploads",
    bucket,
    ownerId,
    fileName
  );
  if (!fs.existsSync(localPath)) {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "png";
  const fileBuffer = fs.readFileSync(localPath);
  return new NextResponse(fileBuffer, {
    headers: {
      "Content-Type": CONTENT_TYPES[ext] ?? "application/octet-stream",
      "Cache-Control": "private, max-age=300",
    },
  });
}
