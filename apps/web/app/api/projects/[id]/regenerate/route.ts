import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import type { CaptionWord, DraftRegenerateTarget, Project } from "@vokk/shared";
import { wordsToCaptionChunks } from "@vokk/shared/captions";
import { createScenePlan, createSilenceCuts, createZooms } from "@vokk/shared/server/autoEdit";
import { musicVolumeForPreset, pickAutoMusicTrack } from "@vokk/shared/server/autoMusic";
import { autoPlaceBroll } from "@vokk/shared/server/broll";
import {
  getCaptionStyles,
  getCaptions,
  getMusicTracks,
  getProject,
  getProjectBundle,
  getScenes,
  getTranscript,
  markProjectDraftChanged,
  replaceCaptions,
  replaceCuts,
  replaceScenes,
  replaceZooms,
  updateProjectMusic,
  updateProjectThumbnail
} from "@vokk/shared/server/db";
import { env } from "@vokk/shared/server/env";
import { projectPaths } from "@vokk/shared/server/files";

export const runtime = "nodejs";

const TARGETS: DraftRegenerateTarget[] = ["captions", "pacing", "broll", "music", "thumbnail"];

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const body = (await request.json().catch(() => ({}))) as {
    target?: DraftRegenerateTarget;
    targets?: DraftRegenerateTarget[];
  };
  const targets = normalizeTargets(body);

  if (targets.length === 0) {
    return NextResponse.json({ error: "Choose at least one regenerate target." }, { status: 400 });
  }

  const project = getProject(id);
  if (!project) {
    return NextResponse.json({ error: "Project not found." }, { status: 404 });
  }

  try {
    for (const target of targets) {
      if (target === "captions") regenerateCaptions(project);
      if (target === "broll") await regenerateBroll(project);
      if (target === "pacing") await regeneratePacing(project);
      if (target === "music") regenerateMusic(project);
      if (target === "thumbnail") regenerateThumbnail(project);
    }
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Regeneration failed." },
      { status: 409 }
    );
  }

  const bundle = getProjectBundle(id);
  return NextResponse.json({ targets, bundle });
}

function normalizeTargets(body: { target?: DraftRegenerateTarget; targets?: DraftRegenerateTarget[] }) {
  const requestedTargets = Array.isArray(body.targets) ? body.targets : body.target ? [body.target] : [];
  const uniqueTargets = new Set<DraftRegenerateTarget>();

  for (const target of requestedTargets) {
    if (TARGETS.includes(target)) uniqueTargets.add(target);
  }

  return TARGETS.filter((target) => uniqueTargets.has(target));
}

function regenerateCaptions(project: Project) {
  const transcript = getTranscript(project.id);
  if (!transcript?.word_timestamps.length) {
    throw new Error("No transcript words are available for caption regeneration.");
  }

  const style =
    getCaptionStyles().find((item) => item.id === project.caption_style_id) ??
    getCaptionStyles()[0];
  const captions = wordsToCaptionChunks({
    projectId: project.id,
    words: transcript.word_timestamps,
    maxWordsPerChunk: style?.max_words_per_chunk ?? 4
  });

  replaceCaptions(project.id, captions);
  markProjectDraftChanged(project.id);
}

async function regenerateBroll(project: Project) {
  if (!env("PEXELS_API_KEY")) {
    throw new Error("Pexels API key is not configured, so automatic B-roll cannot run.");
  }

  const scenes = getScenes(project.id);
  if (scenes.length === 0) {
    throw new Error("No scenes are available for B-roll regeneration.");
  }

  const nextScenes = await autoPlaceBroll(project, scenes);
  replaceScenes(project.id, nextScenes);
  markProjectDraftChanged(project.id);
}

async function regeneratePacing(project: Project) {
  const captions = getCaptions(project.id);
  const words = getTranscript(project.id)?.word_timestamps ?? captionsToWords(captions);
  if (words.length === 0 && captions.length === 0) {
    throw new Error("No captions or transcript are available for pacing regeneration.");
  }

  if (words.length > 0) replaceScenes(project.id, await createScenePlan(project, words));
  replaceCuts(project.id, createSilenceCuts(project.id, words));
  replaceZooms(project.id, createZooms(project.id, captions));
  markProjectDraftChanged(project.id);
}

function regenerateMusic(project: Project) {
  const tracks = getMusicTracks();
  if (tracks.length === 0) {
    throw new Error("No local music tracks are available.");
  }

  const track = pickAutoMusicTrack(project, getTranscriptText(project.id), tracks);
  if (!track) {
    throw new Error("No local music tracks are available.");
  }
  updateProjectMusic(project.id, {
    bgMusicPath: track.local_path,
    bgMusicVolume: musicVolumeForPreset(project)
  });
}

function regenerateThumbnail(project: Project) {
  const paths = projectPaths(project.id);
  const frames = fs.existsSync(paths.framesDir)
    ? fs
        .readdirSync(paths.framesDir)
        .filter((file) => /\.(jpe?g|png|webp)$/i.test(file))
        .sort()
    : [];

  if (frames.length === 0) {
    throw new Error("No extracted frames are available for thumbnail regeneration.");
  }

  const usableFrames = frames.slice(Math.floor(frames.length * 0.12), Math.max(Math.ceil(frames.length * 0.86), 1));
  const candidates = usableFrames.length ? usableFrames : frames;
  const currentFile = project.thumbnail_path ? path.basename(project.thumbnail_path) : null;
  const currentIndex = currentFile ? candidates.indexOf(currentFile) : -1;
  const nextIndex = currentIndex >= 0 ? (currentIndex + 1) % candidates.length : Math.floor(candidates.length * 0.35);
  updateProjectThumbnail(project.id, path.join(paths.framesDir, candidates[nextIndex]));
}

function getTranscriptText(projectId: string) {
  const transcript = getTranscript(projectId);
  if (transcript?.full_text.trim()) return transcript.full_text;
  return getCaptions(projectId)
    .map((caption) => caption.text)
    .join(" ")
    .trim();
}

function captionsToWords(captions: ReturnType<typeof getCaptions>): CaptionWord[] {
  return captions.flatMap((caption) => caption.words);
}
