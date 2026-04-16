import Link from "next/link";
import { redirect } from "next/navigation";
import type { Project } from "@vokk/shared";
import { getProjectBundle, listProjects } from "@vokk/shared/server/db";
import { EditorShell } from "@/components/editor/EditorShell";
import { APP_BRAND } from "@/lib/brand";

export const dynamic = "force-dynamic";

export default async function EditorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const bundle = getProjectBundle(id);
  if (!bundle) {
    const recoveredProject = findRecoverableProject(id, listProjects());
    if (recoveredProject) redirect(`/editor/${recoveredProject.id}`);
    return <MissingProject requestedId={id} />;
  }

  return <EditorShell initialBundle={bundle} />;
}

function findRecoverableProject(requestedId: string, projects: Project[]) {
  const normalizedRequestedId = normalizeProjectId(requestedId);
  if (normalizedRequestedId.length < 24) return null;

  const matches = projects.filter((project) => {
    const normalizedProjectId = normalizeProjectId(project.id);
    if (Math.abs(normalizedProjectId.length - normalizedRequestedId.length) > 3) return false;
    return editDistanceWithin(normalizedRequestedId, normalizedProjectId, 3);
  });

  return matches.length === 1 ? matches[0] : null;
}

function normalizeProjectId(value: string) {
  return value.toLowerCase().replace(/[^a-f0-9]/g, "");
}

function editDistanceWithin(left: string, right: string, maxDistance: number) {
  let previous = Array.from({ length: right.length + 1 }, (_, index) => index);

  for (let leftIndex = 1; leftIndex <= left.length; leftIndex += 1) {
    const current = [leftIndex];
    let rowMin = current[0];

    for (let rightIndex = 1; rightIndex <= right.length; rightIndex += 1) {
      const cost = left[leftIndex - 1] === right[rightIndex - 1] ? 0 : 1;
      const distance = Math.min(
        previous[rightIndex] + 1,
        current[rightIndex - 1] + 1,
        previous[rightIndex - 1] + cost
      );
      current[rightIndex] = distance;
      rowMin = Math.min(rowMin, distance);
    }

    if (rowMin > maxDistance) return false;
    previous = current;
  }

  return previous[right.length] <= maxDistance;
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
