import type { DraftRegenerateTarget, ProjectBundle } from "./types";

export type DraftReviewCategory = "broll" | "captions" | "hook" | "dead_air";
export type DraftReviewSeverity = "warning" | "danger";

export type DraftReviewIssue = {
  id: string;
  category: DraftReviewCategory;
  severity: DraftReviewSeverity;
  title: string;
  detail: string;
  start_time?: number;
  actionTarget?: DraftRegenerateTarget;
};

export type DraftReview = {
  score: number;
  summary: string;
  issues: DraftReviewIssue[];
  metrics: {
    brollCoverage: number;
    lowConfidenceCaptions: number;
    longDeadAirCuts: number;
    hookReady: boolean;
  };
};

export function reviewDraft(bundle: ProjectBundle): DraftReview {
  const issues: DraftReviewIssue[] = [];
  const brollCoverage = getBrollCoverage(bundle);
  const missingRecommendedBroll = bundle.scenes.filter((scene) => scene.needs_broll && !scene.broll_asset_path);
  const weakBroll = bundle.scenes.filter(
    (scene) => scene.broll_asset_path && scene.ai_confidence !== null && scene.ai_confidence < 0.48
  );

  if (bundle.scenes.length > 1 && brollCoverage < 18) {
    issues.push({
      id: "broll-low-coverage",
      category: "broll",
      severity: "warning",
      title: "Weak B-roll coverage",
      detail: `Only ${brollCoverage}% of the cut has supporting visuals.`,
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

  const hookOverlay = bundle.overlays.find((overlay) => overlay.type === "hook_title" && overlay.text?.trim());
  const firstVisibleCaption = bundle.captions.find((caption) => caption.is_visible);
  if (!hookOverlay && bundle.project.status !== "uploading" && bundle.project.status !== "processing") {
    issues.push({
      id: "hook-missing",
      category: "hook",
      severity: "warning",
      title: "Hook title is missing",
      detail: "The opening has no generated title layer.",
      actionTarget: "hook"
    });
  } else if (hookOverlay && hookOverlay.start_time > 0.65) {
    issues.push({
      id: "hook-starts-late",
      category: "hook",
      severity: "warning",
      title: "Hook timing starts late",
      detail: `The hook enters at ${hookOverlay.start_time.toFixed(1)}s instead of the opening beat.`,
      start_time: hookOverlay.start_time,
      actionTarget: "hook"
    });
  } else if (hookOverlay && hookOverlay.end_time - hookOverlay.start_time > 4.2) {
    issues.push({
      id: "hook-runs-long",
      category: "hook",
      severity: "warning",
      title: "Hook stays up too long",
      detail: "The title may be competing with the first thought.",
      start_time: hookOverlay.start_time,
      actionTarget: "hook"
    });
  }

  if (firstVisibleCaption && firstVisibleCaption.start_time > 1.15) {
    issues.push({
      id: "opening-caption-late",
      category: "hook",
      severity: "warning",
      title: "Opening caption starts late",
      detail: `The first caption begins at ${firstVisibleCaption.start_time.toFixed(1)}s.`,
      start_time: firstVisibleCaption.start_time,
      actionTarget: "pacing"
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
      start_time: longDeadAirCuts[0]?.start_time,
      actionTarget: "pacing"
    });
  }

  const score = Math.max(
    0,
    100 -
      issues.reduce((total, issue) => {
        return total + (issue.severity === "danger" ? 18 : 10);
      }, 0)
  );

  return {
    score,
    summary: issues.length === 0 ? "Ready for a clean review pass" : `${issues.length} review flag${issues.length === 1 ? "" : "s"}`,
    issues,
    metrics: {
      brollCoverage,
      lowConfidenceCaptions: lowConfidenceCaptions.length,
      longDeadAirCuts: longDeadAirCuts.length,
      hookReady: Boolean(hookOverlay)
    }
  };
}

export function getBrollCoverage(bundle: ProjectBundle) {
  const duration =
    bundle.project.duration_seconds ??
    bundle.scenes.reduce((max, scene) => Math.max(max, scene.end_time), 0);
  if (!duration) return 0;

  const brollSeconds = bundle.scenes
    .filter((scene) => scene.broll_asset_path)
    .reduce((total, scene) => {
      const start = scene.broll_start_time ?? scene.start_time;
      const end = scene.broll_end_time ?? scene.end_time;
      return total + Math.max(0, Math.min(end, scene.end_time) - Math.max(start, scene.start_time));
    }, 0);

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
