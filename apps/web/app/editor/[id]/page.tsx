import Link from "next/link";
import { getProjectBundle, listProjects } from "@vokk/shared/server/db";
import { EditorShell } from "@/components/editor/EditorShell";
import { APP_BRAND } from "@/lib/brand";

export const dynamic = "force-dynamic";

export default async function EditorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const bundle = getProjectBundle(id);
  if (!bundle) return <MissingProject requestedId={id} />;

  return <EditorShell initialBundle={bundle} />;
}

function MissingProject({ requestedId }: { requestedId: string }) {
  const projects = listProjects();

  return (
    <main className="dashboard-shell">
      <section className="dashboard-main">
        <header className="dashboard-header">
          <div>
            <p className="eyebrow">Editor</p>
            <h1>Project not found</h1>
            <p className="muted-copy">
              {APP_BRAND.name} could not find a local project for <strong>{requestedId}</strong>. Open a recent project below or go back to the dashboard.
            </p>
          </div>
          <Link className="primary-action" href="/">
            Dashboard
          </Link>
        </header>

        {projects.length ? (
          <div className="project-table">
            {projects.slice(0, 5).map((project) => (
              <Link className="project-row" href={`/editor/${project.id}`} key={project.id}>
                <strong>{project.title}</strong>
                <span className={`status-pill status-${project.status}`}>{project.status}</span>
                <small>{project.id}</small>
                <span>Open</span>
              </Link>
            ))}
          </div>
        ) : null}
      </section>
    </main>
  );
}
