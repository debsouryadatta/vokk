import type { CaptionWord, Scene } from "../types";
import { env } from "./env";

type SceneDraft = Pick<
  Scene,
  "start_time" | "end_time" | "summary" | "broll_keyword" | "broll_search_query"
> &
  Partial<Pick<Scene, "visual_filter" | "transition_in" | "transition_out">>;

export async function generateHookTitle(transcript: string) {
  const key = env("OPENAI_API_KEY");
  if (!key || !transcript.trim()) return null;

  const output = await callResponses({
    model: "gpt-5.4",
    reasoning: { effort: "low" },
    input: [
      {
        role: "system",
        content:
          "You write punchy but clear hook titles for technical explainer Shorts. Return only one title, no quotes."
      },
      {
        role: "user",
        content: `Transcript start:\n${transcript.slice(0, 1800)}`
      }
    ]
  });

  return output?.replace(/^["']|["']$/g, "").trim().slice(0, 90) || null;
}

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
          "Split transcripts into logical short-form video scenes. Return strict JSON array only."
      },
      {
        role: "user",
        content:
          "Return JSON array: [{start_time,end_time,summary,broll_keyword,broll_search_query,visual_filter,transition_in,transition_out}]. " +
          "Keep scenes 3-8 seconds when possible and avoid mid-thought cuts. " +
          "Allowed visual_filter values: none, clean_pop, cinematic_warm, teal_orange, soft_glow, mono_noir, vhs. " +
          "Allowed transition values: cut, fade, slide, scale_pop, glow, burn, glitch, whip, zoom_blur. " +
          "Use transition_in to decide whether the boundary before this scene deserves a transition; use cut for continuous thoughts and for the first scene. " +
          "Use glow, burn, glitch, whip, and zoom_blur sparingly at strong topic, emotion, or energy changes. " +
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
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      authorization: `Bearer ${env("OPENAI_API_KEY")}`,
      "content-type": "application/json"
    },
    body: JSON.stringify(body)
  });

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

function stripCodeFence(value: string) {
  return value
    .trim()
    .replace(/^```(?:json)?/i, "")
    .replace(/```$/, "")
    .trim();
}
