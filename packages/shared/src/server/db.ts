import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import Database from "better-sqlite3";
import {
  AUTO_EDIT_PRESETS,
  BUILTIN_CAPTION_STYLES,
  EXPORT_PRESETS,
  SCENE_TRANSITIONS,
  SCENE_VISUAL_FILTERS
} from "../constants";
import type {
  AutoEditPresetId,
  BrollIntent,
  BrandKit,
  CaptionChunk,
  CaptionStyle,
  CaptionWord,
  Cut,
  ExportPresetId,
  MusicTrack,
  Overlay,
  Project,
  ProjectBundle,
  ProjectStatus,
  Scene,
  SceneTransition,
  SceneVisualFilter,
  Transcript,
  ZoomKeyframe
} from "../types";
import { ensureDataDirs, fileExists, getDataDir, projectPaths, resolveInsideData } from "./files";
import { env, getRepoRoot } from "./env";

let db: Database.Database | null = null;

export function getDb() {
  if (db) return db;

  const dataDir = ensureDataDirs();
  db = new Database(path.join(dataDir, "vokk.db"));
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  migrate(db);
  seedCaptionStyles(db);
  seedBrandKit(db);
  seedMusicLibrary(db);
  return db;
}

export function createProject(input: {
  title: string;
  autoEditPreset: AutoEditPresetId;
  exportPreset: ExportPresetId;
}) {
  const database = getDb();
  const preset = AUTO_EDIT_PRESETS.find((item) => item.id === input.autoEditPreset) ?? AUTO_EDIT_PRESETS[0];
  const exportPreset = EXPORT_PRESETS.find((item) => item.id === input.exportPreset) ?? EXPORT_PRESETS[0];
  const id = randomUUID();

  database
    .prepare(
      `INSERT INTO projects (
        id, title, status, aspect_ratio, export_preset, auto_edit_preset,
        brand_kit_id, caption_style_id, caption_position_x_pct, caption_position_pct, caption_font_size
      ) VALUES (
        @id, @title, 'uploading', @aspectRatio, @exportPreset, @autoEditPreset,
        'default', @captionStyleId, 50, 55, 44
      )`
    )
    .run({
      id,
      title: input.title || "Untitled Short",
      aspectRatio: exportPreset.aspectRatio,
      exportPreset: exportPreset.id,
      autoEditPreset: preset.id,
      captionStyleId: preset.captionStyleId
    });

  ensureProjectDirsAndReturn(id);
  return getProject(id)!;
}

export function listProjects() {
  return getDb()
    .prepare("SELECT * FROM projects ORDER BY datetime(created_at) DESC LIMIT 50")
    .all()
    .map(mapProject);
}

export function getProject(projectId: string) {
  const row = getDb().prepare("SELECT * FROM projects WHERE id = ?").get(projectId);
  return row ? mapProject(row) : null;
}

export function getProjectBundle(projectId: string): ProjectBundle | null {
  const project = getProject(projectId);
  if (!project) return null;

  const paths = projectPaths(project.id);
  return {
    project,
    transcript: getTranscript(project.id),
    captions: getCaptions(project.id),
    captionStyles: getCaptionStyles(),
    scenes: getScenes(project.id).map((scene) => ({
      ...scene,
      broll_asset_url: scene.broll_asset_path
        ? `/api/projects/${project.id}/media/broll?sceneId=${encodeURIComponent(scene.id)}&v=${encodeURIComponent(scene.broll_asset_path)}`
        : null
    })),
    overlays: getOverlays(project.id),
    cuts: getCuts(project.id),
    zooms: getZooms(project.id),
    musicTracks: getMusicTracks(),
    waveformUrl: fileExists(paths.waveform) ? `/api/projects/${project.id}/media/waveform` : null,
    videoUrl: fileExists(project.original_path) ? `/api/projects/${project.id}/media/original` : null,
    bgMusicUrl: fileExists(project.bg_music_path) ? `/api/projects/${project.id}/media/music` : null,
    exportUrl:
      project.status === "exported" && fileExists(project.export_path)
        ? `/api/projects/${project.id}/media/export`
        : null,
    thumbnailUrl: fileExists(project.thumbnail_path)
      ? `/api/projects/${project.id}/media/thumbnail?v=${encodeURIComponent(project.thumbnail_path ?? "")}`
      : null,
    thumbnailFrameCount: countFrameImages(paths.framesDir),
    stockBrollAvailable: Boolean(env("PEXELS_API_KEY"))
  };
}

function countFrameImages(framesDir: string) {
  if (!fs.existsSync(framesDir)) return 0;
  return fs
    .readdirSync(framesDir)
    .filter((file) => /\.(jpe?g|png|webp)$/i.test(file))
    .length;
}

export function getCaptionStyles() {
  return getDb()
    .prepare("SELECT * FROM caption_styles ORDER BY name ASC")
    .all()
    .map(mapCaptionStyle);
}

export function getTranscript(projectId: string): Transcript | null {
  const row = getDb().prepare("SELECT * FROM transcripts WHERE project_id = ? LIMIT 1").get(projectId);
  return row ? mapTranscript(row) : null;
}

export function getCaptions(projectId: string) {
  return getDb()
    .prepare("SELECT * FROM captions WHERE project_id = ? ORDER BY chunk_index ASC")
    .all(projectId)
    .map(mapCaption);
}

export function getScenes(projectId: string) {
  return getDb()
    .prepare("SELECT * FROM scenes WHERE project_id = ? ORDER BY scene_index ASC")
    .all(projectId)
    .map(mapScene);
}

export function getOverlays(projectId: string) {
  return getDb()
    .prepare("SELECT * FROM overlays WHERE project_id = ? AND type IN ('text', 'image', 'gif', 'sticker', 'logo') ORDER BY start_time ASC")
    .all(projectId)
    .map(mapOverlay);
}

export function getCuts(projectId: string) {
  return getDb()
    .prepare("SELECT * FROM cuts WHERE project_id = ? ORDER BY start_time ASC")
    .all(projectId)
    .map(mapCut);
}

export function createManualCut(projectId: string, input: { startTime: number; endTime: number }) {
  const project = getProject(projectId);
  if (!project) return null;

  const cut: Cut = {
    id: randomUUID(),
    project_id: projectId,
    start_time: input.startTime,
    end_time: input.endTime,
    reason: "manual",
    transcript_excerpt: "Manual trim",
    is_applied: true,
    source: "user"
  };

  getDb()
    .prepare(
      `INSERT INTO cuts (
        id, project_id, start_time, end_time, reason, transcript_excerpt, is_applied, source
      ) VALUES (
        @id, @project_id, @start_time, @end_time, @reason, @transcript_excerpt, @is_applied, @source
      )`
    )
    .run({ ...cut, is_applied: 1 });

  markProjectDraftChanged(projectId);
  return cut;
}

export function updateCutApplied(projectId: string, cutId: string, isApplied: boolean) {
  const result = getDb()
    .prepare("UPDATE cuts SET is_applied = ? WHERE project_id = ? AND id = ?")
    .run(isApplied ? 1 : 0, projectId, cutId);

  if (result.changes === 0) return null;

  markProjectDraftChanged(projectId);
  return getCuts(projectId).find((cut) => cut.id === cutId) ?? null;
}

export function deleteCut(projectId: string, cutId: string) {
  const result = getDb()
    .prepare("DELETE FROM cuts WHERE project_id = ? AND id = ?")
    .run(projectId, cutId);

  if (result.changes === 0) return false;

  markProjectDraftChanged(projectId);
  return true;
}

export function getZooms(projectId: string) {
  return getDb()
    .prepare("SELECT * FROM zoom_keyframes WHERE project_id = ? ORDER BY start_time ASC")
    .all(projectId)
    .map(mapZoom);
}

export function getMusicTracks() {
  return getDb()
    .prepare("SELECT * FROM music_tracks ORDER BY category ASC, title ASC")
    .all()
    .map(mapMusicTrack);
}

export function getMusicTrack(trackId: string) {
  const row = getDb().prepare("SELECT * FROM music_tracks WHERE id = ?").get(trackId);
  return row ? mapMusicTrack(row) : null;
}

export function markProjectUploaded(projectId: string, originalPath: string) {
  getDb()
    .prepare(
      `UPDATE projects
       SET status = 'processing', original_path = @originalPath, error_message = NULL
       WHERE id = @projectId`
    )
    .run({ projectId, originalPath });
}

export function updateProjectStatus(projectId: string, status: ProjectStatus, errorMessage: string | null = null) {
  getDb()
    .prepare("UPDATE projects SET status = ?, error_message = ? WHERE id = ?")
    .run(status, errorMessage, projectId);
}

export function startProjectExport(projectId: string) {
  getDb()
    .prepare(
      `UPDATE projects
       SET status = 'exporting',
           export_progress_pct = 0,
           export_progress_label = 'Queued export',
           error_message = NULL
       WHERE id = ?`
    )
    .run(projectId);
}

export function updateProjectExportProgress(projectId: string, progressPct: number, label: string | null = null) {
  getDb()
    .prepare(
      `UPDATE projects
       SET status = 'exporting',
           export_progress_pct = ?,
           export_progress_label = COALESCE(?, export_progress_label),
           error_message = NULL
       WHERE id = ?`
    )
    .run(clampExportProgress(progressPct), label, projectId);
}

export function updateProjectDuration(projectId: string, durationSeconds: number) {
  getDb()
    .prepare("UPDATE projects SET duration_seconds = ? WHERE id = ?")
    .run(durationSeconds, projectId);
}

export function updateProjectExport(projectId: string, exportPath: string) {
  getDb()
    .prepare(
      `UPDATE projects
       SET status = 'exported',
           export_path = ?,
           export_progress_pct = 100,
           export_progress_label = 'Export complete',
           error_message = NULL
       WHERE id = ?`
    )
    .run(exportPath, projectId);
}

export function markProjectDraftChanged(projectId: string) {
  getDb()
    .prepare(
      `UPDATE projects
       SET export_path = NULL,
           export_progress_pct = 0,
           export_progress_label = NULL,
           status = CASE WHEN status = 'exported' THEN 'ready' ELSE status END
       WHERE id = ?`
    )
    .run(projectId);
}

export function updateProjectThumbnail(projectId: string, thumbnailPath: string | null) {
  getDb()
    .prepare("UPDATE projects SET thumbnail_path = ? WHERE id = ?")
    .run(thumbnailPath, projectId);
  return getProject(projectId);
}

export function updateProjectCaptionStyle(projectId: string, captionStyleId: string) {
  getDb()
    .prepare("UPDATE projects SET caption_style_id = ? WHERE id = ?")
    .run(captionStyleId, projectId);
  return getProject(projectId);
}

export function updateProjectExportPreset(projectId: string, exportPresetId: ExportPresetId) {
  const exportPreset = EXPORT_PRESETS.find((item) => item.id === exportPresetId) ?? EXPORT_PRESETS[0];
  getDb()
    .prepare(
      `UPDATE projects
       SET export_preset = @exportPreset,
           aspect_ratio = @aspectRatio,
           export_path = NULL,
           export_progress_pct = 0,
           export_progress_label = NULL,
           status = CASE WHEN status = 'exported' THEN 'ready' ELSE status END
       WHERE id = @projectId`
    )
    .run({
      projectId,
      exportPreset: exportPreset.id,
      aspectRatio: exportPreset.aspectRatio
    });
  return getProject(projectId);
}

export function updateProjectCaptionPosition(projectId: string, input: {
  captionPositionXPct?: number;
  captionPositionPct?: number;
}) {
  const current = getProject(projectId);
  if (!current) return null;

  getDb()
    .prepare(
      `UPDATE projects
       SET caption_position_x_pct = @captionPositionXPct,
           caption_position_pct = @captionPositionPct
       WHERE id = @projectId`
    )
    .run({
      projectId,
      captionPositionXPct: clampCaptionPosition(input.captionPositionXPct ?? current.caption_position_x_pct, 10, 90),
      captionPositionPct: clampCaptionPosition(input.captionPositionPct ?? current.caption_position_pct, 10, 88)
    });
  return getProject(projectId);
}

export function updateProjectMusic(projectId: string, input: {
  bgMusicPath?: string | null;
  bgMusicVolume?: number;
}) {
  const current = getProject(projectId);
  if (!current) return null;

  getDb()
    .prepare(
      `UPDATE projects
       SET bg_music_path = @bgMusicPath,
           bg_music_volume = @bgMusicVolume,
           export_path = NULL,
           export_progress_pct = 0,
           export_progress_label = NULL,
           status = CASE WHEN status = 'exported' THEN 'ready' ELSE status END
       WHERE id = @projectId`
    )
    .run({
      projectId,
      bgMusicPath: input.bgMusicPath === undefined ? current.bg_music_path : input.bgMusicPath,
      bgMusicVolume: clampVolume(input.bgMusicVolume ?? current.bg_music_volume)
    });
  return getProject(projectId);
}

export function replaceTranscript(transcript: Transcript) {
  getDb()
    .prepare(
      `INSERT INTO transcripts (id, project_id, full_text, word_timestamps, language)
       VALUES (@id, @project_id, @full_text, @word_timestamps, @language)
       ON CONFLICT(project_id) DO UPDATE SET
        full_text = excluded.full_text,
        word_timestamps = excluded.word_timestamps,
        language = excluded.language`
    )
    .run({
      ...transcript,
      word_timestamps: JSON.stringify(transcript.word_timestamps)
    });
}

export const replaceCaptions = transaction((projectId: string, captions: CaptionChunk[]) => {
  const database = getDb();
  database.prepare("DELETE FROM captions WHERE project_id = ?").run(projectId);
  const insert = database.prepare(
    `INSERT INTO captions (
      id, project_id, chunk_index, start_time, end_time, text, words,
      is_visible, is_filler, source
    ) VALUES (
      @id, @project_id, @chunk_index, @start_time, @end_time, @text, @words,
      @is_visible, @is_filler, @source
    )`
  );

  for (const caption of captions) {
    insert.run({
      ...caption,
      words: JSON.stringify(caption.words),
      is_visible: caption.is_visible ? 1 : 0,
      is_filler: caption.is_filler ? 1 : 0
    });
  }
});

export const replaceScenes = transaction((projectId: string, scenes: Scene[]) => {
  const database = getDb();
  database.prepare("DELETE FROM scenes WHERE project_id = ?").run(projectId);
  const insert = database.prepare(
    `INSERT INTO scenes (
      id, project_id, scene_index, start_time, end_time, summary, needs_broll,
      broll_keyword, broll_search_query, broll_intent, broll_reason,
      broll_start_time, broll_end_time, broll_asset_path, broll_asset_type, broll_layout,
      broll_position_x, broll_position_y, broll_zoom, broll_start_frame, visual_filter,
      transition_in, transition_out, ai_confidence, source
    ) VALUES (
      @id, @project_id, @scene_index, @start_time, @end_time, @summary, @needs_broll,
      @broll_keyword, @broll_search_query, @broll_intent, @broll_reason,
      @broll_start_time, @broll_end_time, @broll_asset_path, @broll_asset_type, @broll_layout,
      @broll_position_x, @broll_position_y, @broll_zoom, @broll_start_frame, @visual_filter,
      @transition_in, @transition_out, @ai_confidence, @source
    )`
  );
  scenes.forEach((scene) => insert.run({ ...scene, needs_broll: scene.needs_broll ? 1 : 0 }));
});

export const replaceOverlays = transaction((projectId: string, overlays: Overlay[]) => {
  const database = getDb();
  database.prepare("DELETE FROM overlays WHERE project_id = ?").run(projectId);
  const insert = database.prepare(
    `INSERT INTO overlays (
      id, project_id, type, start_time, end_time, text, asset_path, position_x,
      position_y, scale, rotation, animation, style_json, source
    ) VALUES (
      @id, @project_id, @type, @start_time, @end_time, @text, @asset_path, @position_x,
      @position_y, @scale, @rotation, @animation, @style_json, @source
    )`
  );
  overlays.forEach((overlay) => insert.run({ ...overlay, style_json: JSON.stringify(overlay.style_json) }));
});

export const replaceCuts = transaction((projectId: string, cuts: Cut[]) => {
  const database = getDb();
  database.prepare("DELETE FROM cuts WHERE project_id = ?").run(projectId);
  const insert = database.prepare(
    `INSERT INTO cuts (
      id, project_id, start_time, end_time, reason, transcript_excerpt, is_applied, source
    ) VALUES (
      @id, @project_id, @start_time, @end_time, @reason, @transcript_excerpt, @is_applied, @source
    )`
  );
  cuts.forEach((cut) => insert.run({ ...cut, is_applied: cut.is_applied ? 1 : 0 }));
});

export const replaceZooms = transaction((projectId: string, zooms: ZoomKeyframe[]) => {
  const database = getDb();
  database.prepare("DELETE FROM zoom_keyframes WHERE project_id = ?").run(projectId);
  const insert = database.prepare(
    `INSERT INTO zoom_keyframes (
      id, project_id, start_time, end_time, scale_from, scale_to, position_x, position_y, source
    ) VALUES (
      @id, @project_id, @start_time, @end_time, @scale_from, @scale_to, @position_x, @position_y, @source
    )`
  );
  zooms.forEach((zoom) => insert.run(zoom));
});

export function updateSceneEffects(
  projectId: string,
  sceneId: string,
  patch: Partial<Pick<Scene, "visual_filter" | "transition_in" | "transition_out">>
) {
  const database = getDb();
  const existingRow = database
    .prepare("SELECT * FROM scenes WHERE project_id = ? AND id = ?")
    .get(projectId, sceneId);
  if (!existingRow) return null;

  const existing = mapScene(existingRow);
  const visualFilter = normalizeVisualFilter(patch.visual_filter, existing.visual_filter);
  const transitionIn = normalizeTransition(patch.transition_in, existing.transition_in);
  const transitionOut = normalizeTransition(patch.transition_out, existing.transition_out);

  database
    .prepare(
      `UPDATE scenes
       SET visual_filter = @visualFilter,
           transition_in = @transitionIn,
           transition_out = @transitionOut,
           source = 'user'
       WHERE project_id = @projectId AND id = @sceneId`
    )
    .run({
      projectId,
      sceneId,
      visualFilter,
      transitionIn,
      transitionOut
    });

  if (patch.transition_in && existing.scene_index > 0) {
    database
      .prepare(
        `UPDATE scenes
         SET transition_out = @transitionIn,
             source = 'user'
         WHERE project_id = @projectId AND scene_index = @previousIndex`
      )
      .run({
        projectId,
        previousIndex: existing.scene_index - 1,
        transitionIn
      });
  }

  return getScenes(projectId).find((scene) => scene.id === sceneId) ?? null;
}

export function updateSceneBroll(
  projectId: string,
  sceneId: string,
  patch: Partial<
    Pick<
      Scene,
      | "broll_asset_path"
      | "broll_asset_type"
      | "broll_layout"
      | "broll_position_x"
      | "broll_position_y"
      | "broll_zoom"
      | "broll_start_frame"
      | "broll_search_query"
      | "needs_broll"
      | "broll_intent"
      | "broll_reason"
      | "broll_start_time"
      | "broll_end_time"
    >
  >
) {
  const existingRow = getDb()
    .prepare("SELECT * FROM scenes WHERE project_id = ? AND id = ?")
    .get(projectId, sceneId);
  if (!existingRow) return null;

  const existing = mapScene(existingRow);
  const brollWindow = normalizeBrollWindow(existing, patch);
  const next = {
    ...existing,
    ...patch,
    needs_broll: normalizeNeedsBroll(existing, patch),
    broll_intent: normalizeBrollIntent(patch.broll_intent, existing.broll_intent),
    broll_reason: patch.broll_reason === undefined ? existing.broll_reason : patch.broll_reason,
    broll_start_time: brollWindow.start,
    broll_end_time: brollWindow.end,
    broll_asset_type: normalizeBrollAssetType(patch.broll_asset_type, existing.broll_asset_type ?? "none"),
    broll_layout: normalizeBrollLayout(patch.broll_layout, existing.broll_layout),
    broll_zoom: normalizeBrollZoom(patch.broll_zoom, existing.broll_zoom),
    broll_position_x: clampPercent(patch.broll_position_x ?? existing.broll_position_x),
    broll_position_y: clampPercent(patch.broll_position_y ?? existing.broll_position_y),
    broll_start_frame: Math.max(0, Math.round(patch.broll_start_frame ?? existing.broll_start_frame))
  };

  getDb()
    .prepare(
      `UPDATE scenes
       SET broll_asset_path = @broll_asset_path,
           needs_broll = @needs_broll,
           broll_intent = @broll_intent,
           broll_reason = @broll_reason,
           broll_start_time = @broll_start_time,
           broll_end_time = @broll_end_time,
           broll_asset_type = @broll_asset_type,
           broll_layout = @broll_layout,
           broll_position_x = @broll_position_x,
           broll_position_y = @broll_position_y,
           broll_zoom = @broll_zoom,
           broll_start_frame = @broll_start_frame,
           broll_search_query = @broll_search_query,
           source = 'user'
       WHERE project_id = @project_id AND id = @id`
    )
    .run({ ...next, needs_broll: next.needs_broll ? 1 : 0 });

  getDb()
    .prepare(
      `UPDATE projects
       SET export_path = NULL,
           export_progress_pct = 0,
           export_progress_label = NULL,
           status = CASE WHEN status = 'exported' THEN 'ready' ELSE status END
       WHERE id = ?`
    )
    .run(projectId);

  return getScenes(projectId).find((scene) => scene.id === sceneId) ?? null;
}

export function updateCaption(projectId: string, captionId: string, patch: Partial<CaptionChunk>) {
  const existing = getDb()
    .prepare("SELECT * FROM captions WHERE project_id = ? AND id = ?")
    .get(projectId, captionId);
  if (!existing) return null;

  const caption = { ...mapCaption(existing), ...patch, source: "user" as const };
  getDb()
    .prepare(
      `UPDATE captions
       SET text = @text, words = @words, is_visible = @is_visible,
           is_filler = @is_filler, source = 'user'
       WHERE project_id = @project_id AND id = @id`
    )
    .run({
      ...caption,
      words: JSON.stringify(caption.words),
      is_visible: caption.is_visible ? 1 : 0,
      is_filler: caption.is_filler ? 1 : 0
    });

  return getCaptions(projectId).find((item) => item.id === captionId) ?? null;
}

function migrate(database: Database.Database) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      title TEXT,
      status TEXT DEFAULT 'uploading',
      original_path TEXT,
      export_path TEXT,
      export_progress_pct REAL DEFAULT 0,
      export_progress_label TEXT,
      thumbnail_path TEXT,
      duration_seconds REAL,
      aspect_ratio TEXT DEFAULT '9:16',
      export_preset TEXT DEFAULT 'shorts_1080p',
      auto_edit_preset TEXT DEFAULT 'clean_explainer',
      brand_kit_id TEXT,
      bg_music_path TEXT,
      bg_music_volume REAL DEFAULT 0.12,
      caption_style_id TEXT,
      caption_position_x_pct REAL DEFAULT 50,
      caption_position_pct REAL DEFAULT 55,
      caption_font_size INTEGER DEFAULT 44,
      error_message TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS transcripts (
      id TEXT PRIMARY KEY,
      project_id TEXT UNIQUE REFERENCES projects(id) ON DELETE CASCADE,
      full_text TEXT,
      word_timestamps TEXT,
      language TEXT DEFAULT 'en'
    );

    CREATE TABLE IF NOT EXISTS captions (
      id TEXT PRIMARY KEY,
      project_id TEXT REFERENCES projects(id) ON DELETE CASCADE,
      chunk_index INTEGER,
      start_time REAL,
      end_time REAL,
      text TEXT,
      words TEXT,
      is_visible INTEGER DEFAULT 1,
      is_filler INTEGER DEFAULT 0,
      source TEXT DEFAULT 'transcript'
    );

    CREATE TABLE IF NOT EXISTS caption_styles (
      id TEXT PRIMARY KEY,
      name TEXT,
      template_category TEXT,
      font_family TEXT,
      font_weight INTEGER DEFAULT 800,
      letter_spacing REAL DEFAULT 0,
      color_main TEXT,
      color_highlight TEXT,
      color_shadow TEXT,
      stroke_width REAL DEFAULT 0,
      background_type TEXT,
      text_case TEXT,
      animation TEXT,
      accent_font_family TEXT,
      accent_mode TEXT DEFAULT 'highlight',
      layout_style TEXT DEFAULT 'inline',
      style_tags TEXT DEFAULT '[]',
      safe_area_pct REAL DEFAULT 8,
      max_words_per_chunk INTEGER DEFAULT 5,
      max_lines INTEGER DEFAULT 3,
      emoji_mode INTEGER DEFAULT 0,
      is_builtin INTEGER DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS scenes (
      id TEXT PRIMARY KEY,
      project_id TEXT REFERENCES projects(id) ON DELETE CASCADE,
      scene_index INTEGER,
      start_time REAL,
      end_time REAL,
      summary TEXT,
      needs_broll INTEGER DEFAULT 0,
      broll_keyword TEXT,
      broll_search_query TEXT,
      broll_intent TEXT DEFAULT 'none',
      broll_reason TEXT,
      broll_start_time REAL,
      broll_end_time REAL,
      broll_asset_path TEXT,
      broll_asset_type TEXT,
      broll_layout TEXT DEFAULT 'rounded',
      broll_position_x REAL DEFAULT 50,
      broll_position_y REAL DEFAULT 50,
      broll_zoom TEXT DEFAULT 'none',
      broll_start_frame INTEGER DEFAULT 0,
      visual_filter TEXT DEFAULT 'none',
      transition_in TEXT DEFAULT 'cut',
      transition_out TEXT DEFAULT 'cut',
      ai_confidence REAL,
      source TEXT DEFAULT 'ai'
    );

    CREATE TABLE IF NOT EXISTS overlays (
      id TEXT PRIMARY KEY,
      project_id TEXT REFERENCES projects(id) ON DELETE CASCADE,
      type TEXT,
      start_time REAL,
      end_time REAL,
      text TEXT,
      asset_path TEXT,
      position_x REAL DEFAULT 50,
      position_y REAL DEFAULT 18,
      scale REAL DEFAULT 1,
      rotation REAL DEFAULT 0,
      animation TEXT DEFAULT 'pop',
      style_json TEXT,
      source TEXT DEFAULT 'ai'
    );

    CREATE TABLE IF NOT EXISTS cuts (
      id TEXT PRIMARY KEY,
      project_id TEXT REFERENCES projects(id) ON DELETE CASCADE,
      start_time REAL,
      end_time REAL,
      reason TEXT,
      transcript_excerpt TEXT,
      is_applied INTEGER DEFAULT 0,
      source TEXT DEFAULT 'ai'
    );

    CREATE TABLE IF NOT EXISTS zoom_keyframes (
      id TEXT PRIMARY KEY,
      project_id TEXT REFERENCES projects(id) ON DELETE CASCADE,
      start_time REAL,
      end_time REAL,
      scale_from REAL DEFAULT 1,
      scale_to REAL DEFAULT 1.06,
      position_x REAL DEFAULT 50,
      position_y REAL DEFAULT 50,
      source TEXT DEFAULT 'ai'
    );

    CREATE TABLE IF NOT EXISTS brand_kits (
      id TEXT PRIMARY KEY,
      name TEXT,
      font_family TEXT,
      color_primary TEXT,
      color_highlight TEXT,
      logo_path TEXT,
      default_caption_style_id TEXT,
      default_export_preset TEXT DEFAULT 'shorts_1080p',
      settings_json TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS saved_assets (
      id TEXT PRIMARY KEY,
      type TEXT,
      source TEXT,
      source_id TEXT,
      local_path TEXT,
      thumbnail_url TEXT,
      title TEXT,
      duration_seconds REAL,
      saved_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS music_tracks (
      id TEXT PRIMARY KEY,
      title TEXT,
      artist TEXT,
      category TEXT,
      duration_seconds REAL,
      local_path TEXT,
      source_url TEXT,
      description TEXT,
      energy TEXT,
      voice_fit TEXT,
      tone_json TEXT DEFAULT '[]',
      best_for_json TEXT DEFAULT '[]',
      avoid_for_json TEXT DEFAULT '[]',
      selection_keywords_json TEXT DEFAULT '[]',
      is_favorite INTEGER DEFAULT 0,
      is_bundled INTEGER DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS sound_effect_cues (
      id TEXT PRIMARY KEY,
      project_id TEXT REFERENCES projects(id) ON DELETE CASCADE,
      start_time REAL,
      local_path TEXT,
      category TEXT,
      volume REAL DEFAULT 0.25,
      source TEXT DEFAULT 'preset'
    );
  `);

  ensureColumn(database, "caption_styles", "accent_font_family", "TEXT");
  ensureColumn(database, "projects", "thumbnail_path", "TEXT");
  ensureColumn(database, "projects", "export_progress_pct", "REAL DEFAULT 0");
  ensureColumn(database, "projects", "export_progress_label", "TEXT");
  ensureColumn(database, "projects", "caption_position_x_pct", "REAL DEFAULT 50");
  ensureColumn(database, "scenes", "visual_filter", "TEXT DEFAULT 'none'");
  ensureColumn(database, "scenes", "needs_broll", "INTEGER DEFAULT 0");
  ensureColumn(database, "scenes", "broll_intent", "TEXT DEFAULT 'none'");
  ensureColumn(database, "scenes", "broll_reason", "TEXT");
  ensureColumn(database, "scenes", "broll_start_time", "REAL");
  ensureColumn(database, "scenes", "broll_end_time", "REAL");
  ensureColumn(database, "caption_styles", "accent_mode", "TEXT DEFAULT 'highlight'");
  ensureColumn(database, "caption_styles", "layout_style", "TEXT DEFAULT 'inline'");
  ensureColumn(database, "caption_styles", "style_tags", "TEXT DEFAULT '[]'");
  ensureColumn(database, "music_tracks", "description", "TEXT");
  ensureColumn(database, "music_tracks", "energy", "TEXT");
  ensureColumn(database, "music_tracks", "voice_fit", "TEXT");
  ensureColumn(database, "music_tracks", "tone_json", "TEXT DEFAULT '[]'");
  ensureColumn(database, "music_tracks", "best_for_json", "TEXT DEFAULT '[]'");
  ensureColumn(database, "music_tracks", "avoid_for_json", "TEXT DEFAULT '[]'");
  ensureColumn(database, "music_tracks", "selection_keywords_json", "TEXT DEFAULT '[]'");
}

function ensureColumn(database: Database.Database, table: string, column: string, definition: string) {
  const rows = database.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  if (!rows.some((row) => row.name === column)) {
    database.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

function seedCaptionStyles(database: Database.Database) {
  const insert = database.prepare(
    `INSERT INTO caption_styles (
      id, name, template_category, font_family, font_weight, letter_spacing,
      color_main, color_highlight, color_shadow, stroke_width, background_type,
      text_case, animation, accent_font_family, accent_mode, layout_style,
      style_tags, safe_area_pct, max_words_per_chunk, max_lines, emoji_mode, is_builtin
    ) VALUES (
      @id, @name, @template_category, @font_family, @font_weight, @letter_spacing,
      @color_main, @color_highlight, @color_shadow, @stroke_width, @background_type,
      @text_case, @animation, @accent_font_family, @accent_mode, @layout_style,
      @style_tags, @safe_area_pct, @max_words_per_chunk, @max_lines, @emoji_mode, @is_builtin
    )
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      template_category = excluded.template_category,
      font_family = excluded.font_family,
      font_weight = excluded.font_weight,
      letter_spacing = excluded.letter_spacing,
      color_main = excluded.color_main,
      color_highlight = excluded.color_highlight,
      color_shadow = excluded.color_shadow,
      stroke_width = excluded.stroke_width,
      background_type = excluded.background_type,
      text_case = excluded.text_case,
      animation = excluded.animation,
      accent_font_family = excluded.accent_font_family,
      accent_mode = excluded.accent_mode,
      layout_style = excluded.layout_style,
      style_tags = excluded.style_tags,
      safe_area_pct = excluded.safe_area_pct,
      max_words_per_chunk = excluded.max_words_per_chunk,
      max_lines = excluded.max_lines,
      emoji_mode = excluded.emoji_mode,
      is_builtin = excluded.is_builtin`
  );

  for (const style of BUILTIN_CAPTION_STYLES) {
    insert.run({
      ...style,
      style_tags: JSON.stringify(style.style_tags),
      emoji_mode: style.emoji_mode ? 1 : 0,
      is_builtin: style.is_builtin ? 1 : 0
    });
  }

  const currentIds = BUILTIN_CAPTION_STYLES.map((style) => style.id);
  if (currentIds.length > 0) {
    database
      .prepare(
        `DELETE FROM caption_styles
         WHERE is_builtin = 1 AND id NOT IN (${currentIds.map(() => "?").join(",")})`
      )
      .run(...currentIds);
  }
}

function seedBrandKit(database: Database.Database) {
  database
    .prepare(
      `INSERT INTO brand_kits (
        id, name, font_family, color_primary, color_highlight, logo_path,
        default_caption_style_id, default_export_preset, settings_json
      ) VALUES (
        'default', 'Default', 'Inter', '#f5f3ec', '#b6f36b', NULL,
        'clean-bold', 'shorts_1080p', '{}'
      )
      ON CONFLICT(id) DO NOTHING`
    )
    .run();
}

function seedMusicLibrary(database: Database.Database) {
  const manifestPath = path.join(getRepoRoot(), "data", "music", "manifest.json");
  if (!fs.existsSync(manifestPath)) return;
  const selectionProfiles = readMusicSelectionProfiles();

  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as {
    categories?: Array<{
      id: string;
      tracks?: Array<{
        title: string;
        artist: string;
        category: string;
        length?: string;
        local_path: string;
        source_url?: string;
      }>;
    }>;
  };

  const insert = database.prepare(
    `INSERT INTO music_tracks (
      id, title, artist, category, duration_seconds, local_path,
      source_url, description, energy, voice_fit, tone_json,
      best_for_json, avoid_for_json, selection_keywords_json,
      is_favorite, is_bundled
    ) VALUES (
      @id, @title, @artist, @category, @duration_seconds, @local_path,
      @source_url, @description, @energy, @voice_fit, @tone_json,
      @best_for_json, @avoid_for_json, @selection_keywords_json,
      0, 1
    )
    ON CONFLICT(id) DO UPDATE SET
      title = excluded.title,
      artist = excluded.artist,
      category = excluded.category,
      duration_seconds = excluded.duration_seconds,
      local_path = excluded.local_path,
      source_url = excluded.source_url,
      description = excluded.description,
      energy = excluded.energy,
      voice_fit = excluded.voice_fit,
      tone_json = excluded.tone_json,
      best_for_json = excluded.best_for_json,
      avoid_for_json = excluded.avoid_for_json,
      selection_keywords_json = excluded.selection_keywords_json,
      is_bundled = 1`
  );

  for (const category of manifest.categories ?? []) {
    for (const track of category.tracks ?? []) {
      const localPath = resolveInsideData(track.local_path);
      const profile = selectionProfiles.get(track.local_path);
      insert.run({
        id: `${track.category}:${slugify(track.title)}`,
        title: track.title,
        artist: track.artist,
        category: track.category,
        duration_seconds: parseDuration(track.length),
        local_path: localPath,
        source_url: track.source_url ?? null,
        description: profile?.description ?? null,
        energy: profile?.energy ?? null,
        voice_fit: profile?.voice_fit ?? null,
        tone_json: JSON.stringify(profile?.tone ?? []),
        best_for_json: JSON.stringify(profile?.best_for ?? []),
        avoid_for_json: JSON.stringify(profile?.avoid_for ?? []),
        selection_keywords_json: JSON.stringify(profile?.selection_keywords ?? [])
      });
    }
  }
}

type MusicSelectionProfile = {
  local_path: string;
  description?: string;
  energy?: string;
  voice_fit?: string;
  tone?: string[];
  best_for?: string[];
  avoid_for?: string[];
  selection_keywords?: string[];
};

function readMusicSelectionProfiles() {
  const guidePath = path.join(getRepoRoot(), "data", "music", "ai-selection-guide.json");
  if (!fs.existsSync(guidePath)) return new Map<string, MusicSelectionProfile>();

  const guide = JSON.parse(fs.readFileSync(guidePath, "utf8")) as { tracks?: MusicSelectionProfile[] };
  return new Map((guide.tracks ?? []).map((profile) => [profile.local_path, profile]));
}

function transaction<T extends unknown[]>(fn: (...args: T) => void) {
  return (...args: T) => getDb().transaction(() => fn(...args))();
}

function ensureProjectDirsAndReturn(projectId: string) {
  return projectPaths(projectId);
}

function clampCaptionPosition(value: number, min: number, max: number) {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

function clampVolume(value: number) {
  if (!Number.isFinite(value)) return 0.12;
  return Math.min(1, Math.max(0, Math.round(value * 100) / 100));
}

function clampPercent(value: number) {
  if (!Number.isFinite(value)) return 50;
  return Math.min(100, Math.max(0, Math.round(value)));
}

function normalizeVisualFilter(value: unknown, fallback: SceneVisualFilter = "none"): SceneVisualFilter {
  const stringValue = typeof value === "string" ? value : fallback;
  return SCENE_VISUAL_FILTERS.some((filter) => filter.id === stringValue)
    ? (stringValue as SceneVisualFilter)
    : fallback;
}

function normalizeTransition(value: unknown, fallback: SceneTransition = "cut"): SceneTransition {
  const stringValue = typeof value === "string" ? value : fallback;
  if (stringValue === "fade") return "light_leak";
  if (stringValue === "slide") return "motion_blur";
  return SCENE_TRANSITIONS.some((transition) => transition.id === stringValue)
    ? (stringValue as SceneTransition)
    : fallback;
}

function normalizeBrollAssetType(value: unknown, fallback: Scene["broll_asset_type"] = "none") {
  return value === "video" || value === "image" || value === "gif" || value === "none" ? value : fallback;
}

function normalizeNeedsBroll(existing: Scene, patch: Partial<Scene>) {
  if (typeof patch.needs_broll === "boolean") return patch.needs_broll;
  if (patch.broll_asset_path === null) return false;
  if (typeof patch.broll_asset_path === "string" && patch.broll_asset_path.length > 0) return true;
  return existing.needs_broll;
}

function normalizeBrollIntent(value: unknown, fallback: BrollIntent = "none"): BrollIntent {
  return value === "context" || value === "example" || value === "proof" || value === "visual_break" || value === "none"
    ? value
    : fallback;
}

function normalizeBrollWindow(existing: Scene, patch: Partial<Scene>) {
  const nextNeedsBroll = normalizeNeedsBroll(existing, patch);
  if (!nextNeedsBroll) return { start: null, end: null };

  return {
    start: roundSceneTime(existing.start_time),
    end: roundSceneTime(existing.end_time)
  };
}

function normalizeBrollLayout(value: unknown, fallback: Scene["broll_layout"] = "rounded") {
  return value === "rounded" || value === "square" || value === "fullscreen" ? value : fallback;
}

function normalizeBrollZoom(value: unknown, fallback: Scene["broll_zoom"] = "none") {
  return value === "none" || value === "in" || value === "out" || value === "ken_burns" ? value : fallback;
}

function mapProject(row: unknown): Project {
  const value = row as Record<string, unknown>;
  return {
    id: String(value.id),
    title: String(value.title ?? "Untitled Short"),
    status: value.status as ProjectStatus,
    original_path: nullableString(value.original_path),
    export_path: nullableString(value.export_path),
    export_progress_pct: clampExportProgress(Number(value.export_progress_pct ?? 0)),
    export_progress_label: nullableString(value.export_progress_label),
    thumbnail_path: nullableString(value.thumbnail_path),
    duration_seconds: nullableNumber(value.duration_seconds),
    aspect_ratio: (value.aspect_ratio as Project["aspect_ratio"]) ?? "9:16",
    export_preset: (value.export_preset as ExportPresetId) ?? "shorts_1080p",
    auto_edit_preset: (value.auto_edit_preset as AutoEditPresetId) ?? "clean_explainer",
    brand_kit_id: nullableString(value.brand_kit_id),
    bg_music_path: nullableString(value.bg_music_path),
    bg_music_volume: Number(value.bg_music_volume ?? 0.12),
    caption_style_id: nullableString(value.caption_style_id),
    caption_position_x_pct: Number(value.caption_position_x_pct ?? 50),
    caption_position_pct: Number(value.caption_position_pct ?? 55),
    caption_font_size: Number(value.caption_font_size ?? 44),
    created_at: String(value.created_at),
    error_message: nullableString(value.error_message)
  };
}

function mapCaptionStyle(row: unknown): CaptionStyle {
  const value = row as Record<string, unknown>;
  return {
    id: String(value.id),
    name: String(value.name),
    template_category: String(value.template_category),
    font_family: String(value.font_family),
    font_weight: Number(value.font_weight ?? 800),
    letter_spacing: Number(value.letter_spacing ?? 0),
    color_main: String(value.color_main),
    color_highlight: String(value.color_highlight),
    color_shadow: String(value.color_shadow),
    stroke_width: Number(value.stroke_width ?? 0),
    background_type: value.background_type as CaptionStyle["background_type"],
    text_case: value.text_case as CaptionStyle["text_case"],
    animation: value.animation as CaptionStyle["animation"],
    accent_font_family: nullableString(value.accent_font_family),
    accent_mode: (value.accent_mode as CaptionStyle["accent_mode"]) ?? "highlight",
    layout_style: (value.layout_style as CaptionStyle["layout_style"]) ?? "inline",
    style_tags: parseJson<string[]>(value.style_tags, []),
    safe_area_pct: Number(value.safe_area_pct ?? 8),
    max_words_per_chunk: Number(value.max_words_per_chunk ?? 5),
    max_lines: Number(value.max_lines ?? 3),
    emoji_mode: Boolean(value.emoji_mode),
    is_builtin: Boolean(value.is_builtin)
  };
}

function mapTranscript(row: unknown): Transcript {
  const value = row as Record<string, unknown>;
  return {
    id: String(value.id),
    project_id: String(value.project_id),
    full_text: String(value.full_text ?? ""),
    word_timestamps: parseJson<CaptionWord[]>(value.word_timestamps, []),
    language: String(value.language ?? "en")
  };
}

function mapCaption(row: unknown): CaptionChunk {
  const value = row as Record<string, unknown>;
  return {
    id: String(value.id),
    project_id: String(value.project_id),
    chunk_index: Number(value.chunk_index ?? 0),
    start_time: Number(value.start_time ?? 0),
    end_time: Number(value.end_time ?? 0),
    text: String(value.text ?? ""),
    words: parseJson<CaptionWord[]>(value.words, []),
    is_visible: Boolean(value.is_visible),
    is_filler: Boolean(value.is_filler),
    source: (value.source as CaptionChunk["source"]) ?? "transcript"
  };
}

function mapScene(row: unknown): Scene {
  const value = row as Record<string, unknown>;
  return {
    id: String(value.id),
    project_id: String(value.project_id),
    scene_index: Number(value.scene_index ?? 0),
    start_time: Number(value.start_time ?? 0),
    end_time: Number(value.end_time ?? 0),
    summary: String(value.summary ?? ""),
    needs_broll: Boolean(value.needs_broll),
    broll_keyword: nullableString(value.broll_keyword),
    broll_search_query: nullableString(value.broll_search_query),
    broll_intent: normalizeBrollIntent(value.broll_intent),
    broll_reason: nullableString(value.broll_reason),
    broll_start_time: nullableNumber(value.broll_start_time),
    broll_end_time: nullableNumber(value.broll_end_time),
    broll_asset_path: nullableString(value.broll_asset_path),
    broll_asset_type: (value.broll_asset_type as Scene["broll_asset_type"]) ?? "none",
    broll_layout: (value.broll_layout as Scene["broll_layout"]) ?? "rounded",
    broll_position_x: Number(value.broll_position_x ?? 50),
    broll_position_y: Number(value.broll_position_y ?? 50),
    broll_zoom: (value.broll_zoom as Scene["broll_zoom"]) ?? "none",
    broll_start_frame: Number(value.broll_start_frame ?? 0),
    visual_filter: normalizeVisualFilter(value.visual_filter),
    transition_in: normalizeTransition(value.transition_in),
    transition_out: normalizeTransition(value.transition_out),
    ai_confidence: nullableNumber(value.ai_confidence),
    source: (value.source as Scene["source"]) ?? "ai"
  };
}

function mapOverlay(row: unknown): Overlay {
  const value = row as Record<string, unknown>;
  return {
    id: String(value.id),
    project_id: String(value.project_id),
    type: value.type as Overlay["type"],
    start_time: Number(value.start_time ?? 0),
    end_time: Number(value.end_time ?? 0),
    text: nullableString(value.text),
    asset_path: nullableString(value.asset_path),
    position_x: Number(value.position_x ?? 50),
    position_y: Number(value.position_y ?? 18),
    scale: Number(value.scale ?? 1),
    rotation: Number(value.rotation ?? 0),
    animation: (value.animation as Overlay["animation"]) ?? "pop",
    style_json: parseJson<Record<string, unknown>>(value.style_json, {}),
    source: (value.source as Overlay["source"]) ?? "ai"
  };
}

function mapCut(row: unknown): Cut {
  const value = row as Record<string, unknown>;
  return {
    id: String(value.id),
    project_id: String(value.project_id),
    start_time: Number(value.start_time ?? 0),
    end_time: Number(value.end_time ?? 0),
    reason: value.reason as Cut["reason"],
    transcript_excerpt: nullableString(value.transcript_excerpt),
    is_applied: Boolean(value.is_applied),
    source: (value.source as Cut["source"]) ?? "ai"
  };
}

function mapZoom(row: unknown): ZoomKeyframe {
  const value = row as Record<string, unknown>;
  return {
    id: String(value.id),
    project_id: String(value.project_id),
    start_time: Number(value.start_time ?? 0),
    end_time: Number(value.end_time ?? 0),
    scale_from: Number(value.scale_from ?? 1),
    scale_to: Number(value.scale_to ?? 1.06),
    position_x: Number(value.position_x ?? 50),
    position_y: Number(value.position_y ?? 50),
    source: (value.source as ZoomKeyframe["source"]) ?? "ai"
  };
}

function mapMusicTrack(row: unknown): MusicTrack {
  const value = row as Record<string, unknown>;
  return {
    id: String(value.id),
    title: String(value.title ?? "Untitled"),
    artist: String(value.artist ?? "Unknown"),
    category: String(value.category ?? "local"),
    duration_seconds: nullableNumber(value.duration_seconds),
    local_path: String(value.local_path ?? ""),
    source_url: nullableString(value.source_url),
    description: nullableString(value.description),
    energy: nullableString(value.energy),
    voice_fit: nullableString(value.voice_fit),
    tone: parseJson<string[]>(value.tone_json, []),
    best_for: parseJson<string[]>(value.best_for_json, []),
    avoid_for: parseJson<string[]>(value.avoid_for_json, []),
    selection_keywords: parseJson<string[]>(value.selection_keywords_json, []),
    is_favorite: Boolean(value.is_favorite),
    is_bundled: Boolean(value.is_bundled)
  };
}

function nullableString(value: unknown) {
  return value === null || value === undefined ? null : String(value);
}

function nullableNumber(value: unknown) {
  return value === null || value === undefined ? null : Number(value);
}

function clampExportProgress(value: number) {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, Math.round(value)));
}

function roundSceneTime(value: number) {
  return Math.round(value * 100) / 100;
}

function parseJson<T>(value: unknown, fallback: T): T {
  if (typeof value !== "string" || value.length === 0) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function parseDuration(value: string | undefined) {
  if (!value) return null;
  const [hours = "0", minutes = "0", seconds = "0"] = value.split(":");
  return Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds);
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export type { BrandKit };
