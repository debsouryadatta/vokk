import Link from "next/link";
import { listProjects } from "@vokk/shared/server/db";
import { AUTO_EDIT_PRESETS } from "@vokk/shared/constants";
import { formatDuration } from "@/lib/format";
import { APP_BRAND, AUTOPILOT_STEPS } from "@/lib/brand";

export const dynamic = "force-dynamic";

export default function DashboardPage() {
  const projects = listProjects();

  return (
    <main className="dashboard-shell">
      <section className="dashboard-main">
        <div className="dashboard-header">
          <div>
            <p className="eyebrow">{APP_BRAND.eyebrow}</p>
            <h1>{APP_BRAND.name}</h1>
            <p className="hero-tagline">{APP_BRAND.tagline}</p>
            <p className="hero-subcopy">{APP_BRAND.description}</p>
          </div>
          <Link className="primary-action" href="/new">
            {APP_BRAND.cta}
          </Link>
        </div>

        <div className="autopilot-strip" aria-label="VOKK workflow">
          {AUTOPILOT_STEPS.map((step, index) => (
            <div className="autopilot-step" key={step}>
              <span>{String(index + 1).padStart(2, "0")}</span>
              <strong>{step}</strong>
            </div>
          ))}
        </div>

        <div className="project-table" aria-label="Projects">
          <div className="project-row project-row-head">
            <span>Project</span>
            <span>Status</span>
            <span>Preset</span>
            <span>Length</span>
          </div>
          {projects.length === 0 ? (
            <div className="empty-state">
              <h2>No autopilot edits yet</h2>
              <p>Upload a talking-head clip, pick the edit style, and VOKK will assemble the first editable draft for you.</p>
              <Link className="secondary-action" href="/new">
                Build first cut
              </Link>
            </div>
          ) : (
            projects.map((project) => (
              <Link className="project-row" href={`/editor/${project.id}`} key={project.id}>
                <span>
                  <strong>{project.title}</strong>
                  <small>{new Date(`${project.created_at}Z`).toLocaleString()}</small>
                </span>
                <span className={`status-pill status-${project.status}`}>{project.status}</span>
                <span>{AUTO_EDIT_PRESETS.find((preset) => preset.id === project.auto_edit_preset)?.name ?? project.auto_edit_preset.replaceAll("_", " ")}</span>
                <span>{formatDuration(project.duration_seconds)}</span>
              </Link>
            ))
          )}
        </div>
      </section>
    </main>
  );
}
