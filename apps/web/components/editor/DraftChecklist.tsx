import {
  Activity,
  Captions,
  CheckCircle2,
  CircleAlert,
  CircleDot,
  Clapperboard,
  ImageIcon,
  Music2,
  RefreshCw,
  TimerReset,
  WandSparkles
} from "lucide-react";
import type { ComponentType } from "react";
import { useState } from "react";
import { getAvailableRegenerateTargets, getBrollCoverage, reviewDraft } from "@vokk/shared";
import type { DraftRegenerateTarget, ProjectBundle } from "@vokk/shared";
import { formatTime } from "@/lib/format";

const regenerateActions: Array<{
  target: DraftRegenerateTarget;
  label: string;
  icon: ComponentType<{ size?: number; className?: string }>;
}> = [
  { target: "captions", label: "Captions", icon: Captions },
  { target: "pacing", label: "Pacing", icon: TimerReset },
  { target: "broll", label: "B-roll", icon: Clapperboard },
  { target: "music", label: "Music", icon: Music2 },
  { target: "thumbnail", label: "Thumbnail", icon: ImageIcon }
];

export function DraftChecklist({
  bundle,
  regeneratingTargets,
  onRegenerate
}: {
  bundle: ProjectBundle;
  regeneratingTargets: DraftRegenerateTarget[];
  onRegenerate: (targets: DraftRegenerateTarget[]) => Promise<void>;
}) {
  const [selectedTargets, setSelectedTargets] = useState<DraftRegenerateTarget[]>([]);
  const brollCoverage = getBrollCoverage(bundle);
  const review = reviewDraft(bundle);
  const isProcessing = bundle.project.status === "uploading" || bundle.project.status === "processing";
  const isRegenerating = regeneratingTargets.length > 0;
  const availableTargets = getAvailableRegenerateTargets(bundle);
  const selectedRunnableTargets = selectedTargets.filter((target) => availableTargets.includes(target));
  const reviewTargets = uniqueTargets(
    review.issues
      .map((issue) => issue.actionTarget)
      .filter((target): target is DraftRegenerateTarget => Boolean(target))
  );

  const items = [
    {
      label: "Captions",
      value: bundle.captions.length ? `${bundle.captions.length} chunks` : "Waiting",
      ready: bundle.captions.length > 0
    },
    {
      label: "Scene map",
      value: bundle.scenes.length ? `${bundle.scenes.length} scenes` : "Waiting",
      ready: bundle.scenes.length > 0
    },
    {
      label: "B-roll coverage",
      value: `${brollCoverage}%`,
      ready: brollCoverage >= 25,
      warning: bundle.scenes.length > 0 && brollCoverage < 25
    },
    {
      label: "Dead-air cuts",
      value: bundle.cuts.length ? `${bundle.cuts.length} suggestions` : "None",
      ready: true
    },
    {
      label: "Thumbnail",
      value: bundle.thumbnailUrl ? "Selected" : "Waiting",
      ready: Boolean(bundle.thumbnailUrl),
      warning: !bundle.thumbnailUrl && !isProcessing
    },
    {
      label: "Music",
      value: bundle.musicTracks.length ? `${bundle.musicTracks.length} local tracks` : "No tracks",
      ready: bundle.musicTracks.length > 0
    }
  ];

  function toggleTarget(target: DraftRegenerateTarget) {
    if (!availableTargets.includes(target)) return;
    setSelectedTargets((current) =>
      current.includes(target) ? current.filter((item) => item !== target) : [...current, target]
    );
  }

  async function regenerateSelectedTargets() {
    if (selectedRunnableTargets.length === 0) return;
    await onRegenerate(expandReviewTargets(selectedRunnableTargets, availableTargets));
    setSelectedTargets([]);
  }

  async function regenerateReviewTargets() {
    if (reviewTargets.length === 0) return;
    await onRegenerate(expandReviewTargets(reviewTargets, availableTargets));
  }

  return (
    <section className="tool-section">
      <div className="section-heading">
        <h2>Autopilot readiness</h2>
        <span>{bundle.project.status}</span>
      </div>
      <div className="checklist">
        {items.map((item) => (
          <div className="check-row" key={item.label}>
            {item.warning ? <CircleAlert size={18} /> : item.ready ? <CheckCircle2 size={18} /> : <CircleDot size={18} />}
            <span>
              <strong>{item.label}</strong>
              <small>{item.value}</small>
            </span>
          </div>
        ))}
      </div>
      {bundle.project.error_message ? <p className="form-error">{bundle.project.error_message}</p> : null}

      <div className="regenerate-panel">
        <div className="section-heading">
          <h2>Regenerate layers</h2>
          <span>{isRegenerating ? "running" : `${selectedTargets.length} selected`}</span>
        </div>
        <div className="regenerate-grid">
          {regenerateActions.map((action) => {
            const Icon = action.icon;
            const isRunning = regeneratingTargets.includes(action.target);
            const isSelected = selectedTargets.includes(action.target);
            const isAvailable = availableTargets.includes(action.target);
            return (
              <button
                className={`regen-button ${isSelected ? "is-selected" : ""}`}
                key={action.target}
                type="button"
                disabled={isRegenerating || isProcessing || !isAvailable}
                onClick={() => toggleTarget(action.target)}
                title={isAvailable ? `Regenerate ${action.label}` : `${action.label} cannot be regenerated for this draft yet`}
              >
                {isRunning ? <RefreshCw className="spin" size={15} /> : <Icon size={15} />}
                <span>{isRunning ? "Working" : action.label}</span>
              </button>
            );
          })}
        </div>
        <button
          className="tool-button regenerate-submit"
          type="button"
          disabled={selectedRunnableTargets.length === 0 || isRegenerating || isProcessing}
          onClick={regenerateSelectedTargets}
        >
          <RefreshCw className={isRegenerating ? "spin" : ""} size={14} />
          {isRegenerating ? "Updating review" : "Regenerate selected"}
        </button>
      </div>

      <div className="review-panel">
        <div className={`review-score ${isRegenerating ? "is-loading" : ""}`}>
          <div>
            <strong>{review.score}</strong>
            <span>Review score</span>
          </div>
          <div>
            <h2>AI review</h2>
            <small>{isRegenerating ? "Regenerating fixes and updating the score..." : review.summary}</small>
          </div>
          {isRegenerating ? <RefreshCw className="spin" size={18} /> : <Activity size={18} />}
        </div>

        {reviewTargets.length > 0 ? (
          <div className="review-action-panel">
            <span>
              <strong>Reviewer fixes</strong>
              <small>{reviewTargets.map(labelForTarget).join(", ")}</small>
            </span>
            <button
              className="tool-button"
              type="button"
              disabled={isRegenerating || isProcessing}
              onClick={regenerateReviewTargets}
            >
              {isRegenerating ? <RefreshCw className="spin" size={14} /> : <WandSparkles size={14} />}
              {isRegenerating ? "Updating" : "Regenerate flagged"}
            </button>
          </div>
        ) : null}

        {isRegenerating && review.issues.length === 0 ? (
          <div className="review-empty">
            <RefreshCw className="spin" size={18} />
            <span>Looking for the next set of regeneratable fixes.</span>
          </div>
        ) : review.issues.length === 0 ? (
          <div className="review-empty">
            <CheckCircle2 size={18} />
            <span>No regeneratable review fixes on this draft.</span>
          </div>
        ) : (
          <div className="review-list">
            {review.issues.map((issue) => {
              const isRunning = issue.actionTarget ? regeneratingTargets.includes(issue.actionTarget) : false;
              return (
                <div className={`review-row is-${issue.severity}`} key={issue.id}>
                  <CircleAlert size={17} />
                  <span>
                    <strong>{issue.title}</strong>
                    <small>
                      {issue.start_time !== undefined ? `${formatTime(issue.start_time)} - ` : ""}
                      {issue.detail}
                    </small>
                  </span>
                  <button
                    className="icon-button"
                    type="button"
                    title={`Regenerate ${issue.actionTarget}`}
                    disabled={isRegenerating || isProcessing}
                    onClick={() =>
                      onRegenerate(expandReviewTargets([issue.actionTarget!], availableTargets))
                    }
                  >
                    {isRunning ? <RefreshCw className="spin" size={14} /> : <WandSparkles size={14} />}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

function uniqueTargets(targets: DraftRegenerateTarget[]) {
  return regenerateActions
    .map((action) => action.target)
    .filter((target) => targets.includes(target));
}

function labelForTarget(target: DraftRegenerateTarget) {
  return regenerateActions.find((action) => action.target === target)?.label ?? target;
}

function expandReviewTargets(
  targets: DraftRegenerateTarget[],
  availableTargets: DraftRegenerateTarget[]
) {
  const expanded = new Set(targets);

  if (expanded.has("pacing") && availableTargets.includes("broll")) {
    expanded.add("broll");
  }

  return uniqueTargets([...expanded]);
}
