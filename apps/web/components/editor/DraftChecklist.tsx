import { CheckCircle2, CircleAlert, CircleDot } from "lucide-react";
import type { ProjectBundle } from "@vokk/shared";

export function DraftChecklist({ bundle }: { bundle: ProjectBundle }) {
  const brollCoverage =
    bundle.scenes.length === 0
      ? 0
      : Math.round((bundle.scenes.filter((scene) => scene.broll_asset_path).length / bundle.scenes.length) * 100);

  const items = [
    {
      label: "Captions",
      value: bundle.captions.length ? `${bundle.captions.length} chunks` : "Waiting",
      ready: bundle.captions.length > 0
    },
    {
      label: "Hook",
      value: bundle.overlays.find((overlay) => overlay.type === "hook_title")?.text ?? "Waiting",
      ready: bundle.overlays.some((overlay) => overlay.type === "hook_title")
    },
    {
      label: "Scenes",
      value: bundle.scenes.length ? `${bundle.scenes.length} scenes` : "Waiting",
      ready: bundle.scenes.length > 0
    },
    {
      label: "B-roll coverage",
      value: `${brollCoverage}%`,
      ready: brollCoverage >= 40,
      warning: bundle.scenes.length > 0 && brollCoverage < 40
    },
    {
      label: "Silence cuts",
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
        <h2>Draft readiness</h2>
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
