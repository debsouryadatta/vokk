import { NextResponse } from "next/server";
import { getMusicTracks } from "@vokk/shared/server/db";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json({ tracks: getMusicTracks() });
}
