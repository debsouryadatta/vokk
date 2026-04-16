import { FILLER_WORDS } from "./constants";
import type { CaptionChunk, CaptionWord } from "./types";

const IMPORTANT_WORD_MIN_LENGTH = 6;

export function normalizeWord(word: string) {
  return word.toLowerCase().replace(/^[^\w]+|[^\w]+$/g, "");
}

export function isFillerWord(word: string) {
  return FILLER_WORDS.has(normalizeWord(word));
}

export function wordsToCaptionChunks(params: {
  projectId: string;
  words: CaptionWord[];
  maxWordsPerChunk?: number;
}) {
  const maxWordsPerChunk = params.maxWordsPerChunk ?? 4;
  const chunks: CaptionChunk[] = [];
  let bucket: CaptionWord[] = [];

  const flush = () => {
    if (bucket.length === 0) return;

    const start = bucket[0]?.start ?? 0;
    const end = bucket[bucket.length - 1]?.end ?? start + 0.8;
    const isFiller = bucket.every((word) => word.is_filler || isFillerWord(word.word));

    chunks.push({
      id: crypto.randomUUID(),
      project_id: params.projectId,
      chunk_index: chunks.length,
      start_time: roundTime(start),
      end_time: roundTime(Math.max(end, start + 0.45)),
      text: bucket.map((word) => word.word).join(" "),
      words: bucket.map((word) => ({
        ...word,
        highlight: word.highlight ?? shouldHighlight(word.word),
        is_filler: word.is_filler ?? isFillerWord(word.word)
      })),
      is_visible: true,
      is_filler: isFiller,
      source: "transcript"
    });

    bucket = [];
  };

  for (const word of params.words) {
    bucket.push(word);
    const previous = bucket[bucket.length - 2];
    const gap = previous ? word.start - previous.end : 0;
    const endsSentence = /[.!?]$/.test(word.word);

    if (bucket.length >= maxWordsPerChunk || gap > 0.65 || endsSentence) {
      flush();
    }
  }

  flush();
  return chunks;
}

export function estimateWordsFromText(text: string, durationSeconds: number): CaptionWord[] {
  const tokens = text
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
  const safeDuration = Math.max(durationSeconds || tokens.length * 0.38, tokens.length * 0.22, 1);
  const slot = safeDuration / Math.max(tokens.length, 1);

  return tokens.map((word, index) => {
    const start = index * slot;
    const end = Math.min(start + Math.max(slot * 0.78, 0.18), safeDuration);
    return {
      word,
      start: roundTime(start),
      end: roundTime(end),
      confidence: 0.75,
      highlight: shouldHighlight(word),
      is_filler: isFillerWord(word)
    };
  });
}

export function fallbackTranscript(durationSeconds: number) {
  const lines = [
    "Add your AssemblyAI key to generate real captions.",
    "For now VOKK is building a local editable draft.",
    "You can test upload processing, captions, scenes, timeline, and export flow."
  ];
  return estimateWordsFromText(lines.join(" "), Math.min(Math.max(durationSeconds, 12), 24));
}

export function roundTime(value: number) {
  return Math.round(value * 100) / 100;
}

function shouldHighlight(word: string) {
  const normalized = normalizeWord(word);
  return normalized.length >= IMPORTANT_WORD_MIN_LENGTH && !isFillerWord(normalized);
}
