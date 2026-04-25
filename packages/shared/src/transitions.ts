import type { Scene, SceneTransition } from "./types";

export type VisualTransitionBoundary = {
  scene: Scene;
  transition: SceneTransition;
  time: number;
  anchor: "scene" | "broll";
};

export function getBoundaryTransition(scenes: readonly Scene[], index: number): SceneTransition {
  const scene = scenes[index];
  if (!scene || scene.scene_index === 0) return "cut";
  if (scene.transition_in !== "cut") return scene.transition_in;
  return scenes[index - 1]?.transition_out ?? "cut";
}

export function getVisualTransitionBoundaries(scenes: readonly Scene[]): VisualTransitionBoundary[] {
  const orderedScenes = [...scenes].sort((a, b) => a.scene_index - b.scene_index);

  return orderedScenes.flatMap((scene, index) => {
    const transition = getBoundaryTransition(orderedScenes, index);
    if (scene.scene_index === 0 || transition === "cut") return [];

    const anchor = hasBrollAsset(scene) ? "broll" : "scene";
    return [
      {
        scene,
        transition,
        time: scene.start_time,
        anchor
      }
    ];
  });
}

function hasBrollAsset(scene: Scene) {
  return Boolean(
    (scene.broll_asset_path || scene.broll_asset_url) &&
      scene.broll_asset_type &&
      scene.broll_asset_type !== "none"
  );
}
