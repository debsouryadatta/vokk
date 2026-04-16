import { AbsoluteFill, interpolate } from "remotion";
import type { CSSProperties } from "react";
import type { Scene, SceneTransition, SceneVisualFilter } from "@vokk/shared";
import { SCENE_TRANSITIONS, SCENE_VISUAL_FILTERS } from "@vokk/shared/constants";

const TRANSITION_DURATION_SECONDS = 0.58;
const SCENE_TIME_EPSILON_SECONDS = 1 / 120;

type ActiveTransition = {
  scene: Scene;
  transition: SceneTransition;
  progress: number;
  intensity: number;
};

export function getActiveScene(scenes: Scene[], time: number) {
  if (scenes.length === 0) return null;

  const orderedScenes = [...scenes].sort((a, b) => a.scene_index - b.scene_index);
  const firstScene = orderedScenes[0];
  const lastScene = orderedScenes[orderedScenes.length - 1];
  if (!firstScene || !lastScene) return null;

  if (time <= firstScene.start_time + SCENE_TIME_EPSILON_SECONDS) return firstScene;
  if (time >= lastScene.end_time - SCENE_TIME_EPSILON_SECONDS) return lastScene;

  const exactScene = orderedScenes.find(
    (scene) => time >= scene.start_time - SCENE_TIME_EPSILON_SECONDS && time < scene.end_time + SCENE_TIME_EPSILON_SECONDS
  );
  if (exactScene) return exactScene;

  const nextScene = orderedScenes.find((scene) => time < scene.start_time);
  if (!nextScene) return lastScene;

  const nextIndex = orderedScenes.indexOf(nextScene);
  return orderedScenes[Math.max(0, nextIndex - 1)] ?? nextScene;
}

export function getSceneVideoFilter(scenes: Scene[], time: number) {
  const activeScene = getActiveScene(scenes, time);
  return getVisualFilter(activeScene?.visual_filter ?? "none").cssFilter;
}

export function SceneFilterOverlay({ scenes, time }: { scenes: Scene[]; time: number }) {
  const filter = getActiveScene(scenes, time)?.visual_filter ?? "none";

  if (filter === "none" || filter === "clean_pop") {
    return filter === "clean_pop" ? <CleanPopOverlay /> : null;
  }

  if (filter === "cinematic_warm") return <CinematicWarmOverlay />;
  if (filter === "teal_orange") return <TealOrangeOverlay />;
  if (filter === "soft_glow") return <SoftGlowOverlay />;
  if (filter === "mono_noir") return <MonoNoirOverlay />;
  if (filter === "vhs") return <VhsOverlay time={time} />;

  return null;
}

export function SceneTransitionOverlay({ scenes, time }: { scenes: Scene[]; time: number }) {
  const activeTransition = getActiveTransition(scenes, time);
  if (!activeTransition) return null;

  if (activeTransition.transition === "fade") return <FadeTransition transition={activeTransition} />;
  if (activeTransition.transition === "slide") return <SlideTransition transition={activeTransition} />;
  if (activeTransition.transition === "scale_pop") return <ScalePopTransition transition={activeTransition} />;
  if (activeTransition.transition === "glow") return <GlowTransition transition={activeTransition} />;
  if (activeTransition.transition === "burn") return <BurnTransition transition={activeTransition} />;
  if (activeTransition.transition === "glitch") return <GlitchTransition transition={activeTransition} time={time} />;
  if (activeTransition.transition === "whip") return <WhipTransition transition={activeTransition} />;
  if (activeTransition.transition === "zoom_blur") return <ZoomBlurTransition transition={activeTransition} />;
  if (activeTransition.transition === "snap_zoom") return <SnapZoomTransition transition={activeTransition} />;
  if (activeTransition.transition === "motion_blur") return <MotionBlurTransition transition={activeTransition} />;
  if (activeTransition.transition === "speed_ramp") return <SpeedRampTransition transition={activeTransition} />;
  if (activeTransition.transition === "light_leak") return <LightLeakTransition transition={activeTransition} />;
  if (activeTransition.transition === "rgb_split") return <RgbSplitTransition transition={activeTransition} time={time} />;
  if (activeTransition.transition === "datamosh") return <DatamoshTransition transition={activeTransition} time={time} />;
  if (activeTransition.transition === "liquid_warp") return <LiquidWarpTransition transition={activeTransition} />;
  if (activeTransition.transition === "shutter") return <ShutterTransition transition={activeTransition} />;

  return null;
}

export function getVisualFilter(filterId: SceneVisualFilter) {
  return SCENE_VISUAL_FILTERS.find((filter) => filter.id === filterId) ?? SCENE_VISUAL_FILTERS[0];
}

export function getTransition(transitionId: SceneTransition) {
  return SCENE_TRANSITIONS.find((transition) => transition.id === transitionId) ?? SCENE_TRANSITIONS[0];
}

function getActiveTransition(scenes: Scene[], time: number): ActiveTransition | null {
  for (let index = 0; index < scenes.length; index += 1) {
    const scene = scenes[index];
    const transition = getBoundaryTransition(scenes, index);
    if (!scene || scene.scene_index === 0 || transition === "cut") continue;

    const start = scene.start_time - TRANSITION_DURATION_SECONDS / 2;
    const end = scene.start_time + TRANSITION_DURATION_SECONDS / 2;
    if (time < start || time > end) continue;

    const progress = interpolate(time, [start, end], [0, 1], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp"
    });

    return {
      scene,
      transition,
      progress,
      intensity: Math.sin(progress * Math.PI)
    };
  }

  return null;
}

function getBoundaryTransition(scenes: Scene[], index: number): SceneTransition {
  const scene = scenes[index];
  if (!scene || scene.scene_index === 0) return "cut";
  if (scene.transition_in !== "cut") return scene.transition_in;
  return scenes[index - 1]?.transition_out ?? "cut";
}

function CleanPopOverlay() {
  return (
    <AbsoluteFill
      style={{
        pointerEvents: "none",
        background:
          "radial-gradient(circle at 50% 18%, rgba(255,255,255,0.1), transparent 34%), radial-gradient(circle at 50% 92%, rgba(0,0,0,0.28), transparent 42%)",
        mixBlendMode: "soft-light",
        opacity: 0.68
      }}
    />
  );
}

function CinematicWarmOverlay() {
  return (
    <AbsoluteFill
      style={{
        pointerEvents: "none",
        background:
          "linear-gradient(180deg, rgba(246,177,93,0.16), transparent 40%, rgba(31,18,8,0.2))",
        mixBlendMode: "soft-light"
      }}
    />
  );
}

function TealOrangeOverlay() {
  return (
    <AbsoluteFill
      style={{
        pointerEvents: "none",
        background:
          "radial-gradient(circle at 14% 12%, rgba(125,211,199,0.2), transparent 34%), radial-gradient(circle at 88% 86%, rgba(249,115,82,0.2), transparent 38%), linear-gradient(180deg, rgba(0,0,0,0.08), rgba(0,0,0,0.22))",
        mixBlendMode: "overlay",
        opacity: 0.72
      }}
    />
  );
}

function SoftGlowOverlay() {
  return (
    <AbsoluteFill
      style={{
        pointerEvents: "none",
        background:
          "radial-gradient(circle at 50% 40%, rgba(217,255,140,0.18), transparent 34%), radial-gradient(circle at 50% 50%, transparent 50%, rgba(0,0,0,0.24))",
        boxShadow: "inset 0 0 160px rgba(217,255,140,0.18)",
        mixBlendMode: "screen"
      }}
    />
  );
}

function MonoNoirOverlay() {
  return (
    <AbsoluteFill
      style={{
        pointerEvents: "none",
        background:
          "radial-gradient(circle at 50% 38%, transparent 42%, rgba(0,0,0,0.42)), linear-gradient(180deg, rgba(255,255,255,0.04), rgba(0,0,0,0.24))",
        mixBlendMode: "multiply",
        opacity: 0.78
      }}
    />
  );
}

function VhsOverlay({ time }: { time: number }) {
  const jitter = Math.sin(time * 46) * 1.5;

  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <AbsoluteFill
        style={{
          background:
            "repeating-linear-gradient(180deg, rgba(255,255,255,0.11) 0 1px, transparent 1px 5px)",
          mixBlendMode: "overlay",
          opacity: 0.34,
          transform: `translateY(${jitter}px)`
        }}
      />
      <AbsoluteFill
        style={{
          background:
            "linear-gradient(90deg, rgba(125,211,199,0.16), transparent 18%, transparent 82%, rgba(249,115,82,0.16))",
          mixBlendMode: "screen",
          opacity: 0.5
        }}
      />
    </AbsoluteFill>
  );
}

function FadeTransition({ transition }: { transition: ActiveTransition }) {
  return <Flash style={{ background: "#050505", opacity: transition.intensity * 0.64 }} />;
}

function GlowTransition({ transition }: { transition: ActiveTransition }) {
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <Flash
        style={{
          background:
            "radial-gradient(circle at 50% 50%, rgba(255,255,255,0.78), rgba(217,255,140,0.38) 28%, transparent 62%)",
          mixBlendMode: "screen",
          opacity: transition.intensity
        }}
      />
    </AbsoluteFill>
  );
}

function BurnTransition({ transition }: { transition: ActiveTransition }) {
  const sweep = transition.progress < 0.5 ? transition.progress * 2 : (1 - transition.progress) * 2;
  const clipRight = 100 - sweep * 100;
  const emberX = interpolate(transition.progress, [0, 1], [-30, 130], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp"
  });

  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <AbsoluteFill
        style={{
          background:
            "linear-gradient(100deg, transparent, rgba(90,20,0,0.68) 16%, rgba(249,80,24,0.84) 34%, rgba(255,209,102,0.92) 48%, rgba(255,255,255,0.5) 56%, rgba(250,74,20,0.62) 66%, transparent 84%)",
          clipPath: `inset(0 ${clipRight}% 0 0)`,
          filter: "blur(10px) saturate(1.5)",
          mixBlendMode: "screen",
          opacity: 0.98
        }}
      />
      <AbsoluteFill
        style={{
          background:
            "repeating-linear-gradient(90deg, transparent 0 14px, rgba(255,190,80,0.34) 14px 18px, transparent 18px 36px), repeating-linear-gradient(180deg, transparent 0 18px, rgba(255,84,28,0.22) 18px 21px, transparent 21px 42px)",
          filter: "blur(2px)",
          mixBlendMode: "screen",
          opacity: transition.intensity * 0.74,
          transform: `translateX(${emberX - 50}%) skewX(-12deg) scale(1.2)`
        }}
      />
      <Flash
        style={{
          background:
            "radial-gradient(circle at 50% 50%, rgba(255,255,255,0.32), rgba(255,180,74,0.24) 26%, rgba(81,19,0,0.34) 70%)",
          mixBlendMode: "screen",
          opacity: transition.intensity
        }}
      />
    </AbsoluteFill>
  );
}

function GlitchTransition({ transition, time }: { transition: ActiveTransition; time: number }) {
  const shift = Math.sin(time * 120) * 22 * transition.intensity;
  const bars = [12, 24, 39, 55, 72, 84];

  return (
    <AbsoluteFill style={{ pointerEvents: "none", opacity: Math.min(1, transition.intensity * 1.2) }}>
      <AbsoluteFill
        style={{
          background: "rgba(255,107,203,0.16)",
          mixBlendMode: "screen",
          transform: `translateX(${shift}px)`
        }}
      />
      <AbsoluteFill
        style={{
          background: "rgba(125,211,199,0.14)",
          mixBlendMode: "screen",
          transform: `translateX(${-shift}px)`
        }}
      />
      {bars.map((top, index) => (
        <div
          key={top}
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            top: `${top}%`,
            height: `${index % 2 === 0 ? 5 : 8}%`,
            background: index % 2 === 0 ? "rgba(255,255,255,0.3)" : "rgba(0,0,0,0.48)",
            mixBlendMode: "screen",
            transform: `translateX(${(index % 2 === 0 ? 1 : -1) * shift * (index + 1) * 0.18}px)`
          }}
        />
      ))}
    </AbsoluteFill>
  );
}

function WhipTransition({ transition }: { transition: ActiveTransition }) {
  const travel = interpolate(transition.progress, [0, 1], [-120, 120]);

  return (
    <AbsoluteFill style={{ pointerEvents: "none", overflow: "hidden" }}>
      <AbsoluteFill
        style={{
          background:
            "linear-gradient(90deg, transparent, rgba(255,255,255,0.44), rgba(125,211,199,0.28), transparent)",
          filter: "blur(10px)",
          mixBlendMode: "screen",
          opacity: transition.intensity,
          transform: `translateX(${travel}%) skewX(-16deg) scaleX(1.4)`
        }}
      />
      <Flash style={{ background: "rgba(255,255,255,0.1)", opacity: transition.intensity }} />
    </AbsoluteFill>
  );
}

function ZoomBlurTransition({ transition }: { transition: ActiveTransition }) {
  const scale = 1 + transition.intensity * 0.42;

  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <AbsoluteFill
        style={{
          border: "38px solid rgba(255,255,255,0.16)",
          borderRadius: "999px",
          filter: "blur(14px)",
          inset: "18%",
          mixBlendMode: "screen",
          opacity: transition.intensity,
          transform: `scale(${scale})`
        }}
      />
      <Flash
        style={{
          background:
            "radial-gradient(circle at 50% 50%, rgba(255,255,255,0.36), transparent 42%), radial-gradient(circle at 50% 50%, transparent 24%, rgba(182,243,107,0.16) 68%, transparent 72%)",
          mixBlendMode: "screen",
          opacity: transition.intensity
        }}
      />
    </AbsoluteFill>
  );
}

function SnapZoomTransition({ transition }: { transition: ActiveTransition }) {
  const ringScale = interpolate(transition.progress, [0, 0.5, 1], [0.42, 1.22, 1.82], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp"
  });

  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <AbsoluteFill
        style={{
          inset: "16%",
          border: "32px solid rgba(255,255,255,0.24)",
          borderRadius: "999px",
          filter: "blur(9px)",
          mixBlendMode: "screen",
          opacity: transition.intensity,
          transform: `scale(${ringScale})`
        }}
      />
      <Flash style={{ background: "rgba(255,255,255,0.22)", opacity: transition.intensity * 0.9 }} />
    </AbsoluteFill>
  );
}

function MotionBlurTransition({ transition }: { transition: ActiveTransition }) {
  const x = interpolate(transition.progress, [0, 1], [-130, 130]);
  const skew = transition.progress < 0.5 ? -18 : 18;

  return (
    <AbsoluteFill style={{ pointerEvents: "none", overflow: "hidden" }}>
      <AbsoluteFill
        style={{
          background:
            "linear-gradient(90deg, transparent, rgba(244,240,232,0.18) 22%, rgba(125,211,199,0.42) 50%, rgba(244,240,232,0.18) 78%, transparent)",
          filter: "blur(18px)",
          mixBlendMode: "screen",
          opacity: transition.intensity,
          transform: `translateX(${x}%) skewX(${skew}deg) scaleX(1.55)`
        }}
      />
      <Flash style={{ background: "rgba(0,0,0,0.2)", opacity: transition.intensity * 0.34 }} />
    </AbsoluteFill>
  );
}

function SpeedRampTransition({ transition }: { transition: ActiveTransition }) {
  const x = interpolate(transition.progress, [0, 1], [-150, 150]);
  const tunnelScale = interpolate(transition.progress, [0, 0.5, 1], [0.7, 1.28, 1.8], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp"
  });

  return (
    <AbsoluteFill style={{ pointerEvents: "none", overflow: "hidden" }}>
      <AbsoluteFill
        style={{
          background:
            "repeating-linear-gradient(90deg, transparent 0 24px, rgba(255,255,255,0.26) 24px 27px, transparent 27px 52px)",
          filter: "blur(7px)",
          mixBlendMode: "screen",
          opacity: transition.intensity * 0.9,
          transform: `translateX(${x}%) skewX(-22deg) scaleX(1.9)`
        }}
      />
      <AbsoluteFill
        style={{
          inset: "18%",
          border: "28px solid rgba(56,189,248,0.32)",
          borderRadius: "999px",
          filter: "blur(10px)",
          mixBlendMode: "screen",
          opacity: transition.intensity,
          transform: `scale(${tunnelScale})`
        }}
      />
      <Flash style={{ background: "rgba(255,255,255,0.2)", opacity: transition.intensity * 0.7 }} />
    </AbsoluteFill>
  );
}

function LightLeakTransition({ transition }: { transition: ActiveTransition }) {
  const x = interpolate(transition.progress, [0, 1], [-45, 45]);

  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <AbsoluteFill
        style={{
          background:
            "radial-gradient(circle at 18% 42%, rgba(255,209,102,0.78), transparent 24%), radial-gradient(circle at 64% 18%, rgba(249,115,82,0.46), transparent 32%), linear-gradient(90deg, rgba(255,255,255,0.18), transparent 60%)",
          filter: "blur(18px)",
          mixBlendMode: "screen",
          opacity: transition.intensity * 0.95,
          transform: `translateX(${x}%) scale(1.08)`
        }}
      />
    </AbsoluteFill>
  );
}

function RgbSplitTransition({ transition, time }: { transition: ActiveTransition; time: number }) {
  const shift = Math.sin(time * 90) * 18 * transition.intensity;

  return (
    <AbsoluteFill style={{ pointerEvents: "none", opacity: Math.min(1, transition.intensity * 1.2) }}>
      <AbsoluteFill
        style={{
          background: "rgba(255,43,118,0.2)",
          mixBlendMode: "screen",
          transform: `translateX(${shift}px)`
        }}
      />
      <AbsoluteFill
        style={{
          background: "rgba(0,229,255,0.18)",
          mixBlendMode: "screen",
          transform: `translateX(${-shift}px)`
        }}
      />
      <Flash style={{ background: "rgba(255,255,255,0.08)", opacity: transition.intensity }} />
    </AbsoluteFill>
  );
}

function DatamoshTransition({ transition, time }: { transition: ActiveTransition; time: number }) {
  const baseShift = Math.sin(time * 80) * 28 * transition.intensity;
  const bars = [4, 13, 23, 34, 48, 61, 76, 88];

  return (
    <AbsoluteFill style={{ pointerEvents: "none", overflow: "hidden", opacity: Math.min(1, transition.intensity * 1.28) }}>
      <Flash
        style={{
          background:
            "linear-gradient(90deg, rgba(167,139,250,0.18), transparent 36%, rgba(34,211,238,0.18))",
          mixBlendMode: "screen",
          opacity: 0.9
        }}
      />
      {bars.map((top, index) => (
        <div
          key={top}
          style={{
            position: "absolute",
            left: "-12%",
            right: "-12%",
            top: `${top}%`,
            height: `${index % 3 === 0 ? 9 : 5}%`,
            background:
              index % 2 === 0
                ? "linear-gradient(90deg, rgba(34,211,238,0.34), rgba(255,255,255,0.16), transparent)"
                : "linear-gradient(90deg, transparent, rgba(255,43,118,0.28), rgba(167,139,250,0.28))",
            filter: "blur(1px)",
            mixBlendMode: "screen",
            transform: `translateX(${baseShift * (index % 2 === 0 ? 1 : -1) * (0.6 + index * 0.12)}px)`
          }}
        />
      ))}
      <AbsoluteFill
        style={{
          background:
            "repeating-linear-gradient(180deg, rgba(255,255,255,0.12) 0 1px, transparent 1px 7px)",
          mixBlendMode: "overlay",
          opacity: transition.intensity * 0.32
        }}
      />
    </AbsoluteFill>
  );
}

function LiquidWarpTransition({ transition }: { transition: ActiveTransition }) {
  const scale = interpolate(transition.progress, [0, 0.5, 1], [0.35, 1.1, 1.9], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp"
  });
  const rotate = interpolate(transition.progress, [0, 1], [-24, 28]);

  return (
    <AbsoluteFill style={{ pointerEvents: "none", overflow: "hidden" }}>
      <AbsoluteFill
        style={{
          inset: "8%",
          borderRadius: "44% 56% 48% 52%",
          background:
            "radial-gradient(circle at 52% 50%, rgba(255,255,255,0.42), rgba(34,211,238,0.38) 24%, rgba(167,139,250,0.26) 48%, transparent 70%)",
          filter: "blur(12px)",
          mixBlendMode: "screen",
          opacity: transition.intensity,
          transform: `scale(${scale}) rotate(${rotate}deg)`
        }}
      />
      <AbsoluteFill
        style={{
          background:
            "radial-gradient(circle at 50% 50%, transparent 24%, rgba(34,211,238,0.18) 35%, transparent 47%, rgba(167,139,250,0.16) 58%, transparent 70%)",
          mixBlendMode: "screen",
          opacity: transition.intensity * 0.86,
          transform: `scale(${0.85 + transition.intensity * 0.38})`
        }}
      />
    </AbsoluteFill>
  );
}

function ShutterTransition({ transition }: { transition: ActiveTransition }) {
  const cover = transition.progress < 0.5 ? transition.progress * 2 : (1 - transition.progress) * 2;

  return (
    <AbsoluteFill style={{ pointerEvents: "none", overflow: "hidden" }}>
      <AbsoluteFill
        style={{
          top: 0,
          bottom: "auto",
          height: `${cover * 50}%`,
          background: "rgba(0,0,0,0.82)"
        }}
      />
      <AbsoluteFill
        style={{
          top: "auto",
          bottom: 0,
          height: `${cover * 50}%`,
          background: "rgba(0,0,0,0.82)"
        }}
      />
      <Flash style={{ background: "rgba(255,255,255,0.12)", opacity: transition.intensity * 0.7 }} />
    </AbsoluteFill>
  );
}

function SlideTransition({ transition }: { transition: ActiveTransition }) {
  const x = interpolate(transition.progress, [0, 1], [-100, 100]);

  return (
    <AbsoluteFill style={{ pointerEvents: "none", overflow: "hidden" }}>
      <AbsoluteFill
        style={{
          background:
            "linear-gradient(90deg, transparent, rgba(12,12,11,0.88) 34%, rgba(125,211,199,0.28) 50%, rgba(12,12,11,0.88) 66%, transparent)",
          opacity: 0.9,
          transform: `translateX(${x}%)`
        }}
      />
    </AbsoluteFill>
  );
}

function ScalePopTransition({ transition }: { transition: ActiveTransition }) {
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <AbsoluteFill
        style={{
          border: "24px solid rgba(182,243,107,0.38)",
          borderRadius: "999px",
          inset: "24%",
          opacity: transition.intensity,
          transform: `scale(${0.62 + transition.progress * 1.2})`,
          filter: "blur(2px)"
        }}
      />
      <Flash style={{ background: "rgba(255,255,255,0.18)", opacity: transition.intensity * 0.72 }} />
    </AbsoluteFill>
  );
}

function Flash({ style }: { style: CSSProperties }) {
  return <AbsoluteFill style={{ pointerEvents: "none", ...style }} />;
}
