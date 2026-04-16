import { NextResponse } from "next/server";
import { getProjectBundle } from "@vokk/shared/server/db";

export const runtime = "nodejs";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const bundle = getProjectBundle(id);
  if (!bundle) {
    return NextResponse.json({ error: "Project not found." }, { status: 404 });
  }
  return NextResponse.json(bundle);
}
