import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentProfile } from "@/lib/auth/session";
import { checkRateLimit } from "@/lib/security/rateLimit";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "application/pdf": "pdf",
};

function hasValidMagicBytes(buf: Buffer, mime: string): boolean {
  if (buf.length < 4) return false;
  if (mime === "image/png") {
    return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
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
  const profile = await getCurrentProfile();
  const ip = request.headers.get("x-forwarded-for") ?? "local";
  const rate = checkRateLimit(`upload:${ip}`, 30, 10 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Upload rate limit reached. Try again shortly." },
      { status: 429 }
    );
  }

  const formData = await request.formData().catch(() => null);
  const file = formData?.get("file");
  const folder = String(formData?.get("bucket") ?? "player-ids");

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No file uploaded." }, { status: 400 });
  }

  const ext = ALLOWED_EXT[file.type];
  if (!ext) {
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

  const ownerFolder = profile?.id ?? "drafts";
  const safeName = `${crypto.randomUUID()}.${ext}`;
  const storagePath = `${ownerFolder}/${safeName}`;

  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    if (!supabase) {
      return NextResponse.json({ error: "Storage unavailable" }, { status: 500 });
    }
    const bucketName = folder === "match-proofs" ? "match-proofs" : "player-ids";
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
  const bucketName = folder === "match-proofs" ? "match-proofs" : "player-ids";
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
