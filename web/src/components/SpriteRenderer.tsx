import React from "react";

export interface SpriteFrame {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface AtlasData {
  width: number;
  height: number;
  animations: Record<string, SpriteFrame[]>;
}

interface SpriteProps {
  atlas: AtlasData;
  anim: string;
  frameIndex: number;
  xPct: number;
  yPct: number;
  scale?: number;
  flipX?: boolean;
  zIndex?: number;
  opacity?: number;
  className?: string;
}

// Stage reference dimensions (2336 x 1752)
const STAGE_W = 2336;
const STAGE_H = 1752;

export const Sprite: React.FC<SpriteProps> = ({
  atlas,
  anim,
  frameIndex,
  xPct,
  yPct,
  scale = 1.15,
  flipX = false,
  zIndex,
  opacity = 1,
  className = "",
}) => {
  const frames = atlas.animations[anim];
  if (!frames || frames.length === 0) return null;
  const f = frames[frameIndex % frames.length];

  const widthPct = ((f.w * scale) / STAGE_W) * 100;
  const heightPct = ((f.h * scale) / STAGE_H) * 100;

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute ${className}`}
      style={{
        left: `${xPct}%`,
        top: `${yPct}%`,
        width: `${widthPct}%`,
        height: `${heightPct}%`,
        zIndex: zIndex ?? Math.round(yPct * 10),
        opacity,
        transform: `translate(-50%, -100%) ${flipX ? "scaleX(-1)" : ""}`,
      }}
    >
      {/* Ground shadow */}
      <div
        className="absolute bottom-0 left-1/2 h-[8%] w-[65%] -translate-x-1/2 rounded-full bg-black/35"
      />
      {/* Cropped crisp sprite from atlas.png */}
      <div
        className="pixelated h-full w-full"
        style={{
          backgroundImage: "url(/stadium/atlas.png)",
          backgroundRepeat: "no-repeat",
          backgroundSize: `${(atlas.width / f.w) * 100}% ${(atlas.height / f.h) * 100}%`,
          backgroundPosition: `${(f.x / Math.max(1, atlas.width - f.w)) * 100}% ${
            (f.y / Math.max(1, atlas.height - f.h)) * 100
          }%`,
        }}
      />
    </div>
  );
};
