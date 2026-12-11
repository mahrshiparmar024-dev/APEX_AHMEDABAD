import { NextResponse } from "next/server";
import { loadPublicLiveSnapshot } from "@/lib/data/repository";

export async function GET() {
  const snapshot = await loadPublicLiveSnapshot();
  return NextResponse.json(snapshot);
}
