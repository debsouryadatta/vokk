import { AbsoluteFill, interpolate } from "remotion";
import type { CSSProperties } from "react";
import type { Scene, SceneTransition, SceneVisualFilter } from "@vokk/shared";
import { SCENE_TRANSITIONS, SCENE_VISUAL_FILTERS } from "@vokk/shared/constants";

const TRANSITION_DURATION_SECONDS = 0.58;

type ActiveTransition = {
  scene: Scene;
  transition: SceneTransition;
  progress: number;
  intensity: number;
};

export function getActiveScene(scenes: Scene[], time: number) {
  return scenes.find((scene) => time >= scene.start_time && time < scene.end_time) ?? null;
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

  return null;
}

export function getVisualFilter(filterId: SceneVisualFilter) {
  return SCENE_VISUAL_FILTERS.find((filter) => filter.id === filterId) ?? SCENE_VISUAL_FILTERS[0];
}

export function getTransition(transitionId: SceneTransition) {
  return SCENE_TRANSITIONS.find((transition) => transition.id === transitionId) ?? SCENE_TRANSITIONS[0];
}

function getActiveTransition(scenes: Scene[], time: number): ActiveTransition | null {
  for (const scene of scenes) {
    if (scene.scene_index === 0 || scene.transition_in === "cut") continue;

    const start = scene.start_time - TRANSITION_DURATION_SECONDS / 2;
    const end = scene.start_time + TRANSITION_DURATION_SECONDS / 2;
    if (time < start || time > end) continue;

    const progress = interpolate(time, [start, end], [0, 1], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp"
    });

    return {
      scene,
      transition: scene.transition_in,
      progress,
      intensity: Math.sin(progress * Math.PI)
    };
  }

  return null;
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

  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <AbsoluteFill
        style={{
          background:
            "linear-gradient(90deg, rgba(0,0,0,0.82), rgba(249,115,82,0.88) 42%, rgba(255,209,102,0.86) 54%, transparent 72%), radial-gradient(circle at 45% 52%, rgba(255,255,255,0.72), transparent 24%)",
          clipPath: `inset(0 ${clipRight}% 0 0)`,
          filter: "blur(4px)",
          mixBlendMode: "screen",
          opacity: 0.95
        }}
      />
      <Flash style={{ background: "rgba(249,115,82,0.18)", opacity: transition.intensity }} />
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
