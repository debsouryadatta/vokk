import { randomUUID } from "node:crypto";
import type { CaptionChunk, CaptionWord, Cut, Overlay, Project, Scene, ZoomKeyframe } from "../types";
import { roundTime } from "../captions";
import { generateHookTitle, segmentScenesWithOpenAI } from "./openai";

export async function createDraftLayers(project: Project, words: CaptionWord[], captions: CaptionChunk[]) {
  const transcript = words.map((word) => word.word).join(" ");
  const [aiHook, aiScenes] = await Promise.all([
    generateHookTitle(transcript),
    segmentScenesWithOpenAI(words)
  ]);

  const scenes = (aiScenes?.length ? aiScenes : makeHeuristicScenes(project, words)).map((scene, index) =>
    normalizeScene(project.id, scene, index)
  );

  return {
    scenes,
    overlays: [makeHookOverlay(project.id, aiHook ?? makeHeuristicHook(transcript), project.duration_seconds ?? 12)],
    cuts: makeSilenceCuts(project.id, words),
    zooms: makeZooms(project.id, captions)
  };
}

function makeHeuristicScenes(project: Project, words: CaptionWord[]) {
  const duration = project.duration_seconds || Math.max(words.at(-1)?.end ?? 12, 12);
  const scenes: Array<Pick<Scene, "start_time" | "end_time" | "summary" | "broll_keyword" | "broll_search_query">> = [];
  const target = 6;

  for (let start = 0; start < duration; start += target) {
    const end = Math.min(start + target, duration);
    const sceneWords = words.filter((word) => word.start >= start && word.start < end);
    const summary = sceneWords.slice(0, 12).map((word) => word.word).join(" ") || "Talking-head segment";
    const keywords = pickKeywords(sceneWords);
    scenes.push({
      start_time: roundTime(start),
      end_time: roundTime(end),
      summary,
      broll_keyword: keywords[0] ?? "technology workspace",
      broll_search_query: keywords.length ? `${keywords.join(" ")} technology b roll` : "technology workspace b roll"
    });
  }

  return scenes;
}

function normalizeScene(
  projectId: string,
  scene: Pick<Scene, "start_time" | "end_time" | "summary" | "broll_keyword" | "broll_search_query">,
  index: number
): Scene {
  return {
    id: randomUUID(),
    project_id: projectId,
    scene_index: index,
    start_time: roundTime(scene.start_time),
    end_time: roundTime(Math.max(scene.end_time, scene.start_time + 1)),
    summary: scene.summary || "Scene",
    broll_keyword: scene.broll_keyword,
    broll_search_query: scene.broll_search_query,
    broll_asset_path: null,
    broll_asset_type: "none",
    broll_layout: "rounded",
    broll_position_x: 50,
    broll_position_y: 50,
    broll_zoom: "none",
    broll_start_frame: 0,
    transition_in: "cut",
    transition_out: "fade",
    ai_confidence: 0.62,
    source: "ai"
  };
}

function makeHookOverlay(projectId: string, title: string, durationSeconds: number): Overlay {
  return {
    id: randomUUID(),
    project_id: projectId,
    type: "hook_title",
    start_time: 0,
    end_time: Math.min(Math.max(durationSeconds * 0.18, 2.8), 4),
    text: title,
    asset_path: null,
    position_x: 50,
    position_y: 18,
    scale: 1,
    rotation: 0,
    animation: "pop",
    style_json: {
      color: "#fbf7ee",
      accent: "#b6f36b",
      shadow: "rgba(0,0,0,0.42)"
    },
    source: "ai"
  };
}

function makeHeuristicHook(transcript: string) {
  const clean = transcript.replace(/\s+/g, " ").trim();
  if (!clean) return "Make Complex Ideas Click";
  const first = clean.split(/[.!?]/)[0]?.trim() ?? clean;
  return first.length > 58 ? `${first.slice(0, 55).trim()}...` : first;
}

function makeSilenceCuts(projectId: string, words: CaptionWord[]): Cut[] {
  const cuts: Cut[] = [];
  for (let index = 1; index < words.length; index += 1) {
    const previous = words[index - 1];
    const current = words[index];
    const gap = current.start - previous.end;
    if (gap >= 0.85) {
      cuts.push({
        id: randomUUID(),
        project_id: projectId,
        start_time: roundTime(previous.end),
        end_time: roundTime(current.start),
        reason: "silence",
        transcript_excerpt: "Long pause",
        is_applied: false,
        source: "ai"
      });
    }
  }
  return cuts;
}

function makeZooms(projectId: string, captions: CaptionChunk[]): ZoomKeyframe[] {
  return captions
    .filter((caption) => caption.words.some((word) => word.highlight))
    .filter((_, index) => index % 5 === 0)
    .slice(0, 10)
    .map((caption) => ({
      id: randomUUID(),
      project_id: projectId,
      start_time: caption.start_time,
      end_time: Math.min(caption.end_time + 0.35, caption.start_time + 1.4),
      scale_from: 1,
      scale_to: 1.055,
      position_x: 50,
      position_y: 50,
      source: "ai" as const
    }));
}

function pickKeywords(words: CaptionWord[]) {
  const stop = new Set(["this", "that", "with", "from", "about", "your", "have", "will", "just", "when"]);
  const counts = new Map<string, number>();

  for (const word of words) {
    const normalized = word.word.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (normalized.length < 5 || stop.has(normalized)) continue;
    counts.set(normalized, (counts.get(normalized) ?? 0) + 1);
  }

  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([word]) => word);
}
