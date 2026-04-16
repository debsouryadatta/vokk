import type { Scene } from "@vokk/shared";
import { formatTime } from "@/lib/format";

export function SceneList({ scenes }: { scenes: Scene[] }) {
  return (
    <section className="tool-section">
      <div className="section-heading">
        <h2>Scenes</h2>
        <span>{scenes.length}</span>
      </div>
      <div className="scene-list">
        {scenes.map((scene) => (
          <article className="scene-row" key={scene.id}>
            <div className="scene-thumb">{String(scene.scene_index + 1).padStart(2, "0")}</div>
            <div>
              <strong>{scene.summary}</strong>
              <span>
                {formatTime(scene.start_time)} - {formatTime(scene.end_time)}
              </span>
              <small>{scene.broll_search_query || "No B-roll query yet"}</small>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
