import { AbsoluteFill, useCurrentFrame } from "remotion";
import { DEFAULT_FPS } from "@vokk/shared/constants";
import type { Overlay } from "@vokk/shared";

export function OverlayLayer({ overlays }: { overlays: Overlay[] }) {
  const frame = useCurrentFrame();
  const time = frame / DEFAULT_FPS;

  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      {overlays
        .filter((overlay) => {
          if (overlay.type === "hook_title" && overlay.source === "ai") return false;
          return time >= overlay.start_time && time <= overlay.end_time;
        })
        .map((overlay) => {
          if (overlay.type !== "hook_title" && overlay.type !== "text") return null;

          const accent = String(overlay.style_json.accent ?? "#b6f36b");
          return (
            <div
              key={overlay.id}
              style={{
                position: "absolute",
                left: `${overlay.position_x}%`,
                top: `${overlay.position_y}%`,
                transform: `translate(-50%, -50%) scale(${overlay.scale}) rotate(${overlay.rotation}deg)`,
                width: "78%",
                textAlign: "center",
                fontFamily: "Space Grotesk, Inter, sans-serif",
                fontSize: 62,
                lineHeight: 0.92,
                fontWeight: 900,
                color: String(overlay.style_json.color ?? "#fbf7ee"),
                textShadow: `0 8px 26px ${String(overlay.style_json.shadow ?? "rgba(0,0,0,0.42)")}`
              }}
            >
              <span style={{ color: accent }}>{overlay.text?.split(" ")[0]}</span>{" "}
              {overlay.text?.split(" ").slice(1).join(" ")}
            </div>
          );
        })}
    </AbsoluteFill>
  );
}
