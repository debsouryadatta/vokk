import fs from "node:fs";
import type { CaptionWord } from "../types";
import { env } from "./env";
import { resolveInsideData } from "./files";

type AssemblyTranscript = {
  id: string;
  status: "queued" | "processing" | "completed" | "error";
  text?: string;
  language_code?: string;
  error?: string;
  words?: Array<{
    text: string;
    start: number;
    end: number;
    confidence?: number;
  }>;
};

export async function transcribeWithAssemblyAI(filePath: string) {
  const apiKey = env("ASSEMBLYAI_API_KEY");
  if (!apiKey) return null;
  const resolvedFilePath = resolveInsideData(filePath);

  const upload = await fetch("https://api.assemblyai.com/v2/upload", {
    method: "POST",
    headers: {
      authorization: apiKey,
      "content-type": "application/octet-stream"
    },
    body: fs.readFileSync(resolvedFilePath) as unknown as BodyInit
  });

  if (!upload.ok) {
    throw new Error(`AssemblyAI upload failed: ${upload.status} ${await upload.text()}`);
  }

  const uploadJson = (await upload.json()) as { upload_url: string };
  const transcriptCreate = await fetch("https://api.assemblyai.com/v2/transcript", {
    method: "POST",
    headers: {
      authorization: apiKey,
      "content-type": "application/json"
    },
    body: JSON.stringify({
      audio_url: uploadJson.upload_url,
      speech_model: env("ASSEMBLYAI_SPEECH_MODEL", "universal"),
      language_code: "en",
      punctuate: true,
      format_text: true,
      disfluencies: true
    })
  });

  if (!transcriptCreate.ok) {
    throw new Error(`AssemblyAI transcript create failed: ${transcriptCreate.status} ${await transcriptCreate.text()}`);
  }

  const created = (await transcriptCreate.json()) as AssemblyTranscript;
  const transcript = await pollTranscript(created.id, apiKey);
  if (transcript.status === "error") {
    throw new Error(transcript.error || "AssemblyAI transcription failed.");
  }

  const words: CaptionWord[] = (transcript.words ?? []).map((word) => ({
    word: word.text,
    start: Math.round((word.start / 1000) * 100) / 100,
    end: Math.round((word.end / 1000) * 100) / 100,
    confidence: word.confidence
  }));

  return {
    text: transcript.text || words.map((word) => word.word).join(" "),
    words,
    language: transcript.language_code || "en"
  };
}

async function pollTranscript(id: string, apiKey: string) {
  const deadline = Date.now() + 1000 * 60 * 8;

  while (Date.now() < deadline) {
    const response = await fetch(`https://api.assemblyai.com/v2/transcript/${id}`, {
      headers: { authorization: apiKey }
    });

    if (!response.ok) {
      throw new Error(`AssemblyAI poll failed: ${response.status} ${await response.text()}`);
    }

    const transcript = (await response.json()) as AssemblyTranscript;
    if (transcript.status === "completed" || transcript.status === "error") {
      return transcript;
    }
    await wait(2500);
  }

  throw new Error("AssemblyAI transcription timed out.");
}

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
