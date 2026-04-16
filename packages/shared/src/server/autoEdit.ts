import { randomUUID } from "node:crypto";
import type {
  CaptionChunk,
  CaptionWord,
  Cut,
  Overlay,
  Project,
  Scene,
  SceneTransition,
  SceneVisualFilter,
  ZoomKeyframe
} from "../types";
import { roundTime } from "../captions";
import { generateHookTitle, segmentScenesWithOpenAI } from "./openai";

type SceneDraft = Pick<
  Scene,
  "start_time" | "end_time" | "summary" | "broll_keyword" | "broll_search_query"
> &
  Partial<Pick<Scene, "visual_filter" | "transition_in" | "transition_out">>;

export async function createDraftLayers(project: Project, words: CaptionWord[], captions: CaptionChunk[]) {
  const transcript = words.map((word) => word.word).join(" ");
  const [aiHook, aiScenes] = await Promise.all([
    generateHookTitle(transcript),
    segmentScenesWithOpenAI(words)
  ]);

  const sceneDrafts = aiScenes?.length ? aiScenes : makeHeuristicScenes(project, words);
  const scenes = sceneDrafts.map((scene, index) => normalizeScene(project, scene, sceneDrafts[index - 1], index));

  for (let index = 1; index < scenes.length; index += 1) {
    scenes[index - 1].transition_out = scenes[index].transition_in;
  }
  if (scenes.at(-1)) scenes[scenes.length - 1].transition_out = "cut";

  return {
    scenes,
    overlays: [makeHookOverlay(project.id, aiHook ?? makeHeuristicHook(transcript), project.duration_seconds ?? 12)],
    cuts: makeSilenceCuts(project.id, words),
    zooms: makeZooms(project.id, captions)
  };
}

function makeHeuristicScenes(project: Project, words: CaptionWord[]): SceneDraft[] {
  const duration = project.duration_seconds || Math.max(words.at(-1)?.end ?? 12, 12);
  const scenes: SceneDraft[] = [];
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
  project: Project,
  scene: SceneDraft,
  previousScene: SceneDraft | undefined,
  index: number
): Scene {
  const transitionIn = index === 0 ? "cut" : normalizeTransition(scene.transition_in, pickBoundaryTransition(scene, previousScene, index, project));

  return {
    id: randomUUID(),
    project_id: project.id,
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
    visual_filter: normalizeVisualFilter(scene.visual_filter, pickSceneFilter(scene, index, project)),
    transition_in: transitionIn,
    transition_out: normalizeTransition(scene.transition_out, transitionIn),
    ai_confidence: 0.62,
    source: "ai"
  };
}

function pickSceneFilter(scene: SceneDraft, index: number, project: Project): SceneVisualFilter {
  const text = `${scene.summary} ${scene.broll_keyword ?? ""} ${scene.broll_search_query ?? ""}`.toLowerCase();

  if (project.auto_edit_preset === "minimal_podcast") {
    return index % 3 === 0 ? "cinematic_warm" : "none";
  }

  if (/\b(ai|code|data|tech|software|system|algorithm|automation|digital)\b/.test(text)) {
    return index % 2 === 0 ? "teal_orange" : "clean_pop";
  }

  if (/\b(old|memory|history|past|retro|archive|before)\b/.test(text)) {
    return "vhs";
  }

  if (/\b(risk|mistake|problem|warning|fail|cost|hard|dark)\b/.test(text)) {
    return "mono_noir";
  }

  if (/\b(growth|launch|win|result|future|idea|reveal|secret|magic)\b/.test(text)) {
    return project.auto_edit_preset === "hype_launch" ? "soft_glow" : "clean_pop";
  }

  const rotation: SceneVisualFilter[] =
    project.auto_edit_preset === "hype_launch"
      ? ["clean_pop", "soft_glow", "cinematic_warm"]
      : ["clean_pop", "cinematic_warm", "teal_orange", "none"];

  return rotation[index % rotation.length];
}

function pickBoundaryTransition(
  scene: SceneDraft,
  previousScene: SceneDraft | undefined,
  index: number,
  project: Project
): SceneTransition {
  if (!previousScene) return "cut";

  const previousKeyword = (previousScene.broll_keyword ?? "").toLowerCase();
  const nextKeyword = (scene.broll_keyword ?? "").toLowerCase();
  const summaryShift = hasMeaningfulShift(previousScene.summary, scene.summary);
  const timingGap = Math.abs(scene.start_time - previousScene.end_time);
  const shouldTransition = timingGap > 0.2 || summaryShift || (previousKeyword && nextKeyword && previousKeyword !== nextKeyword);

  if (!shouldTransition) return "cut";

  if (project.auto_edit_preset === "minimal_podcast") {
    return index % 3 === 0 ? "fade" : "cut";
  }

  const energetic: SceneTransition[] =
    project.auto_edit_preset === "hype_launch"
      ? ["glow", "burn", "whip", "glitch", "zoom_blur"]
      : ["fade", "glow", "whip", "zoom_blur", "slide", "scale_pop"];

  return energetic[index % energetic.length];
}

function hasMeaningfulShift(previousSummary: string, nextSummary: string) {
  const previousWords = contentWords(previousSummary);
  const nextWords = contentWords(nextSummary);
  if (previousWords.size === 0 || nextWords.size === 0) return true;

  let overlap = 0;
  for (const word of nextWords) {
    if (previousWords.has(word)) overlap += 1;
  }

  return overlap / Math.min(previousWords.size, nextWords.size) < 0.35;
}

function contentWords(value: string) {
  const stop = new Set(["this", "that", "with", "from", "about", "your", "have", "will", "just", "when", "what"]);
  return new Set(
    value
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((word) => word.length > 4 && !stop.has(word))
  );
}

function normalizeVisualFilter(value: unknown, fallback: SceneVisualFilter): SceneVisualFilter {
  const allowed: SceneVisualFilter[] = [
    "none",
    "clean_pop",
    "cinematic_warm",
    "teal_orange",
    "soft_glow",
    "mono_noir",
    "vhs"
  ];
  return typeof value === "string" && allowed.includes(value as SceneVisualFilter)
    ? (value as SceneVisualFilter)
    : fallback;
}

function normalizeTransition(value: unknown, fallback: SceneTransition): SceneTransition {
  const allowed: SceneTransition[] = [
    "cut",
    "fade",
    "slide",
    "scale_pop",
    "glow",
    "burn",
    "glitch",
    "whip",
    "zoom_blur"
  ];
  return typeof value === "string" && allowed.includes(value as SceneTransition)
    ? (value as SceneTransition)
    : fallback;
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
