import { execFile, spawn } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import { promisify } from "node:util";
import { buildPlaybackSegments, normalizeAppliedCuts } from "../cuts";
import { EXPORT_PRESETS } from "../constants";
import type { Cut, ExportPresetId } from "../types";
import { env } from "./env";
import { resolveInsideData } from "./files";

const run = promisify(execFile);
const require = createRequire(import.meta.url);
const bundledFfmpeg = require("ffmpeg-static") as string | null;
const bundledFfprobe = require("ffprobe-static") as { path?: string } | string | null;

export async function probeDuration(filePath: string) {
  const { stdout } = await run(ffprobePath(), [
    "-v",
    "error",
    "-show_entries",
    "format=duration",
    "-of",
    "default=noprint_wrappers=1:nokey=1",
    resolveInsideData(filePath)
  ]);

  const duration = Number(stdout.trim());
  return Number.isFinite(duration) ? Math.round(duration * 100) / 100 : 0;
}

export async function extractAudio(inputPath: string, outputPath: string) {
  await run(ffmpegPath(), ["-y", "-i", resolveInsideData(inputPath), "-vn", "-acodec", "aac", outputPath]);
}

export async function generateWaveform(inputPath: string, outputPath: string) {
  try {
    await run(ffmpegPath(), [
      "-y",
      "-i",
      resolveInsideData(inputPath),
      "-filter_complex",
      "aformat=channel_layouts=mono,showwavespic=s=1800x240:colors=#B6F36B",
      "-frames:v",
      "1",
      outputPath
    ]);
  } catch {
    await createFallbackWaveform(outputPath);
  }
}

export async function extractFrameThumbnails(inputPath: string, outputPattern: string) {
  await run(ffmpegPath(), [
    "-y",
    "-i",
    resolveInsideData(inputPath),
    "-vf",
    "fps=1/5,scale=320:-1",
    "-q:v",
    "3",
    outputPattern
  ]);
}

export async function exportWithFfmpeg(
  inputPath: string,
  outputPath: string,
  presetId: ExportPresetId,
  bgMusicPath: string | null = null,
  bgMusicVolume = 0.12,
  cuts: Cut[] = [],
  onProgress?: (progress: number) => void
) {
  const preset = EXPORT_PRESETS.find((item) => item.id === presetId) ?? EXPORT_PRESETS[0];
  const resolvedInputPath = resolveInsideData(inputPath);
  const resolvedBgMusicPath = bgMusicPath ? resolveInsideData(bgMusicPath) : null;
  const vf = [
    `scale=${preset.width}:${preset.height}:force_original_aspect_ratio=decrease`,
    `pad=${preset.width}:${preset.height}:(ow-iw)/2:(oh-ih)/2`,
    "setsar=1",
    "fps=30"
  ].join(",");
  const inputDuration = await probeDuration(resolvedInputPath);
  const hasAppliedCuts = normalizeAppliedCuts(cuts, inputDuration).length > 0;

  if (hasAppliedCuts) {
    await exportTrimmedWithFfmpeg(
      resolvedInputPath,
      outputPath,
      vf,
      resolvedBgMusicPath,
      bgMusicVolume,
      cuts,
      inputDuration,
      onProgress
    );
    return;
  }

  if (resolvedBgMusicPath && fs.existsSync(resolvedBgMusicPath)) {
    await runFfmpeg(
      [
        "-y",
        "-i",
        resolvedInputPath,
        "-stream_loop",
        "-1",
        "-i",
        resolvedBgMusicPath,
        "-filter_complex",
        [
          `[0:v]${vf}[v]`,
          `[0:a]volume=1[a0]`,
          `[1:a]volume=${Math.min(1, Math.max(0, bgMusicVolume))}[a1]`,
          "[a0][a1]amix=inputs=2:duration=first:dropout_transition=2[a]"
        ].join(";"),
        "-map",
        "[v]",
        "-map",
        "[a]",
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-crf",
        "18",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        "-b:a",
        "192k",
        "-movflags",
        "+faststart",
        "-shortest",
        outputPath
      ],
      inputDuration,
      onProgress
    );
    return;
  }

  await runFfmpeg(
    [
      "-y",
      "-i",
      resolvedInputPath,
      "-vf",
      vf,
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-crf",
      "18",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      "-movflags",
      "+faststart",
      outputPath
    ],
    inputDuration,
    onProgress
  );
}

async function exportTrimmedWithFfmpeg(
  inputPath: string,
  outputPath: string,
  videoFilter: string,
  bgMusicPath: string | null,
  bgMusicVolume: number,
  cuts: Cut[],
  inputDuration: number,
  onProgress?: (progress: number) => void
) {
  const segments = buildPlaybackSegments(inputDuration, cuts);
  if (segments.length === 0) {
    throw new Error("No playable video remains after trims.");
  }
  const outputDuration = segments.reduce((total, segment) => total + (segment.sourceEnd - segment.sourceStart), 0);

  const segmentFilters = segments.flatMap((segment, index) => [
    `[0:v]trim=start=${formatFfmpegTime(segment.sourceStart)}:end=${formatFfmpegTime(segment.sourceEnd)},setpts=PTS-STARTPTS,${videoFilter}[v${index}]`,
    `[0:a]atrim=start=${formatFfmpegTime(segment.sourceStart)}:end=${formatFfmpegTime(segment.sourceEnd)},asetpts=PTS-STARTPTS[a${index}]`
  ]);
  const concatInputs = segments.map((_, index) => `[v${index}][a${index}]`).join("");
  const concatFilter = `${concatInputs}concat=n=${segments.length}:v=1:a=1[vbase][abase]`;

  if (bgMusicPath && fs.existsSync(bgMusicPath)) {
    await runFfmpeg(
      [
        "-y",
        "-i",
        inputPath,
        "-stream_loop",
        "-1",
        "-i",
        bgMusicPath,
        "-filter_complex",
        [
          ...segmentFilters,
          concatFilter,
          `[abase]volume=1[a0]`,
          `[1:a]volume=${Math.min(1, Math.max(0, bgMusicVolume))}[a1]`,
          "[a0][a1]amix=inputs=2:duration=first:dropout_transition=2[a]"
        ].join(";"),
        "-map",
        "[vbase]",
        "-map",
        "[a]",
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-crf",
        "18",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        "-b:a",
        "192k",
        "-movflags",
        "+faststart",
        "-shortest",
        outputPath
      ],
      outputDuration,
      onProgress
    );
    return;
  }

  await runFfmpeg(
    [
      "-y",
      "-i",
      inputPath,
      "-filter_complex",
      [...segmentFilters, concatFilter].join(";"),
      "-map",
      "[vbase]",
      "-map",
      "[abase]",
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-crf",
      "18",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      "-movflags",
      "+faststart",
      outputPath
    ],
    outputDuration,
    onProgress
  );
}

function runFfmpeg(args: string[], durationSeconds: number, onProgress?: (progress: number) => void) {
  const ffmpegArgs = onProgress ? withProgressArgs(args) : args;

  return new Promise<void>((resolve, reject) => {
    const child = spawn(ffmpegPath(), ffmpegArgs, { stdio: ["ignore", "ignore", "pipe"] });
    let stderr = "";
    let progressBuffer = "";

    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (chunk: string) => {
      stderr += chunk;

      if (!onProgress || durationSeconds <= 0) return;

      progressBuffer += chunk;
      const lines = progressBuffer.split(/\r?\n/);
      progressBuffer = lines.pop() ?? "";

      for (const line of lines) {
        const progress = parseFfmpegProgressLine(line, durationSeconds);
        if (progress !== null) onProgress(progress);
      }
    });

    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) {
        onProgress?.(1);
        resolve();
        return;
      }

      reject(new Error(`ffmpeg exited with code ${code ?? "unknown"}${stderr ? `:\n${stderr.slice(-4000)}` : ""}`));
    });
  });
}

function withProgressArgs(args: string[]) {
  const nextArgs = [...args];
  const insertAt = nextArgs[0] === "-y" ? 1 : 0;
  nextArgs.splice(insertAt, 0, "-progress", "pipe:2", "-nostats");
  return nextArgs;
}

function parseFfmpegProgressLine(line: string, durationSeconds: number) {
  if (line === "progress=end") return 1;

  const [key, rawValue] = line.split("=");
  if (!rawValue || rawValue === "N/A") return null;

  if (key === "out_time_ms" || key === "out_time_us") {
    return clampProgress(Number(rawValue) / 1_000_000 / durationSeconds);
  }

  if (key === "out_time") {
    return clampProgress(parseTimestamp(rawValue) / durationSeconds);
  }

  return null;
}

function parseTimestamp(value: string) {
  const match = value.match(/^(\d+):(\d+):(\d+(?:\.\d+)?)$/);
  if (!match) return 0;
  return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]);
}

function clampProgress(value: number) {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

function formatFfmpegTime(time: number) {
  return time.toFixed(3).replace(/\.?0+$/, "");
}

async function createFallbackWaveform(outputPath: string) {
  await run(ffmpegPath(), [
    "-y",
    "-f",
    "lavfi",
    "-i",
    "color=c=#181818:s=1800x240",
    "-frames:v",
    "1",
    outputPath
  ]);
}

function ffmpegPath() {
  const configured = env("FFMPEG_PATH", "");
  if (configured) return configured;
  return executablePath(bundledFfmpeg) ?? "ffmpeg";
}

function ffprobePath() {
  const configured = env("FFPROBE_PATH", "");
  if (configured) return configured;
  const bundled = bundledFfprobePath();
  if (bundled) return bundled;
  const ffmpeg = ffmpegPath();
  return ffmpeg.endsWith("ffmpeg") ? ffmpeg.replace(/ffmpeg$/, "ffprobe") : "ffprobe";
}

function bundledFfprobePath() {
  if (typeof bundledFfprobe === "string") {
    return executablePath(bundledFfprobe);
  }
  return executablePath(bundledFfprobe?.path);
}

function executablePath(candidate: string | null | undefined) {
  return candidate && fs.existsSync(candidate) ? candidate : null;
}

export function assertProcessableVideo(filePath: string, durationSeconds: number) {
  if (!fs.existsSync(resolveInsideData(filePath))) {
    throw new Error("Uploaded video was not found on disk.");
  }
  if (durationSeconds > 185) {
    throw new Error("VOKK accepts videos up to about 3 minutes.");
  }
}
