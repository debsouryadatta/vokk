import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type { Project, Scene, StockAsset } from "../types";
import { env } from "./env";
import { projectPaths } from "./files";

type PexelsVideoFile = {
  id: number;
  quality: string;
  file_type: string;
  width: number | null;
  height: number | null;
  link: string;
};

type PexelsVideo = {
  id: number;
  width: number;
  height: number;
  duration: number;
  url: string;
  image: string;
  user?: { name?: string };
  video_files: PexelsVideoFile[];
};

type PexelsPhoto = {
  id: number;
  width: number;
  height: number;
  url: string;
  alt: string;
  photographer: string;
  src: {
    medium?: string;
    large?: string;
    large2x?: string;
    portrait?: string;
    original?: string;
  };
};

export type SearchStockAssetsInput = {
  query: string;
  type: "video" | "image";
  orientation?: "portrait" | "landscape" | "square";
  perPage?: number;
};

export async function searchStockAssets(input: SearchStockAssetsInput): Promise<StockAsset[]> {
  const key = env("PEXELS_API_KEY");
  const query = input.query.trim();
  if (!key || !query) return [];

  const params = new URLSearchParams({
    query,
    per_page: String(Math.min(Math.max(input.perPage ?? 12, 1), 30))
  });
  if (input.orientation) params.set("orientation", input.orientation);

  const endpoint =
    input.type === "video"
      ? `https://api.pexels.com/videos/search?${params.toString()}`
      : `https://api.pexels.com/v1/search?${params.toString()}`;

  const response = await fetch(endpoint, {
    headers: { authorization: key }
  });
  if (!response.ok) return [];

  const json = (await response.json()) as { videos?: PexelsVideo[]; photos?: PexelsPhoto[] };
  return input.type === "video"
    ? (json.videos ?? [])
        .map((video) => mapPexelsVideo(video, input.orientation))
        .filter((asset): asset is StockAsset => Boolean(asset))
    : (json.photos ?? []).map(mapPexelsPhoto);
}

export async function autoPlaceBroll(project: Project, scenes: Scene[]) {
  if (!env("PEXELS_API_KEY")) return scenes;

  const selectedIds = new Set(selectScenesForBroll(project, scenes).map((scene) => scene.id));
  const nextScenes: Scene[] = [];

  for (const scene of scenes) {
    if (!selectedIds.has(scene.id) || !scene.broll_search_query) {
      nextScenes.push(clearAutoBroll(scene));
      continue;
    }

    const assets = await searchSceneAssets(project, scene);
    const asset = pickBestAsset(project, scene, assets);
    if (!asset) {
      nextScenes.push(clearAutoBroll(scene));
      continue;
    }

    try {
      const localPath = await downloadStockAsset(project.id, scene.id, asset);
      const window = normalizeBrollWindow(scene);
      nextScenes.push({
        ...scene,
        needs_broll: true,
        broll_intent: scene.broll_intent === "none" ? "context" : scene.broll_intent,
        broll_reason: scene.broll_reason ?? "Selected automatically from the scene concept.",
        broll_start_time: window.start,
        broll_end_time: window.end,
        broll_asset_path: localPath,
        broll_asset_type: asset.type,
        broll_layout: "fullscreen",
        ai_confidence: scoreAssetForScene(project, scene, asset)
      });
    } catch {
      nextScenes.push(scene);
    }
  }

  return nextScenes;
}

async function searchSceneAssets(project: Project, scene: Scene) {
  const orientation = project.aspect_ratio === "16:9" ? "landscape" : "portrait";
  const queries = buildSearchQueries(scene);
  const assets: StockAsset[] = [];
  const seen = new Set<string>();

  for (const query of queries) {
    const results = await searchStockAssets({
      query,
      type: "video",
      orientation,
      perPage: 8
    });

    for (const asset of results) {
      const key = `${asset.provider}:${asset.type}:${asset.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      assets.push(asset);
    }

    if (assets.length >= 12) break;
  }

  return assets;
}

export async function downloadStockAsset(projectId: string, sceneId: string, asset: StockAsset) {
  const response = await fetch(asset.download_url);
  if (!response.ok) {
    throw new Error("B-roll download failed.");
  }

  const arrayBuffer = await response.arrayBuffer();
  const extension = extensionForAsset(asset);
  const paths = projectPaths(projectId);
  const filePath = path.join(paths.uploadDir, "brolls", `${sceneId}-${asset.provider}-${asset.id}.${extension}`);
  fs.writeFileSync(filePath, Buffer.from(arrayBuffer));
  return filePath;
}

export async function saveCustomAsset(projectId: string, sceneId: string, file: File, type: "video" | "image") {
  const extension = extensionForName(file.name, type);
  const paths = projectPaths(projectId);
  const filePath = path.join(paths.uploadDir, "custom", `${sceneId}-${randomUUID()}.${extension}`);
  const arrayBuffer = await file.arrayBuffer();
  fs.writeFileSync(filePath, Buffer.from(arrayBuffer));
  return filePath;
}

function selectScenesForBroll(project: Project, scenes: Scene[]) {
  if (scenes.length <= 1) return [];

  const totalDuration =
    project.duration_seconds ??
    scenes.reduce((max, scene) => Math.max(max, scene.end_time), 0) ??
    0;
  const maxCoverage =
    project.auto_edit_preset === "minimal_podcast"
      ? 0.3
      : project.auto_edit_preset === "hype_launch"
        ? 0.54
        : project.auto_edit_preset === "bold_shorts"
          ? 0.46
          : 0.4;
  const maxCount = Math.max(
    1,
    Math.min(
      scenes.length - 1,
      Math.floor(
        scenes.length *
          (project.auto_edit_preset === "minimal_podcast"
            ? 0.28
            : project.auto_edit_preset === "hype_launch"
              ? 0.55
              : project.auto_edit_preset === "bold_shorts"
                ? 0.45
                : 0.38)
      )
    )
  );
  const aiRequested = scenes
    .filter((scene) => scene.needs_broll && Boolean(scene.broll_search_query))
    .filter((scene) => scene.scene_index > 0 || (scene.broll_start_time ?? 0) >= 1.2)
    .sort((a, b) => scoreScene(b, b.scene_index) - scoreScene(a, a.scene_index));

  if (aiRequested.length > 0) {
    return limitByCoverage(aiRequested, totalDuration * maxCoverage, maxCount);
  }

  const targetCoverage =
    project.auto_edit_preset === "minimal_podcast"
      ? 0.28
      : project.auto_edit_preset === "hype_launch"
        ? 0.5
        : project.auto_edit_preset === "bold_shorts"
          ? 0.42
          : 0.36;

  const candidates = scenes
    .filter((scene) => scene.scene_index > 0 && scene.end_time - scene.start_time >= 2.2)
    .map((scene, index) => ({
      scene,
      score: scoreScene(scene, index)
    }))
    .sort((a, b) => b.score - a.score)
    .map((item) => item.scene);

  return limitByCoverage(candidates, totalDuration * targetCoverage, maxCount);
}

function scoreScene(scene: Scene, index: number) {
  const text = `${scene.summary} ${scene.broll_search_query ?? ""}`.toLowerCase();
  let score = scene.end_time - scene.start_time;
  if (scene.needs_broll) score += 4;
  if (/\b(ai|api|code|data|workflow|automation|system|tool|agent|software)\b/.test(text)) score += 2.4;
  if (/\b(example|show|look|see|imagine|problem|result|build|create)\b/.test(text)) score += 1.6;
  if (index % 2 === 0) score += 0.7;
  if (scene.scene_index === 0) score -= 6;
  return score;
}

function limitByCoverage(scenes: Scene[], maxSeconds: number, maxCount: number) {
  const selected: Scene[] = [];
  let selectedSeconds = 0;

  for (const scene of scenes) {
    if (selected.length >= maxCount) break;
    if (selected.some((item) => Math.abs(item.scene_index - scene.scene_index) <= 1)) continue;
    const window = normalizeBrollWindow(scene);
    const duration = window.end - window.start;
    if (duration <= 0) continue;
    if (selected.length > 0 && selectedSeconds + duration > maxSeconds) continue;
    selected.push(scene);
    selectedSeconds += duration;
  }

  return selected;
}

function clearAutoBroll(scene: Scene): Scene {
  return {
    ...scene,
    needs_broll: false,
    broll_intent: "none",
    broll_reason: scene.broll_reason ?? "Kept as camera footage for pacing.",
    broll_asset_path: null,
    broll_asset_type: "none",
    broll_layout: "fullscreen"
  };
}

function buildSearchQueries(scene: Scene) {
  const text = `${scene.summary} ${scene.broll_keyword ?? ""} ${scene.broll_search_query ?? ""}`.toLowerCase();
  const queries = new Set<string>();

  if (/\b(tool call|tool calling|agent|workflow|automation|api)\b/.test(text)) {
    queries.add("software developer automation workflow laptop code");
    queries.add("developer api code editor terminal");
  }
  if (/\b(llm|ai|chatbot|deepseek|openai|model)\b/.test(text)) {
    queries.add("artificial intelligence software developer computer");
    queries.add("AI code editor laptop screen");
  }
  if (/\b(code|programmatic|programming|developer|function|script)\b/.test(text)) {
    queries.add("programmer writing code laptop close up");
    queries.add("code editor terminal programming");
  }
  if (/\b(data|database|dashboard|analytics|metrics)\b/.test(text)) {
    queries.add("data analytics dashboard computer screen");
  }

  if (scene.broll_search_query) queries.add(scene.broll_search_query);
  if (scene.broll_keyword) queries.add(`${scene.broll_keyword} technology`);
  queries.add("software development laptop workspace");

  return [...queries].slice(0, 4);
}

function normalizeBrollWindow(scene: Scene) {
  const sceneStart = scene.start_time;
  const sceneEnd = Math.max(scene.end_time, scene.start_time + 1);
  const explicitStart = finiteNumber(scene.broll_start_time);
  const explicitEnd = finiteNumber(scene.broll_end_time);

  if (explicitStart !== null && explicitEnd !== null && explicitEnd - explicitStart >= 0.45) {
    const start = Math.min(Math.max(explicitStart, sceneStart), sceneEnd - 0.35);
    const end = Math.min(Math.max(explicitEnd, start + 0.45), sceneEnd);
    return { start: roundTime(start), end: roundTime(end) };
  }

  const duration = sceneEnd - sceneStart;
  if (duration <= 2.4) return { start: roundTime(sceneStart), end: roundTime(sceneEnd) };

  const leadRoom = Math.min(0.55, duration * 0.16);
  const brollDuration = Math.min(duration - leadRoom - 0.15, Math.max(1.8, duration * 0.62));
  return {
    start: roundTime(sceneStart + leadRoom),
    end: roundTime(sceneStart + leadRoom + brollDuration)
  };
}

function pickBestAsset(project: Project, scene: Scene, assets: StockAsset[]) {
  return assets
    .map((asset) => ({
      asset,
      score: scoreAssetForScene(project, scene, asset)
    }))
    .sort((a, b) => b.score - a.score)[0]?.asset ?? null;
}

function scoreAssetForScene(project: Project, scene: Scene, asset: StockAsset) {
  const isWide = project.aspect_ratio === "16:9";
  const assetWidth = asset.width ?? 0;
  const assetHeight = asset.height ?? 0;
  const isPortrait = assetHeight >= assetWidth;
  const window = normalizeBrollWindow(scene);
  const windowDuration = window.end - window.start;
  const duration = asset.duration_seconds ?? windowDuration;
  const queryWords = contentWords(`${scene.broll_search_query ?? ""} ${scene.summary}`);
  const assetWords = contentWords(asset.title);
  let overlap = 0;

  for (const word of queryWords) {
    if (assetWords.has(word)) overlap += 1;
  }

  let score = 0.48;
  score += isWide ? (isPortrait ? -0.12 : 0.2) : (isPortrait ? 0.22 : -0.08);
  score += Math.min(0.18, overlap * 0.045);
  if (duration >= windowDuration) score += 0.12;
  if (duration > 0 && duration < 3) score -= 0.08;
  if (duration > 30) score -= 0.06;
  if (asset.thumbnail_url) score += 0.03;
  if (scene.needs_broll) score += 0.04;
  return Math.min(0.95, Math.max(0.15, Number(score.toFixed(2))));
}

function mapPexelsVideo(video: PexelsVideo, preferredOrientation?: SearchStockAssetsInput["orientation"]): StockAsset | null {
  const file = pickVideoFile(video.video_files, preferredOrientation);
  if (!file) return null;

  return {
    id: String(video.id),
    type: "video",
    provider: "pexels",
    title: video.user?.name ? `Pexels video by ${video.user.name}` : "Pexels video",
    thumbnail_url: video.image,
    preview_url: file.link,
    download_url: file.link,
    duration_seconds: video.duration,
    width: file.width ?? video.width,
    height: file.height ?? video.height,
    author: video.user?.name ?? null,
    source_url: video.url
  };
}

function mapPexelsPhoto(photo: PexelsPhoto): StockAsset {
  return {
    id: String(photo.id),
    type: "image",
    provider: "pexels",
    title: photo.alt || `Pexels photo by ${photo.photographer}`,
    thumbnail_url: photo.src.medium ?? photo.src.large ?? null,
    preview_url: photo.src.large ?? photo.src.portrait ?? photo.src.original ?? null,
    download_url: photo.src.large2x ?? photo.src.large ?? photo.src.original ?? "",
    duration_seconds: null,
    width: photo.width,
    height: photo.height,
    author: photo.photographer,
    source_url: photo.url
  };
}

function pickVideoFile(files: PexelsVideoFile[], preferredOrientation?: SearchStockAssetsInput["orientation"]) {
  const mp4Files = files.filter((file) => file.file_type === "video/mp4" && file.link);
  return (
    mp4Files
      .filter((file) => (file.height ?? 0) <= 1920)
      .sort((a, b) => orientationScore(b, preferredOrientation) - orientationScore(a, preferredOrientation) || (b.height ?? 0) - (a.height ?? 0))[0] ??
    mp4Files[0] ??
    null
  );
}

function orientationScore(file: PexelsVideoFile, preferredOrientation?: SearchStockAssetsInput["orientation"]) {
  const width = file.width ?? 0;
  const height = file.height ?? 0;
  if (preferredOrientation === "landscape") return width >= height ? 3 : 1;
  if (preferredOrientation === "square") return Math.abs(width - height) < Math.max(width, height) * 0.12 ? 3 : 1;
  return height >= width ? 3 : 1;
}

function extensionForAsset(asset: StockAsset) {
  if (asset.type === "video") return "mp4";
  if (/\.png(?:\?|$)/i.test(asset.download_url)) return "png";
  if (/\.webp(?:\?|$)/i.test(asset.download_url)) return "webp";
  return "jpg";
}

function extensionForName(name: string, type: "video" | "image") {
  const ext = path.extname(name).toLowerCase().replace(".", "");
  const allowed = type === "video" ? ["mp4", "mov", "webm"] : ["jpg", "jpeg", "png", "webp", "gif"];
  return allowed.includes(ext) ? ext : type === "video" ? "mp4" : "jpg";
}

function contentWords(value: string) {
  const stop = new Set(["this", "that", "with", "from", "about", "your", "have", "will", "just", "when", "what", "video", "broll", "stock"]);
  return new Set(
    value
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((word) => word.length > 3 && !stop.has(word))
  );
}

function finiteNumber(value: unknown) {
  if (value === null || value === undefined) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function roundTime(value: number) {
  return Math.round(value * 100) / 100;
}
