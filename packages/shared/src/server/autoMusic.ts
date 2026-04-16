import type { MusicTrack, Project } from "../types";

export function pickAutoMusicTrack(project: Project, transcriptText: string, tracks: MusicTrack[]) {
  if (tracks.length === 0) return null;

  const words = new Set(extractContentWords(transcriptText));
  const categoryPreference = musicCategoryPreference(project);

  return [...tracks].sort((a, b) => scoreMusicTrack(b, words, categoryPreference, project) - scoreMusicTrack(a, words, categoryPreference, project))[0];
}

export function musicVolumeForPreset(project: Project) {
  if (project.auto_edit_preset === "minimal_podcast") return 0.08;
  if (project.auto_edit_preset === "hype_launch") return 0.16;
  if (project.auto_edit_preset === "bold_shorts") return 0.14;
  return 0.1;
}

function scoreMusicTrack(track: MusicTrack, words: Set<string>, categoryPreference: string[], project: Project) {
  let score = 0;
  const preferredIndex = categoryPreference.indexOf(track.category);
  if (preferredIndex >= 0) score += 14 - preferredIndex * 2;
  if (track.is_favorite) score += 3;
  if (track.local_path === project.bg_music_path) score -= 4;

  for (const value of [...track.selection_keywords, ...track.best_for, ...track.tone]) {
    const normalized = normalizeWord(value);
    if (words.has(normalized)) score += 1.4;
  }

  if (project.auto_edit_preset === "minimal_podcast" && /calm|focus|ambient|podcast/i.test(`${track.category} ${track.voice_fit ?? ""}`)) {
    score += 4;
  }
  if (project.auto_edit_preset === "hype_launch" && /launch|hype|upbeat|cinematic|groove/i.test(`${track.category} ${track.energy ?? ""}`)) {
    score += 4;
  }

  return score;
}

function musicCategoryPreference(project: Project) {
  if (project.auto_edit_preset === "minimal_podcast") return ["calm-focus", "ambient-tech", "cinematic-polish"];
  if (project.auto_edit_preset === "hype_launch") return ["cinematic-polish", "tech-groove", "upbeat-explainer"];
  if (project.auto_edit_preset === "bold_shorts") return ["tech-groove", "upbeat-explainer", "cinematic-polish"];
  return ["upbeat-explainer", "ambient-tech", "calm-focus", "tech-groove"];
}

function extractContentWords(value: string) {
  const stop = new Set([
    "about",
    "after",
    "again",
    "because",
    "before",
    "could",
    "every",
    "really",
    "should",
    "there",
    "these",
    "thing",
    "those",
    "would",
    "your"
  ]);

  const counts = new Map<string, number>();
  for (const rawWord of value.split(/[^a-z0-9]+/i)) {
    const word = normalizeWord(rawWord);
    if (word.length < 4 || stop.has(word)) continue;
    counts.set(word, (counts.get(word) ?? 0) + 1);
  }

  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)
    .slice(0, 8)
    .map(([word]) => word);
}

function normalizeWord(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "");
}
