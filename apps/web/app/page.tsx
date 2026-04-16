import Link from "next/link";
import { listProjects } from "@vokk/shared/server/db";
import { formatDuration } from "@/lib/format";

export const dynamic = "force-dynamic";

export default function DashboardPage() {
  const projects = listProjects();

  return (
    <main className="dashboard-shell">
      <section className="dashboard-main">
        <div className="dashboard-header">
          <div>
            <p className="eyebrow">VOKK</p>
            <h1>Local short-form editor</h1>
          </div>
          <Link className="primary-action" href="/new">
            Create New Short
          </Link>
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
              <h2>No shorts yet</h2>
              <p>Create a project, upload a talking-head clip, and VOKK will assemble the first editable draft.</p>
              <Link className="secondary-action" href="/new">
                Start first draft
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
                <span>{project.auto_edit_preset.replaceAll("_", " ")}</span>
                <span>{formatDuration(project.duration_seconds)}</span>
              </Link>
            ))
          )}
        </div>
      </section>
    </main>
  );
}
