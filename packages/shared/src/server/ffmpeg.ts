import { execFile } from "node:child_process";
import fs from "node:fs";
import { promisify } from "node:util";
import { buildPlaybackSegments, normalizeAppliedCuts } from "../cuts";
import { EXPORT_PRESETS } from "../constants";
import type { Cut, ExportPresetId } from "../types";
import { env } from "./env";

const run = promisify(execFile);

export async function probeDuration(filePath: string) {
  const { stdout } = await run(ffprobePath(), [
    "-v",
    "error",
    "-show_entries",
    "format=duration",
    "-of",
    "default=noprint_wrappers=1:nokey=1",
    filePath
  ]);

  const duration = Number(stdout.trim());
  return Number.isFinite(duration) ? Math.round(duration * 100) / 100 : 0;
}

export async function extractAudio(inputPath: string, outputPath: string) {
  await run(ffmpegPath(), ["-y", "-i", inputPath, "-vn", "-acodec", "aac", outputPath]);
}

export async function generateWaveform(inputPath: string, outputPath: string) {
  try {
    await run(ffmpegPath(), [
      "-y",
      "-i",
      inputPath,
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
    inputPath,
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
  cuts: Cut[] = []
) {
  const preset = EXPORT_PRESETS.find((item) => item.id === presetId) ?? EXPORT_PRESETS[0];
  const vf = [
    `scale=${preset.width}:${preset.height}:force_original_aspect_ratio=decrease`,
    `pad=${preset.width}:${preset.height}:(ow-iw)/2:(oh-ih)/2`,
    "setsar=1",
    "fps=30"
  ].join(",");
  const inputDuration = await probeDuration(inputPath);
  const hasAppliedCuts = normalizeAppliedCuts(cuts, inputDuration).length > 0;

  if (hasAppliedCuts) {
    await exportTrimmedWithFfmpeg(inputPath, outputPath, vf, bgMusicPath, bgMusicVolume, cuts, inputDuration);
    return;
  }

  if (bgMusicPath && fs.existsSync(bgMusicPath)) {
    await run(ffmpegPath(), [
      "-y",
      "-i",
      inputPath,
      "-stream_loop",
      "-1",
      "-i",
      bgMusicPath,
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
    ]);
    return;
  }

  await run(ffmpegPath(), [
    "-y",
    "-i",
    inputPath,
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
  ]);
}

async function exportTrimmedWithFfmpeg(
  inputPath: string,
  outputPath: string,
  videoFilter: string,
  bgMusicPath: string | null,
  bgMusicVolume: number,
  cuts: Cut[],
  inputDuration: number
) {
  const segments = buildPlaybackSegments(inputDuration, cuts);
  if (segments.length === 0) {
    throw new Error("No playable video remains after trims.");
  }

  const segmentFilters = segments.flatMap((segment, index) => [
    `[0:v]trim=start=${formatFfmpegTime(segment.sourceStart)}:end=${formatFfmpegTime(segment.sourceEnd)},setpts=PTS-STARTPTS,${videoFilter}[v${index}]`,
    `[0:a]atrim=start=${formatFfmpegTime(segment.sourceStart)}:end=${formatFfmpegTime(segment.sourceEnd)},asetpts=PTS-STARTPTS[a${index}]`
  ]);
  const concatInputs = segments.map((_, index) => `[v${index}][a${index}]`).join("");
  const concatFilter = `${concatInputs}concat=n=${segments.length}:v=1:a=1[vbase][abase]`;

  if (bgMusicPath && fs.existsSync(bgMusicPath)) {
    await run(ffmpegPath(), [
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
    ]);
    return;
  }

  await run(ffmpegPath(), [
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
  ]);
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
  return env("FFMPEG_PATH", "ffmpeg");
}

function ffprobePath() {
  const configured = env("FFPROBE_PATH", "");
  if (configured) return configured;
  const ffmpeg = ffmpegPath();
  return ffmpeg.endsWith("ffmpeg") ? ffmpeg.replace(/ffmpeg$/, "ffprobe") : "ffprobe";
}

export function assertProcessableVideo(filePath: string, durationSeconds: number) {
  if (!fs.existsSync(filePath)) {
    throw new Error("Uploaded video was not found on disk.");
  }
  if (durationSeconds > 185) {
    throw new Error("VOKK accepts videos up to about 3 minutes.");
  }
}
