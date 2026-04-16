import { CheckCircle2, CircleAlert, CircleDot } from "lucide-react";
import type { ProjectBundle } from "@vokk/shared";

export function DraftChecklist({ bundle }: { bundle: ProjectBundle }) {
  const brollCoverage = getBrollCoverage(bundle);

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
      label: "Music",
      value: bundle.musicTracks.length ? `${bundle.musicTracks.length} local tracks` : "No tracks",
      ready: bundle.musicTracks.length > 0
    }
  ];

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
    </section>
  );
}

function getBrollCoverage(bundle: ProjectBundle) {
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
