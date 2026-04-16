import { randomUUID } from "node:crypto";
import type {
  CaptionChunk,
  CaptionWord,
  Cut,
  Project,
  Scene,
  SceneTransition,
  SceneVisualFilter,
  ZoomKeyframe
} from "../types";
import { roundTime } from "../captions";
import { autoPlaceBroll } from "./broll";
import { segmentScenesWithOpenAI } from "./openai";

type SceneDraft = Pick<
  Scene,
  | "start_time"
  | "end_time"
  | "summary"
  | "needs_broll"
  | "broll_keyword"
  | "broll_search_query"
  | "broll_intent"
  | "broll_reason"
  | "broll_start_time"
  | "broll_end_time"
> &
  Partial<Pick<Scene, "visual_filter" | "transition_in" | "transition_out">>;

export async function createDraftLayers(project: Project, words: CaptionWord[], captions: CaptionChunk[]) {
  const scenes = await createScenePlan(project, words);
  const scenesWithBroll = await autoPlaceBroll(project, scenes);

  return {
    scenes: scenesWithBroll,
    overlays: [],
    cuts: createSilenceCuts(project.id, words),
    zooms: createZooms(project.id, captions)
  };
}

export async function createScenePlan(project: Project, words: CaptionWord[]) {
  const aiScenes = await segmentScenesWithOpenAI(words);
  const sceneDrafts = aiScenes?.length ? aiScenes : makeHeuristicScenes(project, words);
  const scenes = sceneDrafts.map((scene, index) => normalizeScene(project, scene, sceneDrafts[index - 1], index));
  return reconcileBoundaryTransitions(coverFullProjectDuration(project, scenes));
}

export function refreshScenePacing(project: Project, scenes: Scene[]) {
  const nextScenes: Scene[] = scenes.map((scene, index) => {
    const previousScene = scenes[index - 1];
    return {
      ...scene,
      visual_filter: pickSceneFilter(scene, index, project),
      transition_in: index === 0 ? "cut" : pickBoundaryTransition(scene, previousScene, index, project),
      transition_out: index === scenes.length - 1 ? "cut" : scene.transition_out,
      ai_confidence: scene.ai_confidence ?? 0.62,
      source: scene.source === "user" ? "user" : "ai"
    };
  });

  return reconcileBoundaryTransitions(coverFullProjectDuration(project, nextScenes));
}

function coverFullProjectDuration(project: Project, scenes: Scene[]) {
  if (scenes.length === 0) return scenes;
  const duration = project.duration_seconds;
  const orderedScenes = [...scenes].sort((a, b) => a.scene_index - b.scene_index);

  orderedScenes[0] = {
    ...orderedScenes[0],
    start_time: 0
  };

  for (let index = 1; index < orderedScenes.length; index += 1) {
    const previousScene = orderedScenes[index - 1];
    const scene = orderedScenes[index];
    if (scene.start_time > previousScene.end_time) {
      orderedScenes[index] = {
        ...scene,
        start_time: roundTime(previousScene.end_time)
      };
    }
  }

  if (duration && Number.isFinite(duration) && duration > 0) {
    const lastIndex = orderedScenes.length - 1;
    orderedScenes[lastIndex] = {
      ...orderedScenes[lastIndex],
      end_time: roundTime(Math.max(orderedScenes[lastIndex].end_time, duration))
    };
  }

  return orderedScenes;
}

function reconcileBoundaryTransitions(scenes: Scene[]) {
  for (let index = 1; index < scenes.length; index += 1) {
    const previousOut = scenes[index - 1].transition_out;
    const boundaryTransition = scenes[index].transition_in === "cut" && previousOut !== "cut" ? previousOut : scenes[index].transition_in;
    scenes[index].transition_in = boundaryTransition;
    scenes[index - 1].transition_out = boundaryTransition;
  }
  if (scenes.at(-1)) scenes[scenes.length - 1].transition_out = "cut";
  return scenes;
}

function makeHeuristicScenes(project: Project, words: CaptionWord[]): SceneDraft[] {
  const duration = project.duration_seconds || Math.max(words.at(-1)?.end ?? 12, 12);
  if (words.length === 0) {
    return [{
      start_time: 0,
      end_time: roundTime(duration),
      summary: "Talking-head segment",
      needs_broll: false,
      broll_keyword: "technology workspace",
      broll_search_query: "technology workspace b roll",
      broll_intent: "none",
      broll_reason: "Keep the creator visible because no transcript words were available.",
      broll_start_time: null,
      broll_end_time: null
    }];
  }

  const target = project.auto_edit_preset === "hype_launch" ? 4.2 : project.auto_edit_preset === "minimal_podcast" ? 7.5 : 5.8;
  const min = project.auto_edit_preset === "hype_launch" ? 2.2 : 3;
  const max = project.auto_edit_preset === "minimal_podcast" ? 10 : 8;
  const boundaries = new Set<number>([0]);
  let segmentStart = 0;

  for (let index = 1; index < words.length; index += 1) {
    const previous = words[index - 1];
    const current = words[index];
    const elapsed = current.start - segmentStart;
    const pause = current.start - previous.end;
    const sentenceEnd = /[.!?]$/.test(previous.word);
    const shouldCut =
      (elapsed >= min && (pause >= 0.38 || sentenceEnd) && elapsed >= target * 0.72) ||
      elapsed >= max;

    if (shouldCut) {
      boundaries.add(roundTime(current.start));
      segmentStart = current.start;
    }
  }
  boundaries.add(roundTime(duration));

  const ordered = [...boundaries].sort((a, b) => a - b);
  const scenes: SceneDraft[] = [];
  for (let index = 0; index < ordered.length - 1; index += 1) {
    const start = ordered[index];
    const end = ordered[index + 1];
    if (end - start < 0.8) continue;
    const sceneWords = words.filter((word) => word.start >= start && word.start < end);
    const summary = sceneWords.slice(0, 12).map((word) => word.word).join(" ") || "Talking-head segment";
    const keywords = pickKeywords(sceneWords);
    scenes.push({
      start_time: roundTime(start),
      end_time: roundTime(end),
      summary,
      needs_broll: shouldUseHeuristicBroll(index, ordered.length - 1, end - start, summary),
      broll_keyword: keywords[0] ?? "technology workspace",
      broll_search_query: keywords.length ? `${keywords.join(" ")} technology b roll` : "technology workspace b roll",
      broll_intent: "context",
      broll_reason: keywords.length ? "Visual support for the concept keywords." : "General visual support.",
      broll_start_time: null,
      broll_end_time: null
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
  const suggestedTransition = pickBoundaryTransition(scene, previousScene, index, project);
  const normalizedTransition = normalizeTransition(scene.transition_in, suggestedTransition);
  const transitionIn =
    index === 0
      ? "cut"
      : normalizedTransition === "cut" && suggestedTransition !== "cut"
        ? suggestedTransition
        : normalizedTransition;
  const brollWindow = normalizeBrollWindow(scene);

  return {
    id: randomUUID(),
    project_id: project.id,
    scene_index: index,
    start_time: roundTime(scene.start_time),
    end_time: roundTime(Math.max(scene.end_time, scene.start_time + 1)),
    summary: scene.summary || "Scene",
    needs_broll: Boolean(scene.needs_broll),
    broll_keyword: scene.broll_keyword,
    broll_search_query: scene.broll_search_query,
    broll_intent: normalizeBrollIntent(scene.broll_intent),
    broll_reason: scene.broll_reason ?? null,
    broll_start_time: brollWindow.start,
    broll_end_time: brollWindow.end,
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
    return index % 3 === 0 ? "light_leak" : "cut";
  }

  const energetic: SceneTransition[] =
    project.auto_edit_preset === "hype_launch"
      ? ["burn", "speed_ramp", "datamosh", "rgb_split", "zoom_blur", "whip", "liquid_warp", "snap_zoom"]
      : ["motion_blur", "snap_zoom", "burn", "speed_ramp", "light_leak", "whip", "shutter", "scale_pop"];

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
    "scale_pop",
    "glow",
    "burn",
    "glitch",
    "whip",
    "zoom_blur",
    "snap_zoom",
    "motion_blur",
    "light_leak",
    "rgb_split",
    "shutter",
    "speed_ramp",
    "datamosh",
    "liquid_warp"
  ];
  return typeof value === "string" && allowed.includes(value as SceneTransition)
    ? (value as SceneTransition)
    : fallback;
}

function normalizeBrollIntent(value: unknown): Scene["broll_intent"] {
  return value === "context" || value === "example" || value === "proof" || value === "visual_break"
    ? value
    : "none";
}

function normalizeBrollWindow(scene: SceneDraft) {
  const start = roundTime(scene.start_time);
  const end = roundTime(Math.max(scene.end_time, scene.start_time + 1));
  const rawStart = toFiniteNumber(scene.broll_start_time);
  const rawEnd = toFiniteNumber(scene.broll_end_time);

  if (rawStart !== null && rawEnd !== null && rawEnd - rawStart >= 0.45) {
    return {
      start: roundTime(Math.min(Math.max(rawStart, start), end - 0.35)),
      end: roundTime(Math.min(Math.max(rawEnd, rawStart + 0.45), end))
    };
  }

  if (!scene.needs_broll) return { start: null, end: null };

  const duration = end - start;
  if (duration <= 2.4) return { start, end };

  const leadRoom = Math.min(0.55, duration * 0.16);
  const brollDuration = Math.min(duration - leadRoom - 0.15, Math.max(1.8, duration * 0.62));
  return {
    start: roundTime(start + leadRoom),
    end: roundTime(start + leadRoom + brollDuration)
  };
}

function shouldUseHeuristicBroll(index: number, sceneCount: number, duration: number, summary: string) {
  if (sceneCount <= 1 || index === 0 || duration < 1.8) return false;
  const text = summary.toLowerCase();
  if (/\b(show|look|see|example|imagine|result|screen|demo|build|create)\b/.test(text)) return true;
  if (/\b(api|code|data|automation|workflow|tool|system|agent|software|ai)\b/.test(text)) return index % 2 === 0;
  return index % 3 === 1;
}

function toFiniteNumber(value: unknown) {
  if (value === null || value === undefined) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export function createSilenceCuts(projectId: string, words: CaptionWord[]): Cut[] {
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

export function createZooms(projectId: string, captions: CaptionChunk[]): ZoomKeyframe[] {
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
