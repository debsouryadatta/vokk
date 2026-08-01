import OpenAI from "openai";
import { vokkConfig } from "../shared/config";

/**
 * All AI work in VOKK goes through the OpenAI API with the user's own key,
 * stored locally in SQLite. Only compact project metadata (caption text, scene
 * timings) is sent — never the media itself.
 */

const REQUEST_TIMEOUT_MS = 60000;

export type EditPlanContext = {
  project: Record<string, unknown>;
  captions: Array<{ start: number; end: number; text: string }>;
  scenes: unknown[];
};

export type EditPlanResult = {
  summary: string;
  actions: string[];
  rawText: string;
};

export async function generateEditPlan(input: { apiKey: string; context: EditPlanContext }): Promise<EditPlanResult> {
  const client = new OpenAI({ apiKey: input.apiKey, timeout: REQUEST_TIMEOUT_MS, maxRetries: 1 });

  try {
    const completion = await client.chat.completions.create({
      model: vokkConfig.openAiModel,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: [
            "You are a senior short-form video editor helping plan an edit in VOKK, a local video editor.",
            "Reply with JSON only, shaped as {\"summary\":\"one sentence\",\"actions\":[\"action 1\",\"action 2\",\"action 3\"]}.",
            "Give between three and six concrete actions the editor can apply in VOKK: trims, caption wording,",
            "caption style, B-roll moments, music fit, and export readiness. No markdown, no follow-up questions."
          ].join(" ")
        },
        {
          role: "user",
          content: `Plan the edit for this project:\n${JSON.stringify(input.context, null, 2)}`
        }
      ]
    });

    const rawText = completion.choices[0]?.message?.content?.trim() ?? "";
    if (!rawText) throw new Error("OpenAI returned an empty edit plan.");
    return { ...parseEditPlan(rawText), rawText };
  } catch (error) {
    throw new Error(friendlyOpenAiError(error));
  }
}

/** Verifies a key before it is stored, so a typo fails at the dialog. */
export async function verifyOpenAiKey(apiKey: string): Promise<void> {
  const client = new OpenAI({ apiKey, timeout: 15000, maxRetries: 0 });
  try {
    await client.models.list();
  } catch (error) {
    throw new Error(friendlyOpenAiError(error));
  }
}

function parseEditPlan(rawText: string): { summary: string; actions: string[] } {
  try {
    const parsed = JSON.parse(rawText) as { summary?: unknown; actions?: unknown };
    const actions = Array.isArray(parsed.actions)
      ? parsed.actions.map((action) => String(action).trim()).filter(Boolean).slice(0, 8)
      : [];
    return {
      summary: typeof parsed.summary === "string" && parsed.summary.trim() ? parsed.summary.trim().slice(0, 500) : firstSentence(rawText),
      actions: actions.length ? actions : fallbackActions(rawText)
    };
  } catch {
    return { summary: firstSentence(rawText), actions: fallbackActions(rawText) };
  }
}

function firstSentence(value: string) {
  const clean = value.replace(/\s+/g, " ").trim();
  return clean ? clean.slice(0, 500) : "OpenAI returned an edit plan.";
}

function fallbackActions(value: string) {
  const lines = value
    .split(/\r?\n/)
    .map((line) => line.replace(/^[-*\d.\s]+/, "").trim())
    .filter((line) => line.length > 0 && line.length < 220);
  return (lines.length ? lines : ["Review pacing, captions, music, and export framing."]).slice(0, 8);
}

function friendlyOpenAiError(error: unknown) {
  if (error instanceof OpenAI.APIError) {
    if (error.status === 401) return "OpenAI rejected the API key. Check the key in AI settings.";
    if (error.status === 429) return "OpenAI rate limit or quota reached. Try again shortly.";
    if (error.status === 404) return `OpenAI has no access to the model "${vokkConfig.openAiModel}" for this key.`;
    return `OpenAI request failed: ${error.message}`;
  }
  if (error instanceof OpenAI.APIConnectionTimeoutError) return "The OpenAI request timed out.";
  if (error instanceof Error) return error.message;
  return "The OpenAI request failed.";
}
