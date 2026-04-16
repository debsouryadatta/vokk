import type { CSSProperties } from "react";
import type { Scene } from "@vokk/shared";
import { SCENE_TRANSITIONS, SCENE_VISUAL_FILTERS } from "@vokk/shared/constants";
import { formatTime } from "@/lib/format";

type SceneEffectsPatch = Partial<Pick<Scene, "visual_filter" | "transition_in">>;

export function SceneList({
  scenes,
  onUpdateSceneEffects
}: {
  scenes: Scene[];
  onUpdateSceneEffects: (sceneId: string, patch: SceneEffectsPatch) => void;
}) {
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
              <div className="scene-effect-row">
                <label>
                  <span>Look</span>
                  <select
                    value={scene.visual_filter}
                    onChange={(event) =>
                      onUpdateSceneEffects(scene.id, {
                        visual_filter: event.target.value as Scene["visual_filter"]
                      })
                    }
                    style={effectSelectStyle(getFilterColor(scene.visual_filter))}
                  >
                    {SCENE_VISUAL_FILTERS.map((filter) => (
                      <option key={filter.id} value={filter.id}>
                        {filter.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  <span>In</span>
                  <select
                    value={scene.transition_in}
                    disabled={scene.scene_index === 0}
                    onChange={(event) =>
                      onUpdateSceneEffects(scene.id, {
                        transition_in: event.target.value as Scene["transition_in"]
                      })
                    }
                    style={effectSelectStyle(getTransitionColor(scene.transition_in))}
                    title={scene.scene_index === 0 ? "The first scene starts cleanly." : "Boundary transition before this scene."}
                  >
                    {SCENE_TRANSITIONS.map((transition) => (
                      <option key={transition.id} value={transition.id}>
                        {transition.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

function getFilterColor(filterId: Scene["visual_filter"]) {
  return SCENE_VISUAL_FILTERS.find((filter) => filter.id === filterId)?.accentColor ?? "#a8a296";
}

function getTransitionColor(transitionId: Scene["transition_in"]) {
  return SCENE_TRANSITIONS.find((transition) => transition.id === transitionId)?.accentColor ?? "#a8a296";
}

function effectSelectStyle(color: string): CSSProperties {
  return { "--effect-color": color } as CSSProperties;
}
