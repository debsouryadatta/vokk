import { NextResponse } from "next/server";
import { estimateWordsFromText } from "@vokk/shared/captions";
import { getCaptions, updateCaption } from "@vokk/shared/server/db";

export const runtime = "nodejs";

export async function PATCH(request: Request, context: { params: Promise<{ id: string; captionId: string }> }) {
  const { id, captionId } = await context.params;
  const body = (await request.json()) as {
    text?: string;
    is_visible?: boolean;
  };

  const existing = getCaptions(id).find((caption) => caption.id === captionId);
  if (!existing) {
    return NextResponse.json({ error: "Caption not found." }, { status: 404 });
  }

  const patch = {
    text: body.text ?? existing.text,
    is_visible: body.is_visible ?? existing.is_visible,
    words:
      body.text === undefined
        ? existing.words
        : estimateWordsFromText(body.text, existing.end_time - existing.start_time).map((word) => ({
            ...word,
            start: Number((word.start + existing.start_time).toFixed(2)),
            end: Number((word.end + existing.start_time).toFixed(2))
          }))
  };

  const caption = updateCaption(id, captionId, patch);
  return NextResponse.json({ caption });
}
