import type { CaptionWord, Scene } from "../types";
import { env } from "./env";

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

export async function segmentScenesWithOpenAI(words: CaptionWord[]) {
  const key = env("OPENAI_API_KEY");
  if (!key || words.length === 0) return null;

  const transcript = words
    .map((word) => `[${word.start.toFixed(2)}-${word.end.toFixed(2)}] ${word.word}`)
    .join(" ");

  const output = await callResponses({
    model: "gpt-5.4-mini",
    reasoning: { effort: "low" },
    input: [
      {
        role: "system",
        content:
          "Plan short-form video scenes and B-roll like a sharp human editor. Return strict JSON array only."
      },
      {
        role: "user",
        content:
          "Return JSON array: [{start_time,end_time,summary,needs_broll,broll_keyword,broll_search_query,broll_intent,broll_reason,broll_start_time,broll_end_time,visual_filter,transition_in,transition_out}]. " +
          "Choose the number and length of scenes based on ideas, pacing, pauses, and concept shifts. Do not use a fixed scene count or fixed duration. " +
          "Avoid cutting mid-thought. Some 30 second videos may need many beats; some 60 second videos may need only a few. " +
          "Set needs_broll true only when stock footage or an image would improve comprehension, pacing, proof, or visual variety. Do not cover every scene. Target roughly 25-45% B-roll coverage by time for technical explainers, with occasional higher coverage only for hype presets. " +
          "When needs_broll is true, broll_start_time must equal start_time and broll_end_time must equal end_time because B-roll covers the full scene segment. Leave both null when needs_broll is false. " +
          "Allowed broll_intent values: none, context, example, proof, visual_break. Use none when needs_broll is false. " +
          "Make broll_search_query concise and optimized for Pexels stock video/image search; prefer concrete visual nouns over abstract words. For code, API, LLM, agent, or tool-call content, prefer searches like developer code editor, terminal, API dashboard, automation workflow, or software team instead of generic robot imagery. " +
          "Allowed visual_filter values: none, clean_pop, cinematic_warm, teal_orange, soft_glow, mono_noir, vhs. " +
          "Allowed transition values: cut, scale_pop, glow, burn, glitch, whip, zoom_blur, snap_zoom, motion_blur, speed_ramp, light_leak, rgb_split, datamosh, liquid_warp, shutter. Do not use fade or slide. " +
          "Transitions are clip-boundary effects, not scene decorations. Use transition_in only when the boundary before this scene needs motion; use cut for continuous thoughts and for the first scene. " +
          "Use burn for fire-burn reveal moments, speed_ramp for beat/velocity cuts, datamosh or rgb_split for AI/code/tool-call/failure beats, liquid_warp for dramatic visual switches, and snap_zoom/motion_blur/whip/light_leak sparingly at strong topic, example, proof, code, or energy changes. " +
          "Mirror each scene's transition_in into the previous scene's transition_out when it represents the same boundary. Transcript:\n" +
          transcript.slice(0, 12000)
      }
    ]
  });

  if (!output) return null;
  try {
    const parsed = JSON.parse(stripCodeFence(output)) as SceneDraft[];
    return parsed.filter((scene) => Number.isFinite(scene.start_time) && Number.isFinite(scene.end_time));
  } catch {
    return null;
  }
}

async function callResponses(body: Record<string, unknown>) {
  const response = await fetchWithTimeout(
    "https://api.openai.com/v1/responses",
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${env("OPENAI_API_KEY")}`,
        "content-type": "application/json"
      },
      body: JSON.stringify(body)
    },
    envNumber("OPENAI_RESPONSES_TIMEOUT_MS", 45000)
  ).catch(() => null);

  if (!response) return null;

  if (!response.ok) {
    return null;
  }

  const json = (await response.json()) as {
    output_text?: string;
    output?: Array<{
      content?: Array<{ type?: string; text?: string }>;
    }>;
  };

  if (json.output_text) return json.output_text;

  return (
    json.output
      ?.flatMap((item) => item.content ?? [])
      .map((item) => item.text ?? "")
      .join("")
      .trim() || null
  );
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
}

function envNumber(name: string, fallback: number) {
  const value = Number(env(name));
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

function stripCodeFence(value: string) {
  return value
    .trim()
    .replace(/^```(?:json)?/i, "")
    .replace(/```$/, "")
    .trim();
}
