import { NextResponse } from "next/server";
import { searchStockAssets } from "@vokk/shared/server/broll";

export const runtime = "nodejs";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  await context.params;
  const url = new URL(request.url);
  const query = url.searchParams.get("q") ?? "";
  const type = url.searchParams.get("type") === "image" ? "image" : "video";
  const orientation = url.searchParams.get("orientation");
  const assets = await searchStockAssets({
    query,
    type,
    orientation:
      orientation === "portrait" || orientation === "landscape" || orientation === "square"
        ? orientation
        : "portrait",
    perPage: 15
  });

  return NextResponse.json({ assets });
}
