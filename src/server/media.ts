import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type { Request, Response } from "express";

/**
 * Local media never reaches the browser by path. Every file the UI may play is
 * registered here and handed out as an opaque `/api/media/<token>` URL, which
 * the server streams with HTTP Range support.
 */

const mediaTokens = new Map<string, string>();
const mediaPathTokens = new Map<string, string>();

export const MEDIA_URL_PREFIX = "/api/media/";

export function registerMedia(filePath: string | null | undefined) {
  if (!filePath) return null;
  const resolvedPath = path.resolve(filePath);
  let token = mediaPathTokens.get(resolvedPath);
  if (!token) {
    token = randomUUID();
    mediaPathTokens.set(resolvedPath, token);
  }
  mediaTokens.set(token, resolvedPath);
  return `${MEDIA_URL_PREFIX}${token}`;
}

/** Drops the live token → path grants; paths keep their stable token. */
export function clearActiveMediaTokens() {
  mediaTokens.clear();
}

export function clearAllMediaTokens() {
  mediaTokens.clear();
  mediaPathTokens.clear();
}

/**
 * Streams a registered file. Seeking a <video> to an unbuffered position issues
 * Range requests; serving the whole file instead stalls the media pipeline
 * (video "plays" but time never advances).
 */
export function handleMediaRequest(request: Request, response: Response) {
  const token = String(request.params.token ?? "");
  const filePath = mediaTokens.get(token);
  if (!filePath || !fs.existsSync(filePath)) {
    response.status(404).send("Not found");
    return;
  }

  const stat = fs.statSync(filePath);
  const download = request.query.download === "1";
  const headers: Record<string, string> = {
    "Content-Type": mediaContentType(filePath),
    "Accept-Ranges": "bytes",
    "Cache-Control": "no-store"
  };
  if (download) {
    headers["Content-Disposition"] = `attachment; filename="${path.basename(filePath).replace(/["\\]/g, "")}"`;
  }

  const rangeHeader = request.headers.range;
  const match = rangeHeader ? /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim()) : null;
  if (match && (match[1] || match[2])) {
    const start = match[1] ? Number(match[1]) : Math.max(0, stat.size - Number(match[2]));
    const end = match[1] && match[2] ? Math.min(Number(match[2]), stat.size - 1) : stat.size - 1;
    if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= stat.size) {
      response.writeHead(416, { ...headers, "Content-Range": `bytes */${stat.size}` });
      response.end();
      return;
    }
    response.writeHead(206, {
      ...headers,
      "Content-Range": `bytes ${start}-${end}/${stat.size}`,
      "Content-Length": String(end - start + 1)
    });
    fs.createReadStream(filePath, { start, end }).pipe(response);
    return;
  }

  response.writeHead(200, { ...headers, "Content-Length": String(stat.size) });
  fs.createReadStream(filePath).pipe(response);
}

export function mediaContentType(filePath: string) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".mp4" || ext === ".m4v") return "video/mp4";
  if (ext === ".mov") return "video/quicktime";
  if (ext === ".webm") return "video/webm";
  if (ext === ".mp3") return "audio/mpeg";
  if (ext === ".aac") return "audio/aac";
  if (ext === ".m4a") return "audio/mp4";
  if (ext === ".ogg") return "audio/ogg";
  if (ext === ".flac") return "audio/flac";
  if (ext === ".wav") return "audio/wav";
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  if (ext === ".png") return "image/png";
  if (ext === ".gif") return "image/gif";
  if (ext === ".webp") return "image/webp";
  return "application/octet-stream";
}
