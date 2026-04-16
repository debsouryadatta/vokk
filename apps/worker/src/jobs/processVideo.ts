import path from "node:path";
import { randomUUID } from "node:crypto";
import {
  assertProcessableVideo,
  extractAudio,
  extractFrameThumbnails,
  probeDuration
} from "@vokk/shared/server/ffmpeg";
import { transcribeWithAssemblyAI } from "@vokk/shared/server/assemblyai";
import { createDraftLayers } from "@vokk/shared/server/autoEdit";
import { musicVolumeForPreset, pickAutoMusicTrack } from "@vokk/shared/server/autoMusic";
import {
  getCaptionStyles,
  getMusicTracks,
  getProject,
  replaceCaptions,
  replaceCuts,
  replaceOverlays,
  replaceScenes,
  replaceTranscript,
  replaceZooms,
  updateProjectMusic,
  updateProjectDuration,
  updateProjectStatus
} from "@vokk/shared/server/db";
import { projectPaths } from "@vokk/shared/server/files";
import { fallbackTranscript, wordsToCaptionChunks } from "@vokk/shared/captions";
import type { CaptionWord, ProcessVideoJob, Transcript } from "@vokk/shared";

export async function processVideoJob(data: ProcessVideoJob) {
  const project = getProject(data.projectId);
  if (!project || !project.original_path) {
    throw new Error("Project or uploaded video was not found.");
  }

  updateProjectStatus(project.id, "processing");
  const paths = projectPaths(project.id);
  const duration = await probeDuration(project.original_path);
  assertProcessableVideo(project.original_path, duration);
  updateProjectDuration(project.id, duration);

  await Promise.allSettled([
    extractAudio(project.original_path, paths.originalAudio),
    extractFrameThumbnails(project.original_path, path.join(paths.framesDir, "frame-%03d.jpg"))
  ]);

  const transcription = await transcribeWithAssemblyAI(project.original_path);
  const words = normalizeWords(transcription?.words?.length ? transcription.words : fallbackTranscript(duration));
  const fullText = transcription?.text || words.map((word) => word.word).join(" ");

  const transcript: Transcript = {
    id: randomUUID(),
    project_id: project.id,
    full_text: fullText,
    word_timestamps: words,
    language: transcription?.language || "en"
  };

  replaceTranscript(transcript);

  const style = getCaptionStyles().find((item) => item.id === project.caption_style_id) ?? getCaptionStyles()[0];
  const captions = wordsToCaptionChunks({
    projectId: project.id,
    words,
    maxWordsPerChunk: style?.max_words_per_chunk ?? 4
  });
  replaceCaptions(project.id, captions);

  const refreshedProject = { ...project, duration_seconds: duration };
  const draft = await createDraftLayers(refreshedProject, words, captions);
  replaceScenes(project.id, draft.scenes);
  replaceOverlays(project.id, draft.overlays);
  replaceCuts(project.id, draft.cuts);
  replaceZooms(project.id, draft.zooms);

  const musicTrack = pickAutoMusicTrack(refreshedProject, fullText, getMusicTracks());
  if (musicTrack) {
    updateProjectMusic(project.id, {
      bgMusicPath: musicTrack.local_path,
      bgMusicVolume: musicVolumeForPreset(refreshedProject)
    });
  }

  updateProjectStatus(project.id, "ready");
}

function normalizeWords(words: CaptionWord[]) {
  return words.map((word) => ({
    ...word,
    start: Number(word.start.toFixed(2)),
    end: Number(word.end.toFixed(2))
  }));
}
