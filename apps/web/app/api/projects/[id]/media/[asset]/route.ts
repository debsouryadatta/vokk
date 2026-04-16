import fs from "node:fs";
import { Readable } from "node:stream";
import { NextResponse } from "next/server";
import { getProject } from "@vokk/shared/server/db";
import { projectPaths } from "@vokk/shared/server/files";

export const runtime = "nodejs";

export async function GET(request: Request, context: { params: Promise<{ id: string; asset: string }> }) {
  return handleMediaRequest(request, context);
}

export async function HEAD(request: Request, context: { params: Promise<{ id: string; asset: string }> }) {
  return handleMediaRequest(request, context, { headOnly: true });
}

async function handleMediaRequest(
  request: Request,
  context: { params: Promise<{ id: string; asset: string }> },
  options: { headOnly?: boolean } = {}
) {
  const { id, asset } = await context.params;
  const project = getProject(id);
  if (!project) {
    return NextResponse.json({ error: "Project not found." }, { status: 404 });
  }

  const paths = projectPaths(id);
  const filePath =
    asset === "original"
      ? project.original_path
      : asset === "waveform"
        ? paths.waveform
        : asset === "export"
          ? project.export_path
          : asset === "music"
            ? project.bg_music_path
            : null;

  if (!filePath || !fs.existsSync(filePath)) {
    return NextResponse.json({ error: "Media not found." }, { status: 404 });
  }

  const stat = fs.statSync(filePath);
  const contentType = contentTypeFor(filePath, asset);
  const range = request.headers.get("range");
  const baseHeaders = {
    "Accept-Ranges": asset === "waveform" ? "none" : "bytes",
    "Content-Type": contentType,
    "Cache-Control": "no-store"
  };

  if (range && asset !== "waveform") {
    const byteRange = parseByteRange(range, stat.size);

    if (!byteRange) {
      return new Response(null, {
        status: 416,
        headers: {
          ...baseHeaders,
          "Content-Range": `bytes */${stat.size}`,
          "Content-Length": "0"
        }
      });
    }

    const { start, end } = byteRange;
    const contentLength = end - start + 1;
    const body = options.headOnly ? null : (Readable.toWeb(fs.createReadStream(filePath, { start, end })) as ReadableStream);

    return new Response(body, {
      status: 206,
      headers: {
        ...baseHeaders,
        "Content-Range": `bytes ${start}-${end}/${stat.size}`,
        "Content-Length": String(contentLength)
      }
    });
  }

  const body = options.headOnly ? null : (Readable.toWeb(fs.createReadStream(filePath)) as ReadableStream);

  return new Response(body, {
    headers: {
      ...baseHeaders,
      "Content-Length": String(stat.size)
    }
  });
}

function parseByteRange(rangeHeader: string, fileSize: number) {
  if (!rangeHeader.startsWith("bytes=") || fileSize <= 0) return null;

  const ranges = rangeHeader.slice("bytes=".length).split(",");
  if (ranges.length !== 1) return null;

  const [rawStart, rawEnd] = ranges[0].trim().split("-");
  if (rawStart === undefined || rawEnd === undefined) return null;

  if (rawStart === "") {
    const suffixLength = Number(rawEnd);
    if (!Number.isInteger(suffixLength) || suffixLength <= 0) return null;

    const start = Math.max(fileSize - suffixLength, 0);
    return { start, end: fileSize - 1 };
  }

  const start = Number(rawStart);
  const end = rawEnd === "" ? fileSize - 1 : Number(rawEnd);

  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end < start || start >= fileSize) {
    return null;
  }

  return { start, end: Math.min(end, fileSize - 1) };
}

function contentTypeFor(filePath: string, asset: string) {
  if (asset === "waveform") return "image/png";
  if (asset === "music" || filePath.endsWith(".mp3")) return "audio/mpeg";
  if (filePath.endsWith(".aac")) return "audio/aac";
  if (filePath.endsWith(".wav")) return "audio/wav";
  if (filePath.endsWith(".mov")) return "video/quicktime";
  if (filePath.endsWith(".webm")) return "video/webm";
  return "video/mp4";
}
