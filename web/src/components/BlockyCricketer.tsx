import React from "react";

export type CricketerRole =
  | "batsman"
  | "nonstriker"
  | "bowler"
  | "keeper"
  | "umpire"
  | "fielder";

export type CricketerAction =
  | "idle"
  | "walk"
  | "throw"
  | "drive"
  | "pull"
  | "lofted"
  | "jump"
  | "out"
  | "out_signal";

interface BlockyCricketerProps {
  role: CricketerRole;
  action?: CricketerAction;
  facing?: "left" | "right";
  xPct: number;
  yPct: number;
  reducedMotion?: boolean;
  zIndex?: number;
}

// Reuses the exact 24x32 blocky proportions & stepped animation style from Portfolio/HeroCharacter.jsx,
// adapted for cricket roles with a 1-pixel dark outline and grass shadow.
export const BlockyCricketer: React.FC<BlockyCricketerProps> = ({
  role,
  action = "idle",
  facing = "right",
  xPct,
  yPct,
  reducedMotion = false,
  zIndex,
}) => {
  const isWalking = action === "walk" && !reducedMotion;
  const isIdle = action === "idle" && !reducedMotion;
  const isJump = action === "jump" && !reducedMotion;
  const isKeeperCrouch = role === "keeper" && action === "idle" && !reducedMotion;

  // Role colors
  const kitMain =
    role === "batsman" || role === "nonstriker"
      ? "#eab308"
      : role === "umpire"
      ? "#f8fafc"
      : "#2563eb";
  const kitShade =
    role === "batsman" || role === "nonstriker"
      ? "#ca8a04"
      : role === "umpire"
      ? "#cbd5e1"
      : "#1d4ed8";
  const legMain =
    role === "batsman" || role === "nonstriker"
      ? "#f8fafc"
      : role === "umpire"
      ? "#1e293b"
      : "#1e40af";
  const legShade =
    role === "batsman" || role === "nonstriker"
      ? "#cbd5e1"
      : role === "umpire"
      ? "#0f172a"
      : "#1e3a8a";

  // Front arm rotation for shot / throw / celebrate / out
  const frontArmTransform = (() => {
    if (action === "drive") return "rotate(48deg)";
    if (action === "pull") return "rotate(-55deg)";
    if (action === "lofted") return "rotate(-95deg)";
    if (action === "throw") return "rotate(-115deg)";
    if (action === "jump") return "rotate(-140deg)";
    if (action === "out") return "rotate(22deg)";
    if (action === "out_signal") return "rotate(-155deg)";
    return undefined;
  })();

  const backArmTransform =
    action === "jump" ? "rotate(140deg)" : action === "out" ? "rotate(-15deg)" : undefined;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute transition-all duration-300 ease-linear"
      style={{
        left: `${xPct}%`,
        top: `${yPct}%`,
        // ~14-18 art pixels tall relative to the 480x270 stadium grid (~7.2% stage height)
        height: "7.2%",
        aspectRatio: "24 / 32",
        zIndex: zIndex ?? Math.round(yPct * 10),
        transform: `translate(-50%, -100%) ${facing === "left" ? "scaleX(-1)" : ""}`,
      }}
    >
      {/* Small oval shadow on the grass */}
      <div className="absolute bottom-0 left-1/2 h-[10%] w-[62%] -translate-x-1/2 rounded-full bg-black/45" />

      <div
        className={`h-full w-full ${isJump ? "mc-jump-cheer" : ""} ${
          isKeeperCrouch ? "mc-keeper-crouch" : isIdle && role !== "umpire" ? "mc-idle-bob" : ""
        }`}
      >
        <svg
          viewBox="0 0 24 32"
          fill="none"
          shapeRendering="crispEdges"
          className="pixelated h-full w-full"
        >
          {/* 1px dark outline silhouette behind character */}
          <rect x="5" y="1" width="14" height="10" fill="#0b0e14" />
          <rect x="2" y="11" width="19" height="11" fill="#0b0e14" />
          <rect x="7" y="21" width="10" height="10" fill="#0b0e14" />

          {/* HEADGEAR + SQUARE HEAD (exact HeroCharacter proportions) */}
          {role === "umpire" ? (
            <>
              {/* Wide-brim white umpire hat */}
              <rect x="5" y="2" width="14" height="2" fill="#f8fafc" />
              <rect x="7" y="0" width="10" height="2" fill="#e2e8f0" />
            </>
          ) : role === "batsman" || role === "nonstriker" || role === "keeper" ? (
            <>
              {/* Cricket Helmet */}
              <rect x="6" y="1" width="12" height="4" fill={kitMain} />
              <rect x="14" y="5" width="4" height="3" fill="#64748b" />
            </>
          ) : (
            <>
              {/* Cap */}
              <rect x="6" y="1" width="12" height="3" fill="#0f172a" />
              <rect x="15" y="3" width="4" height="1" fill="#1e293b" />
            </>
          )}

          {/* Face */}
          <rect
            x="6"
            y={action === "out" ? "4" : "3"}
            width="12"
            height="8"
            fill="#E2A87E"
          />
          {role === "batsman" || role === "nonstriker" || role === "keeper" ? (
            <rect x="6" y="2" width="12" height="2" fill={kitMain} />
          ) : null}
          {/* Eyes */}
          <rect x="9" y={action === "out" ? "7" : "6"} width="2" height="2" fill="#1E1E1E" />
          <rect x="14" y={action === "out" ? "7" : "6"} width="2" height="2" fill="#1E1E1E" />

          {/* BACK ARM */}
          <g
            className={isWalking ? "mc-walk-arm-b" : ""}
            style={
              backArmTransform
                ? { transform: backArmTransform, transformOrigin: "4px 12px" }
                : undefined
            }
          >
            <rect x="3" y="12" width="3" height="7" fill={kitShade} />
            <rect
              x="3"
              y="18"
              width="3"
              height="2"
              fill={role === "keeper" ? "#f8fafc" : "#E2A87E"}
            />
          </g>

          {/* BACK LEG */}
          <g className={isWalking ? "mc-walk-leg-b" : ""}>
            <rect x="8" y="21" width="4" height="8" fill={legShade} />
            <rect x="8" y="28" width="4" height="2" fill="#1E1E1E" />
          </g>

          {/* BOXY TORSO */}
          <rect x="6" y="11" width="12" height="10" fill={kitMain} />
          <rect x="6" y="11" width="12" height="2" fill={kitShade} />
          <rect x="6" y="19" width="12" height="2" fill="#3b2b1d" />

          {/* FRONT LEG */}
          <g className={isWalking ? "mc-walk-leg-a" : ""}>
            <rect x="12" y="21" width="4" height="8" fill={legMain} />
            <rect x="12" y="28" width="4" height="2" fill="#1E1E1E" />
          </g>

          {/* FRONT ARM + HELD ITEM (Bat, Red Ball, or Gloves) */}
          <g
            className={
              isWalking
                ? "mc-walk-arm-a"
                : isIdle && (role === "batsman" || role === "nonstriker")
                ? "mc-bat-tap"
                : ""
            }
            style={
              frontArmTransform
                ? { transform: frontArmTransform, transformOrigin: "18px 12px" }
                : undefined
            }
          >
            <rect x="17" y="12" width="3" height="7" fill={kitMain} />
            <rect
              x="17"
              y="18"
              width="3"
              height="2"
              fill={role === "keeper" || role === "batsman" || role === "nonstriker" ? "#f8fafc" : "#E2A87E"}
            />

            {/* Cricket BAT for Batsman & Non-Striker (replaces sword) */}
            {(role === "batsman" || role === "nonstriker") && (
              <>
                <rect x="19" y="18" width="2" height="3" fill="#593D29" />
                <rect x="19" y="21" width="3" height="9" fill="#d97706" stroke="#0b0e14" strokeWidth="0.6" />
                <rect x="20" y="22" width="1" height="7" fill="#fef08a" />
              </>
            )}

            {/* Red Cricket BALL held by Bowler */}
            {role === "bowler" && action !== "throw" && (
              <rect x="19" y="18" width="3" height="3" fill="#dc2626" stroke="#0b0e14" strokeWidth="0.6" />
            )}
          </g>
        </svg>
      </div>
    </div>
  );
};
