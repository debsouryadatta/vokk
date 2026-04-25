import type { DraftRegenerateTarget, ProjectBundle, SceneTransition } from "./types";
import { getBoundaryTransition } from "./transitions";

export type DraftReviewCategory =
  | "broll"
  | "captions"
  | "scenes"
  | "transitions"
  | "music"
  | "pacing"
  | "dead_air"
  | "thumbnail";
export type DraftReviewSeverity = "info" | "warning" | "danger";

export type DraftReviewIssue = {
  id: string;
  category: DraftReviewCategory;
  severity: DraftReviewSeverity;
  title: string;
  detail: string;
  start_time?: number;
  actionTarget?: DraftRegenerateTarget;
};

export type ActionableDraftReviewIssue = DraftReviewIssue & {
  actionTarget: DraftRegenerateTarget;
};

export type DraftReview = {
  score: number;
  summary: string;
  issues: DraftReviewIssue[];
  metrics: {
    brollCoverage: number;
    lowConfidenceCaptions: number;
    longDeadAirCuts: number;
    transitionCoverage: number;
    manualSceneEdits: number;
    musicReady: boolean;
    thumbnailReady: boolean;
  };
};

export function reviewDraft(bundle: ProjectBundle): DraftReview {
  const issues: DraftReviewIssue[] = [];
  const isProcessing = bundle.project.status === "uploading" || bundle.project.status === "processing";
  const duration =
    bundle.project.duration_seconds ??
    bundle.scenes.reduce((max, scene) => Math.max(max, scene.end_time), 0);
  const brollCoverage = getBrollCoverage(bundle);
  const missingRecommendedBroll = bundle.scenes.filter((scene) => scene.needs_broll && !scene.broll_asset_path);
  const weakBroll = bundle.scenes.filter(
    (scene) => scene.broll_asset_path && scene.ai_confidence !== null && scene.ai_confidence < 0.48
  );
  const boundaryTransitions = bundle.scenes
    .map((scene, index) => ({ scene, transition: getBoundaryTransition(bundle.scenes, index) }))
    .filter(({ scene }) => scene.scene_index > 0);
  const nonCutTransitions = boundaryTransitions.filter(({ transition }) => transition !== "cut");
  const trendTransitions = nonCutTransitions.filter(({ transition }) => isTrendTransition(transition));
  const transitionCoverage = boundaryTransitions.length
    ? Math.round((nonCutTransitions.length / boundaryTransitions.length) * 100)
    : 0;
  const manualSceneEdits = bundle.scenes.filter((scene) => scene.source === "user").length;

  if (!isProcessing && bundle.captions.length === 0) {
    issues.push({
      id: "captions-missing",
      category: "captions",
      severity: "danger",
      title: "Captions were not generated",
      detail: "The draft needs caption chunks before it can be reviewed or exported cleanly.",
      actionTarget: "captions"
    });
  }

  if (!isProcessing && bundle.scenes.length === 0) {
    issues.push({
      id: "scenes-missing",
      category: "scenes",
      severity: "danger",
      title: "AI scene map is missing",
      detail: "The reviewer cannot verify B-roll, transitions, or pacing without scenes.",
      actionTarget: "pacing"
    });
  } else if (duration >= 20 && bundle.scenes.length <= 1) {
    issues.push({
      id: "scenes-too-coarse",
      category: "scenes",
      severity: "danger",
      title: "AI scene map is too coarse",
      detail: "The whole reel is treated as one segment, so B-roll and transitions have nowhere to land.",
      actionTarget: "pacing"
    });
  }

  const longScenes = bundle.scenes.filter((scene) => scene.end_time - scene.start_time > maxSceneLength(bundle));
  if (longScenes.length > 0) {
    issues.push({
      id: "scenes-run-long",
      category: "scenes",
      severity: longScenes.length >= 2 ? "danger" : "warning",
      title: "Scene pacing runs long",
      detail: `${longScenes.length} AI segment${longScenes.length === 1 ? "" : "s"} may need tighter beats before visuals are chosen.`,
      start_time: longScenes[0]?.start_time,
      actionTarget: "pacing"
    });
  }

  const expectedTransitions = getExpectedTransitionCount(bundle, boundaryTransitions.length);
  if (boundaryTransitions.length >= 2 && nonCutTransitions.length < expectedTransitions) {
    issues.push({
      id: "transitions-too-plain",
      category: "transitions",
      severity: bundle.project.auto_edit_preset === "hype_launch" ? "danger" : "warning",
      title: "AI transitions are too plain",
      detail: `${nonCutTransitions.length}/${boundaryTransitions.length} scene boundaries use motion. Regenerate pacing to let AI pick stronger transitions.`,
      actionTarget: "pacing"
    });
  }

  if (
    bundle.project.auto_edit_preset !== "minimal_podcast" &&
    nonCutTransitions.length > 0 &&
    trendTransitions.length === 0
  ) {
    issues.push({
      id: "transitions-not-trend-forward",
      category: "transitions",
      severity: "warning",
      title: "No trend transition selected",
      detail: "The edit has transitions, but none use Fire Burn, glitch, speed ramp, RGB split, or liquid warp.",
      start_time: nonCutTransitions[0]?.scene.start_time,
      actionTarget: "pacing"
    });
  }

  if (manualSceneEdits > 0) {
    issues.push({
      id: "manual-scene-edits-present",
      category: "transitions",
      severity: "info",
      title: "Manual scene choices detected",
      detail: `${manualSceneEdits} scene${manualSceneEdits === 1 ? "" : "s"} include user changes. Regeneration will preserve only layers you do not replace.`
    });
  }

  if (bundle.scenes.length > 1 && brollCoverage < getTargetBrollCoverage(bundle)) {
    issues.push({
      id: "broll-low-coverage",
      category: "broll",
      severity: "warning",
      title: "Weak B-roll coverage",
      detail: `Only ${brollCoverage}% of the cut has supporting visuals for this preset.`,
      actionTarget: "broll"
    });
  }

  if (missingRecommendedBroll.length > 0) {
    issues.push({
      id: "broll-missing-recommended",
      category: "broll",
      severity: missingRecommendedBroll.length >= 3 ? "danger" : "warning",
      title: "Recommended B-roll is missing",
      detail: `${missingRecommendedBroll.length} scene${missingRecommendedBroll.length === 1 ? "" : "s"} still need a visual pick.`,
      start_time: missingRecommendedBroll[0]?.start_time,
      actionTarget: "broll"
    });
  }

  if (weakBroll.length > 0) {
    issues.push({
      id: "broll-low-confidence",
      category: "broll",
      severity: "warning",
      title: "B-roll match looks weak",
      detail: `${weakBroll.length} selected asset${weakBroll.length === 1 ? "" : "s"} scored low against the scene.`,
      start_time: weakBroll[0]?.start_time,
      actionTarget: "broll"
    });
  }

  const lowConfidenceCaptions = bundle.captions.filter(isLowConfidenceCaption);
  if (lowConfidenceCaptions.length > 0) {
    issues.push({
      id: "captions-low-confidence",
      category: "captions",
      severity: lowConfidenceCaptions.length >= 4 ? "danger" : "warning",
      title: "Low caption confidence",
      detail: `${lowConfidenceCaptions.length} caption chunk${lowConfidenceCaptions.length === 1 ? "" : "s"} may need cleanup.`,
      start_time: lowConfidenceCaptions[0]?.start_time,
      actionTarget: "captions"
    });
  }

  if (bundle.musicTracks.length > 0 && !bundle.project.bg_music_path && !isProcessing) {
    issues.push({
      id: "music-missing",
      category: "music",
      severity: "warning",
      title: "Background music is not selected",
      detail: "The AI reviewer expects a low-volume music bed for a finished reel.",
      actionTarget: "music"
    });
  } else if (bundle.project.bg_music_path && !bundle.musicTracks.some((track) => track.local_path === bundle.project.bg_music_path)) {
    issues.push({
      id: "music-track-not-found",
      category: "music",
      severity: "warning",
      title: "Selected music is unavailable",
      detail: "The project points to a track that is not in the local music library.",
      actionTarget: "music"
    });
  } else if (bundle.project.bg_music_path && bundle.project.bg_music_volume > 0.22) {
    issues.push({
      id: "music-volume-high",
      category: "music",
      severity: "warning",
      title: "Music may overpower the voice",
      detail: `Background music is at ${Math.round(bundle.project.bg_music_volume * 100)}%.`,
      actionTarget: "music"
    });
  }

  if (!bundle.thumbnailUrl && !isProcessing) {
    issues.push({
      id: "thumbnail-missing",
      category: "thumbnail",
      severity: "warning",
      title: "Export thumbnail is missing",
      detail: "A selected frame makes the draft feel ready to publish.",
      actionTarget: "thumbnail"
    });
  }

  const firstVisibleCaption = bundle.captions.find((caption) => caption.is_visible);
  if (firstVisibleCaption && firstVisibleCaption.start_time > 1.15) {
    issues.push({
      id: "opening-caption-late",
      category: "pacing",
      severity: "warning",
      title: "Opening caption starts late",
      detail: `The first caption begins at ${firstVisibleCaption.start_time.toFixed(1)}s.`,
      start_time: firstVisibleCaption.start_time
    });
  }

  const longDeadAirCuts = bundle.cuts.filter((cut) => !cut.is_applied && cut.reason === "silence" && cut.end_time - cut.start_time >= 1.15);
  if (longDeadAirCuts.length > 0) {
    const longest = longDeadAirCuts.reduce((max, cut) => Math.max(max, cut.end_time - cut.start_time), 0);
    issues.push({
      id: "dead-air-long",
      category: "dead_air",
      severity: longest >= 2 ? "danger" : "warning",
      title: "Too-long dead air",
      detail: `${longDeadAirCuts.length} pause${longDeadAirCuts.length === 1 ? "" : "s"} run longer than 1.1s.`,
      start_time: longDeadAirCuts[0]?.start_time
    });
  }

  const actionableIssues = getActionableReviewIssues(bundle, issues);
  const score = Math.max(
    0,
    100 -
      actionableIssues.reduce((total, issue) => total + (issue.severity === "danger" ? 18 : 9), 0)
  );

  return {
    score,
    summary:
      actionableIssues.length === 0
        ? "Ready for a clean review pass"
        : `${actionableIssues.length} fix${actionableIssues.length === 1 ? "" : "es"} recommended`,
    issues: actionableIssues,
    metrics: {
      brollCoverage,
      lowConfidenceCaptions: lowConfidenceCaptions.length,
      longDeadAirCuts: longDeadAirCuts.length,
      transitionCoverage,
      manualSceneEdits,
      musicReady: Boolean(bundle.project.bg_music_path),
      thumbnailReady: Boolean(bundle.thumbnailUrl)
    }
  };
}

export function getActionableReviewIssues(
  bundle: ProjectBundle,
  issues: DraftReviewIssue[]
): ActionableDraftReviewIssue[] {
  const availableTargets = new Set(getAvailableRegenerateTargets(bundle));
  return issues.filter((issue): issue is ActionableDraftReviewIssue => {
    if (issue.severity === "info" || !issue.actionTarget) return false;
    return availableTargets.has(issue.actionTarget);
  });
}

export function getAvailableRegenerateTargets(bundle: ProjectBundle): DraftRegenerateTarget[] {
  const targets: DraftRegenerateTarget[] = [];
  const isProcessing = bundle.project.status === "uploading" || bundle.project.status === "processing";
  const hasTranscriptWords = Boolean(bundle.transcript?.word_timestamps.length);
  const hasCaptions = bundle.captions.length > 0;
  const hasScenes = bundle.scenes.length > 0;
  const hasBrollQueries = bundle.scenes.some((scene) => Boolean(scene.broll_search_query?.trim()));
  const canUseThumbnailFrames = !isProcessing && (bundle.thumbnailFrameCount > 0 || Boolean(bundle.thumbnailUrl));

  if (hasTranscriptWords) targets.push("captions");
  if (hasTranscriptWords || hasCaptions) targets.push("pacing");
  if (hasScenes && hasBrollQueries && bundle.stockBrollAvailable) targets.push("broll");
  if (bundle.musicTracks.length > 0) targets.push("music");
  if (canUseThumbnailFrames) targets.push("thumbnail");

  return targets;
}

export function getBrollCoverage(bundle: ProjectBundle) {
  const duration =
    bundle.project.duration_seconds ??
    bundle.scenes.reduce((max, scene) => Math.max(max, scene.end_time), 0);
  if (!duration) return 0;

  const brollSeconds = bundle.scenes
    .filter((scene) => scene.broll_asset_path)
    .reduce((total, scene) => total + Math.max(0, scene.end_time - scene.start_time), 0);

  return Math.round((brollSeconds / duration) * 100);
}

function isLowConfidenceCaption(caption: ProjectBundle["captions"][number]) {
  const confidenceValues = caption.words
    .map((word) => word.confidence)
    .filter((confidence): confidence is number => typeof confidence === "number" && Number.isFinite(confidence));
  if (confidenceValues.length === 0) return false;

  const average = confidenceValues.reduce((total, confidence) => total + confidence, 0) / confidenceValues.length;
  const lowWordRatio = confidenceValues.filter((confidence) => confidence < 0.62).length / confidenceValues.length;
  return average < 0.72 || lowWordRatio >= 0.25;
}

function getExpectedTransitionCount(bundle: ProjectBundle, boundaryCount: number) {
  if (boundaryCount <= 0) return 0;
  if (bundle.project.auto_edit_preset === "minimal_podcast") {
    return boundaryCount >= 4 ? 1 : 0;
  }
  if (bundle.project.auto_edit_preset === "hype_launch") {
    return Math.min(boundaryCount, Math.max(2, Math.ceil(boundaryCount * 0.55)));
  }
  return Math.min(boundaryCount, Math.max(1, Math.ceil(boundaryCount * 0.34)));
}

function getTargetBrollCoverage(bundle: ProjectBundle) {
  if (bundle.project.auto_edit_preset === "minimal_podcast") return 12;
  if (bundle.project.auto_edit_preset === "hype_launch") return 30;
  return 22;
}

function maxSceneLength(bundle: ProjectBundle) {
  if (bundle.project.auto_edit_preset === "minimal_podcast") return 12;
  if (bundle.project.auto_edit_preset === "hype_launch") return 7;
  return 9;
}

function isTrendTransition(transition: SceneTransition) {
  return (
    transition === "burn" ||
    transition === "glitch" ||
    transition === "speed_ramp" ||
    transition === "rgb_split" ||
    transition === "datamosh" ||
    transition === "liquid_warp" ||
    transition === "whip" ||
    transition === "snap_zoom"
  );
}
