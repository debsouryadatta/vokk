import fs from "node:fs";
import { NextResponse } from "next/server";
import { getMusicTrack, getProject, getScenes } from "@vokk/shared/server/db";
import { projectPaths, resolveInsideData } from "@vokk/shared/server/files";
import { contentDispositionAttachment, exportDownloadFileName } from "@/lib/download";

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

  const trackId = asset === "music" ? new URL(request.url).searchParams.get("trackId") : null;
  const sceneId = asset === "broll" ? new URL(request.url).searchParams.get("sceneId") : null;
  const selectedTrack = trackId ? getMusicTrack(trackId) : null;
  if (trackId && !selectedTrack) {
    return NextResponse.json({ error: "Music track not found." }, { status: 404 });
  }

  const paths = projectPaths(id);
  const scene = sceneId ? getScenes(id).find((item) => item.id === sceneId) : null;
  if (asset === "export" && project.status !== "exported") {
    return NextResponse.json({ error: "The export is not ready yet." }, { status: 409 });
  }

  const requestedFilePath = mediaPathFor(asset, {
    original: project.original_path,
    waveform: paths.waveform,
    exportPath: project.export_path,
    music: selectedTrack?.local_path ?? project.bg_music_path,
    broll: scene?.broll_asset_path ?? null,
    thumbnail: project.thumbnail_path
  });
  const filePath = requestedFilePath ? resolveInsideData(requestedFilePath) : null;

  if (!filePath || !fs.existsSync(filePath)) {
    return NextResponse.json({ error: "Media not found." }, { status: 404 });
  }

  const stat = fs.statSync(filePath);
  const contentType = contentTypeFor(filePath, asset);
  const range = request.headers.get("range");
  const baseHeaders: Record<string, string> = {
    "Accept-Ranges": asset === "waveform" ? "none" : "bytes",
    "Content-Type": contentType,
    "Cache-Control": "no-store"
  };
  if (asset === "export") {
    baseHeaders["Content-Disposition"] = contentDispositionAttachment(exportDownloadFileName(project.title));
  }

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
    const body = options.headOnly ? null : createMediaStream(filePath, { start, end });

    return new Response(body, {
      status: 206,
      headers: {
        ...baseHeaders,
        "Content-Range": `bytes ${start}-${end}/${stat.size}`,
        "Content-Length": String(contentLength)
      }
    });
  }

  const body = options.headOnly ? null : createMediaStream(filePath);

  return new Response(body, {
    headers: {
      ...baseHeaders,
      "Content-Length": String(stat.size)
    }
  });
}

function createMediaStream(filePath: string, range?: { start: number; end: number }) {
  let nodeStream: fs.ReadStream | null = null;
  let isClosed = false;
  let isCancelled = false;

  return new ReadableStream<Uint8Array>({
    start(controller) {
      nodeStream = fs.createReadStream(filePath, range);

      nodeStream.on("data", (chunk: string | Buffer) => {
        if (isClosed || isCancelled) return;
        try {
          controller.enqueue(typeof chunk === "string" ? Buffer.from(chunk) : new Uint8Array(chunk));
        } catch {
          isClosed = true;
          nodeStream?.destroy();
        }
      });

      nodeStream.on("end", () => {
        if (isClosed || isCancelled) return;
        isClosed = true;
        try {
          controller.close();
        } catch {
          // Browser media requests are often cancelled while streaming; closing twice is harmless.
        }
      });

      nodeStream.on("error", (error) => {
        if (isClosed || isCancelled) return;
        isClosed = true;
        controller.error(error);
      });
    },
    cancel() {
      isCancelled = true;
      isClosed = true;
      nodeStream?.destroy();
    }
  });
}

function mediaPathFor(
  asset: string,
  paths: {
    original: string | null;
    waveform: string;
    exportPath: string | null;
    music: string | null;
    broll: string | null;
    thumbnail: string | null;
  }
) {
  if (asset === "original") return paths.original;
  if (asset === "waveform") return paths.waveform;
  if (asset === "export") return paths.exportPath;
  if (asset === "music") return paths.music;
  if (asset === "broll") return paths.broll;
  if (asset === "thumbnail") return paths.thumbnail;
  return null;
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
  if (filePath.endsWith(".jpg") || filePath.endsWith(".jpeg")) return "image/jpeg";
  if (filePath.endsWith(".png")) return "image/png";
  if (filePath.endsWith(".webp")) return "image/webp";
  if (filePath.endsWith(".gif")) return "image/gif";
  if (filePath.endsWith(".aac")) return "audio/aac";
  if (filePath.endsWith(".wav")) return "audio/wav";
  if (filePath.endsWith(".mov")) return "video/quicktime";
  if (filePath.endsWith(".webm")) return "video/webm";
  return "video/mp4";
}
