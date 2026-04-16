import { NextResponse } from "next/server";
import { getCaptions } from "@vokk/shared/server/db";

export const runtime = "nodejs";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return NextResponse.json({ captions: getCaptions(id) });
}
