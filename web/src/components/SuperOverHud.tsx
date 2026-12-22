import React, { useState } from "react";

export type SuperOverShot =
  | "cover"
  | "ondrive"
  | "punch"
  | "defense"
  | "pull"
  | "loft"
  | "sweep";

export type SuperOverBattingMode = "attack" | "defense";

export type SuperOverPhase =
  | "ready"
  | "runup"
  | "flight"
  | "hit"
  | "result"
  | "gameover";

export type SuperOverBallOutcome = "•" | "0" | "1" | "2" | "3" | "4" | "6" | "W";

export type SuperOverBannerTone =
  | "neutral"
  | "delivery"
  | "boundary"
  | "wicket"
  | "run";

export interface SuperOverBanner {
  /** Main callout text, e.g. "YORKER · 146 km/h", "SIX! +6", "CLEAN BOWLED!" */
  text: string;
  /** Optional secondary line, e.g. "PERFECT TIMING!" */
  subtext?: string;
  /** Visual tone for styling */
  tone?: SuperOverBannerTone;
  /** Controls fade visibility (defaults to true when banner is non-null) */
  visible?: boolean;
}

export interface SuperOverLeaderboardEntry {
  player_name: string;
  best_score: number;
  games_played?: number;
}

export interface SuperOverHudProps {
  /** Shared player name from localStorage */
  playerName: string;
  /** Save player name (persisted across all games) */
  onSavePlayerName: (name: string) => void;
  /** Global Top 10 leaderboard entries */
  leaderboard: SuperOverLeaderboardEntry[];
  /** Current player's rank after finishing */
  playerRank?: number | null;
  /** Whether player is in Global Top 10 */
  isTop10?: boolean;
  /** Submission status for gameover leaderboard */
  submitStatus?: "idle" | "submitting" | "saved" | "error";
  submitError?: string | null;
  onRetrySubmit?: () => void;
  /** Current total runs scored in the Super Over */
  runs: number;
  /** Current wickets lost */
  wickets: number;
  /** Maximum wickets allowed in the Super Over (defaults to 2) */
  maxWickets?: number;
  /** Legal balls faced so far (0..6) */
  balls: number;
  /** Total balls in the Super Over (defaults to 6) */
  maxBalls?: number;
  /** Ball-by-ball outcomes for the over */
  ballResults: SuperOverBallOutcome[];
  /** Current game phase */
  phase: SuperOverPhase;
  /** Mandatory batting stance mode */
  battingMode: SuperOverBattingMode;
  /** Currently selected batting shot */
  selectedShot: SuperOverShot;
  /** Timing meter needle progress in [0, 1] */
  timingProgress: number;
  /** Perfect timing zone bounds in [0, 1] (defaults to { start: 0.78, end: 0.94 }) */
  perfectZone?: { start: number; end: number };
  /** Center-top delivery / outcome banner */
  banner: SuperOverBanner | null;
  /** Total fours hit in the Super Over */
  fours: number;
  /** Total sixes hit in the Super Over */
  sixes: number;
  /** Whether Night stadium mode is active */
  isNight: boolean;
  /** Switch Attack / Defense mode */
  onSelectBattingMode: (mode: SuperOverBattingMode) => void;
  /** Select a batting shot */
  onSelectShot: (shot: SuperOverShot) => void;
  /** Adjust striker laterally along the crease (-1 = left / leg, +1 = right / off) */
  onMoveCrease: (dir: -1 | 1) => void;
  /** Trigger Bowl (when ready) */
  onAction: () => void;
  /** Toggle Day / Night lighting */
  onToggleNight: () => void;
  /** Restart the Super Over */
  onPlayAgain: () => void;
  /** Exit back to the stadium */
  onExit: () => void;
}

const SHOT_CARDS: Array<{
  id: SuperOverShot;
  label: string;
  shortHint: string;
}> = [
  { id: "cover", label: "Cover Drive", shortHint: "Off-side" },
  { id: "ondrive", label: "On Drive", shortHint: "Leg-side" },
  { id: "punch", label: "Back-Foot Punch", shortHint: "Gap punch" },
  { id: "defense", label: "Fwd Defense", shortHint: "Solid block" },
  { id: "pull", label: "Pull Shot", shortHint: "Short ball" },
  { id: "loft", label: "Straight Loft", shortHint: "Down ground" },
  { id: "sweep", label: "Sweep", shortHint: "Spin / Yorker" },
];

function formatOvers(balls: number, maxBalls: number): string {
  const formatBallCount = (b: number) => {
    const completed = Math.floor(b / 6);
    const rem = b % 6;
    return `${completed}.${rem}`;
  };
  return `${formatBallCount(balls)} / ${formatBallCount(maxBalls)}`;
}

function getBannerStyle(tone: SuperOverBannerTone = "neutral"): {
  wrapper: string;
  title: string;
  subtext: string;
} {
  switch (tone) {
    case "boundary":
      return {
        wrapper:
          "border-[#9a3412] bg-[#f26522]/95 shadow-[inset_2px_2px_0_#fdba74,0_4px_0_#5b3d1e]",
        title: "text-white drop-shadow-[0_2px_0_rgba(62,36,18,0.65)]",
        subtext: "text-[#fff7ed]",
      };
    case "wicket":
      return {
        wrapper:
          "border-[#7f1d1d] bg-[#dc2626]/95 shadow-[inset_2px_2px_0_#fca5a5,0_4px_0_#450a0a]",
        title: "text-white drop-shadow-[0_2px_0_rgba(69,10,10,0.7)]",
        subtext: "text-[#fee2e2]",
      };
    case "delivery":
      return {
        wrapper:
          "border-[#5b3d1e] bg-[#2a1b0e]/90 shadow-[inset_2px_2px_0_#7c542d,0_4px_0_#140c06]",
        title: "text-[#facc15]",
        subtext: "text-[#f4edd8]",
      };
    case "run":
      return {
        wrapper:
          "border-[#5b3d1e] bg-[#f4edd8]/95 shadow-[inset_2px_2px_0_#fffdf5,0_4px_0_#3e2412]",
        title: "text-[#c2410c]",
        subtext: "text-[#4a3219]",
      };
    case "neutral":
    default:
      return {
        wrapper:
          "border-[#5b3d1e] bg-[#f4edd8]/95 shadow-[inset_2px_2px_0_#fffdf5,0_4px_0_#3e2412]",
        title: "text-[#3e2412]",
        subtext: "text-[#6b4226]",
      };
  }
}

export const SuperOverHud: React.FC<SuperOverHudProps> = ({
  playerName,
  onSavePlayerName,
  leaderboard,
  playerRank = null,
  isTop10 = false,
  submitStatus = "idle",
  submitError = null,
  onRetrySubmit,
  runs,
  wickets,
  maxWickets = 2,
  balls,
  maxBalls = 6,
  phase,
  battingMode,
  selectedShot,
  timingProgress,
  perfectZone = { start: 0.78, end: 0.94 },
  banner,
  fours,
  sixes,
  isNight,
  onSelectBattingMode,
  onSelectShot,
  onMoveCrease,
  onAction,
  onToggleNight,
  onPlayAgain,
  onExit,
}) => {
  const [nameInput, setNameInput] = useState("");
  const [showLeaderboard, setShowLeaderboard] = useState(false);

  const strikeRate = balls > 0 ? ((runs / balls) * 100).toFixed(1) : "0.0";
  const oversLabel = formatOvers(balls, maxBalls);
  const clampedProgress = Math.max(0, Math.min(1, timingProgress));
  const zoneStart = Math.max(0, Math.min(1, perfectZone.start));
  const zoneEnd = Math.max(zoneStart, Math.min(1, perfectZone.end));

  const showBanner = Boolean(banner && banner.text && banner.visible !== false);
  const bannerStyle = getBannerStyle(banner?.tone);

  const canBowl = phase === "ready" && Boolean(playerName);
  const actionLabel =
    phase === "ready"
      ? "BOWL!"
      : phase === "runup" || phase === "flight"
        ? "BOWLING..."
        : phase === "hit"
          ? "IN PLAY..."
          : phase === "result"
            ? "NEXT..."
            : "DONE";

  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between select-none">
      {/* Top Bar: Playing As + Leaderboard (left), Delivery/Result Callout (center), Controls (right) */}
      <div className="safe-pad-top safe-pad-x relative flex flex-col gap-1.5 p-2 sm:p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="pointer-events-auto flex min-w-0 flex-wrap items-center gap-1.5 sm:gap-2">
            {playerName && (
              <div className="max-w-[105px] truncate border-4 border-[#5b3d1e] bg-[#f4edd8]/95 px-2 py-1 font-pixel text-[7px] text-[#2b1d0e] shadow-[inset_2px_2px_0_#fffdf5,0_4px_0_#3e2412] sm:max-w-[160px] sm:px-2.5 sm:py-1.5 sm:text-[8px] lg:max-w-none">
                <span className="hidden lg:inline">Playing as </span>
                <span className="text-[#c2410c]">{playerName}</span>
              </div>
            )}
            <button
              type="button"
              onClick={() => setShowLeaderboard((v) => !v)}
              className="min-h-[34px] border-4 border-[#5b3d1e] bg-[#f4edd8]/95 px-2 py-1 font-pixel text-[7px] text-[#3e2412] shadow-[inset_2px_2px_0_#fffdf5,0_4px_0_#3e2412] hover:bg-[#fbf6e8] active:translate-y-0.5 sm:min-h-[36px] sm:px-2.5 sm:py-1.5 sm:text-[8px]"
            >
              🏆 TOP 10
            </button>
          </div>

          {/* Top-right: Day/Night toggle + Back to Stadium */}
          <div className="pointer-events-auto flex shrink-0 items-center justify-end gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={onToggleNight}
              aria-pressed={isNight}
              aria-label={isNight ? "Switch to Day mode" : "Switch to Night mode"}
              className={`min-h-[34px] border-4 border-[#5b3d1e] px-2 py-1 font-pixel text-[7.5px] shadow-[inset_2px_2px_0_rgba(255,255,255,0.45),0_4px_0_#3e2412] transition-transform active:translate-y-0.5 sm:min-h-[36px] sm:px-3 sm:py-1.5 sm:text-[9px] ${
                isNight
                  ? "bg-[#2a1b0e]/95 text-[#facc15] hover:bg-[#3a2614]"
                  : "bg-[#f4edd8]/95 text-[#3e2412] hover:bg-[#fbf6e8]"
              }`}
            >
              {isNight ? "☾ NIGHT" : "☀ DAY"}
            </button>

            <button
              type="button"
              onClick={onExit}
              className="min-h-[34px] border-4 border-[#5b3d1e] bg-[#f26522] px-2.5 py-1 font-pixel text-[7.5px] text-white shadow-[inset_2px_2px_0_#fdba74,0_4px_0_#3e2412] transition-colors hover:bg-[#ff7433] active:translate-y-0.5 sm:min-h-[36px] sm:px-3.5 sm:py-1.5 sm:text-[9px]"
            >
              ← Back
            </button>
          </div>
        </div>

        {/* Center-top banner: flows below top row on small/landscape mobile, centered overlay on lg+ */}
        <div
          aria-live="polite"
          className={`pointer-events-none mx-auto transition-opacity duration-300 lg:absolute lg:left-1/2 lg:top-3.5 lg:-translate-x-1/2 ${
            showBanner ? "opacity-100" : "opacity-0"
          }`}
        >
          {banner && banner.text && (
            <div
              className={`border-4 px-3 py-1 text-center sm:px-5 sm:py-2 ${bannerStyle.wrapper}`}
            >
              <div className={`font-pixel text-[8px] sm:text-xs ${bannerStyle.title}`}>
                {banner.text}
              </div>
              {banner.subtext && (
                <div className={`mt-0.5 font-mono text-[9px] font-bold sm:text-[10px] ${bannerStyle.subtext}`}>
                  {banner.subtext}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Right-Side Tall Vertical Timing Bar (viewport-clamped so it never overlaps top/bottom on 375px landscape) */}
      <div className="pointer-events-auto fixed right-[max(0.5rem,env(safe-area-inset-right))] top-[44%] z-20 -translate-y-1/2 flex flex-col items-center gap-0.5 border-4 border-[#5b3d1e] bg-[#f4edd8]/92 px-1.5 py-1.5 text-[#2b1d0e] shadow-[inset_2px_2px_0_#fffdf5,0_4px_0_#3e2412] sm:right-[max(1rem,env(safe-area-inset-right))] sm:gap-1 sm:px-2 sm:py-2">
        <span className="font-pixel text-[5.5px] text-[#7c5c38] sm:text-[6px]">EARLY</span>
        <div className="relative h-[clamp(110px,34dvh,300px)] w-4 overflow-hidden border-2 border-[#5b3d1e] bg-[#2a1b0e] shadow-[inset_0_2px_4px_rgba(0,0,0,0.6)] sm:w-5">
          <div
            className="absolute inset-x-0 top-1/2 h-px bg-[#5b3d1e]/60"
            aria-hidden="true"
          />
          {/* Perfect zone highlight */}
          <div
            className="absolute inset-x-0 border-y-2 border-[#fb923c] bg-[#f26522]/50"
            style={{
              top: `${zoneStart * 100}%`,
              height: `${(zoneEnd - zoneStart) * 100}%`,
            }}
          />
          {/* Vertical timing needle */}
          <div
            className="absolute inset-x-0 h-2.5 -translate-y-1/2 border border-[#7c2d12] bg-[#facc15] shadow-[0_0_8px_#fde047] will-change-[top]"
            style={{ top: `${clampedProgress * 100}%` }}
          />
        </div>
        <span className="font-pixel text-[6px] text-[#c2410c]">LATE</span>
      </div>

      {/* Unified Bottom Stack: Crease Left/Right buttons ALWAYS cleanly above Control Box */}
      <div className="safe-pad-bottom safe-pad-x pointer-events-none fixed inset-x-0 bottom-1.5 z-30 flex flex-col items-center gap-1.5 sm:bottom-2">
        <div className="flex w-[200px] items-center justify-between sm:w-[250px]">
          <button
            type="button"
            disabled={phase === "hit" || phase === "result" || phase === "gameover"}
            onClick={() => onMoveCrease(-1)}
            aria-label="Move batsman left"
            title="Move Left (←)"
            className={`pointer-events-auto flex h-10 w-10 items-center justify-center border-[3px] border-[#5b3d1e] bg-[#f4edd8]/92 font-pixel text-xs text-[#2b1d0e] shadow-[inset_1px_1px_0_#fffdf5,0_3px_0_#3e2412] transition-transform ${
              phase === "hit" || phase === "result" || phase === "gameover"
                ? "cursor-not-allowed opacity-50"
                : "hover:bg-[#fbf6e8] active:translate-y-0.5"
            }`}
          >
            ◀
          </button>
          <button
            type="button"
            disabled={phase === "hit" || phase === "result" || phase === "gameover"}
            onClick={() => onMoveCrease(1)}
            aria-label="Move batsman right"
            title="Move Right (→)"
            className={`pointer-events-auto flex h-10 w-10 items-center justify-center border-[3px] border-[#5b3d1e] bg-[#f4edd8]/92 font-pixel text-xs text-[#2b1d0e] shadow-[inset_1px_1px_0_#fffdf5,0_3px_0_#3e2412] transition-transform ${
              phase === "hit" || phase === "result" || phase === "gameover"
                ? "cursor-not-allowed opacity-50"
                : "hover:bg-[#fbf6e8] active:translate-y-0.5"
            }`}
          >
            ▶
          </button>
        </div>

        {/* Bottom Compact Control Box: Attack/Defense + 7 Shot Buttons + BOWL! */}
        <div className="pointer-events-auto flex w-[96vw] max-w-5xl flex-wrap items-center justify-between gap-1.5 border-4 border-[#5b3d1e] bg-[#f4edd8]/94 px-2 py-1.5 text-[#2b1d0e] shadow-[inset_2px_2px_0_#fffdf5,0_4px_0_#3e2412] sm:flex-nowrap sm:gap-2 sm:px-2.5 sm:py-2">
        {/* Mandatory Attack / Defense Mode Toggle */}
        <div className="flex shrink-0 flex-col gap-1" role="group" aria-label="Batting mode">
          <button
            type="button"
            onClick={() => onSelectBattingMode("attack")}
            aria-pressed={battingMode === "attack"}
            className={`min-h-[28px] border-2 px-2.5 py-1.5 font-pixel text-[7px] transition-all active:translate-y-0.5 ${
              battingMode === "attack"
                ? "border-[#9a3412] bg-[#f26522] text-white shadow-[inset_1px_1px_0_#fdba74,0_2px_0_#5b3d1e]"
                : "border-[#5b3d1e] bg-[#fbf6e8] text-[#2b1d0e] hover:bg-[#f2e8cc]"
            }`}
          >
            ATTACK
          </button>
          <button
            type="button"
            onClick={() => onSelectBattingMode("defense")}
            aria-pressed={battingMode === "defense"}
            className={`min-h-[28px] border-2 px-2.5 py-1.5 font-pixel text-[7px] transition-all active:translate-y-0.5 ${
              battingMode === "defense"
                ? "border-[#166534] bg-[#16a34a] text-white shadow-[inset_1px_1px_0_#86efac,0_2px_0_#14532d]"
                : "border-[#5b3d1e] bg-[#fbf6e8] text-[#2b1d0e] hover:bg-[#f2e8cc]"
            }`}
          >
            DEFENSE
          </button>
        </div>

        {/* 7 Shot Buttons — full width row on narrow portrait, single row on landscape/desktop */}
        <div className="order-last grid w-full basis-full grid-cols-4 gap-1 sm:order-none sm:w-auto sm:min-w-0 sm:basis-auto sm:flex-1 sm:grid-cols-7">
          {SHOT_CARDS.map((shot) => {
            const shotsEnabled = phase === "flight";
            const active = shotsEnabled && selectedShot === shot.id;
            return (
              <button
                key={shot.id}
                type="button"
                disabled={!shotsEnabled}
                onClick={() => onSelectShot(shot.id)}
                aria-pressed={active}
                className={`min-w-0 overflow-hidden border-2 px-1 py-2 text-center transition-all sm:py-1.5 ${
                  !shotsEnabled
                    ? "cursor-not-allowed border-[#9c8763] bg-[#e2d7bc] text-[#7c6a4d] opacity-60"
                    : active
                      ? "border-[#9a3412] bg-[#f26522] text-white shadow-[inset_1px_1px_0_#fdba74,0_2px_0_#5b3d1e] active:translate-y-0.5"
                      : "border-[#5b3d1e] bg-[#fbf6e8] text-[#2b1d0e] shadow-[inset_1px_1px_0_#ffffff,0_2px_0_#5b3d1e] hover:bg-[#f2e8cc] active:translate-y-0.5"
                }`}
              >
                <div className="break-words font-pixel text-[5.5px] leading-tight lg:text-[7px]">
                  {shot.label}
                </div>
              </button>
            );
          })}
        </div>

        {/* BOWL! Button (fixed min-w so BOWL! -> BOWLING... never shifts shot buttons) */}
        <button
          type="button"
          onClick={onAction}
          disabled={!canBowl}
          className={`min-w-[92px] shrink-0 border-[3px] border-[#5b3d1e] px-2.5 py-2.5 text-center font-pixel text-[8px] transition-all sm:min-w-[104px] sm:text-[9px] ${
            canBowl
              ? "bg-[#f26522] text-white shadow-[inset_2px_2px_0_#fdba74,0_3px_0_#3e2412] hover:bg-[#ff7433] active:translate-y-0.5"
              : "cursor-not-allowed bg-[#cbbd99] text-[#6b4226] opacity-80 shadow-[0_2px_0_#5b3d1e]"
          }`}
        >
          {actionLabel}
        </button>
        </div>
      </div>

      {/* First-Time Player Name Prompt (shared across all games) */}
      {!playerName && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Enter Your Name"
          className="pointer-events-auto fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/65 p-3 backdrop-blur-[2px] sm:items-center sm:p-4"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const trimmed = nameInput.trim();
              if (trimmed) onSavePlayerName(trimmed);
            }}
            className="my-auto max-h-[calc(100dvh-1.5rem)] w-full max-w-sm overflow-y-auto border-4 border-[#5b3d1e] bg-[#f4edd8] p-4 text-center text-[#2b1d0e] shadow-[inset_3px_3px_0_#fffdf5,0_8px_0_#3e2412] sm:p-5"
          >
            <div className="mx-auto inline-block border-2 border-[#9a3412] bg-[#f26522] px-3 py-1 font-pixel text-[9px] text-white">
              ENTER YOUR TWITTER NAME
            </div>
            <p className="mt-3 font-mono text-xs font-bold text-[#6b4226]">
              Enter your Twitter / X name (saved across all Crease Master games & Global Top 10):
            </p>
            <input
              type="text"
              maxLength={24}
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder="e.g. @Manoj_SRH"
              autoFocus
              className="mt-3 w-full border-[3px] border-[#5b3d1e] bg-[#fffdf5] px-3 py-2 font-mono text-base font-bold text-[#2b1d0e] outline-none focus:border-[#f26522] sm:text-sm"
            />
            <div className="mt-4 flex gap-2">
              <button
                type="submit"
                disabled={!nameInput.trim()}
                className="flex-1 border-4 border-[#5b3d1e] bg-[#f26522] px-4 py-2 font-pixel text-[9px] text-white shadow-[inset_2px_2px_0_#fdba74,0_4px_0_#3e2412] hover:bg-[#ff7433] disabled:opacity-50"
              >
                START BATTING
              </button>
              <button
                type="button"
                onClick={onExit}
                className="border-4 border-[#5b3d1e] bg-[#e5d9b8] px-3 py-2 font-pixel text-[9px] text-[#2b1d0e]"
              >
                Exit
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Optional Global Top 10 Popover */}
      {showLeaderboard && phase !== "gameover" && (
        <div className="pointer-events-auto fixed left-[max(0.75rem,env(safe-area-inset-left))] top-[4.75rem] z-40 flex max-h-[calc(100dvh-14rem)] w-64 max-w-[calc(100vw-1.5rem)] flex-col border-4 border-[#5b3d1e] bg-[#f4edd8]/95 p-2.5 text-[#2b1d0e] shadow-[inset_2px_2px_0_#fffdf5,0_6px_0_#3e2412] sm:top-14 sm:max-h-[calc(100dvh-12rem)] sm:p-3">
          <div className="flex items-center justify-between">
            <span className="font-pixel text-[8px] text-[#c2410c]">GLOBAL TOP 10</span>
            <button
              type="button"
              onClick={() => setShowLeaderboard(false)}
              className="px-2 py-1 font-mono text-xs font-bold text-[#5b3d1e]"
            >
              ✕
            </button>
          </div>
          <div className="mt-1.5 min-h-0 flex-1 space-y-1 overflow-y-auto font-mono text-[11px]">
            {leaderboard.length === 0 ? (
              <div className="text-[#7c5c38]">No scores yet — be #1!</div>
            ) : (
              leaderboard.slice(0, 10).map((entry, idx) => (
                <div
                  key={`${entry.player_name}-${idx}`}
                  className={`flex items-center justify-between gap-2 px-1.5 py-0.5 ${
                    entry.player_name.toLowerCase() === playerName.toLowerCase()
                      ? "bg-[#f26522]/20 font-bold text-[#9a3412]"
                      : ""
                  }`}
                >
                  <span className="min-w-0 truncate">
                    #{idx + 1} {entry.player_name}
                  </span>
                  <span className="shrink-0 font-extrabold">{entry.best_score}</span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Game-Over Summary Card + Global Top 10 Leaderboard (pinned footer so Play Again / Exit are never clipped) */}
      {phase === "gameover" && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Super Over Complete"
          className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-2.5 backdrop-blur-[2px] sm:p-3"
        >
          <div className="flex max-h-[calc(100dvh-1.25rem)] w-full max-w-md flex-col border-4 border-[#5b3d1e] bg-[#f4edd8] p-3 text-center text-[#2b1d0e] shadow-[inset_3px_3px_0_#fffdf5,0_8px_0_#3e2412] sm:p-4">
            <div className="min-h-0 flex-1 overflow-y-auto pr-0.5">
              <div className="mx-auto inline-block border-2 border-[#9a3412] bg-[#f26522] px-3 py-1 font-pixel text-[9px] text-white shadow-[inset_1px_1px_0_#fdba74]">
                SUPER OVER COMPLETE
              </div>

              <div className="mt-2 font-mono text-3xl font-extrabold text-[#2b1d0e] sm:mt-3 sm:text-4xl">
                {runs}/{wickets}
              </div>
              <div className="mt-1 font-mono text-xs font-bold text-[#6b4226]">
                {wickets >= maxWickets ? "ALL OUT" : `${oversLabel} OVERS`} · SR {strikeRate}
              </div>

              {runs > 25 ? (
                <div className="mt-2 border-2 border-[#9a3412] bg-[#f26522] px-3 py-1.5 font-pixel text-[8px] leading-relaxed text-white shadow-[0_3px_0_#431407]">
                  SRH-CODED BATSMAN — Pure Orange Army carnage!
                </div>
              ) : runs >= 15 ? (
                <div className="mt-2 border-2 border-[#7f1d1d] bg-[#dc2626] px-3 py-1.5 font-pixel text-[8px] leading-relaxed text-white shadow-[0_3px_0_#450a0a]">
                  RCB-CODED BATSMAN — Classic anchoring knock!
                </div>
              ) : (
                <div className="mt-2 border-2 border-[#854d0e] bg-[#facc15] px-3 py-1.5 font-pixel text-[8px] leading-relaxed text-[#422006] shadow-[0_3px_0_#713f12]">
                  TUK-TUK PLAYER — Proper CSK-style defence!
                </div>
              )}

              {isTop10 && playerRank && (
                <div className="mt-2 inline-block border-2 border-[#854d0e] bg-[#facc15] px-2.5 py-0.5 font-pixel text-[8px] text-[#2b1d0e]">
                  🏆 GLOBAL TOP 10 · RANK #{playerRank}
                </div>
              )}

              {/* Boundaries Summary */}
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                <div className="border-2 border-[#5b3d1e] bg-[#fbf6e8] px-3 py-1.5 shadow-[inset_1px_1px_0_#ffffff]">
                  <div className="font-pixel text-[8px] text-[#7c5c38]">4s HIT</div>
                  <div className="mt-0.5 font-mono text-base font-extrabold text-[#b45309] sm:text-lg">
                    {fours}
                  </div>
                </div>
                <div className="border-2 border-[#5b3d1e] bg-[#fbf6e8] px-3 py-1.5 shadow-[inset_1px_1px_0_#ffffff]">
                  <div className="font-pixel text-[8px] text-[#7c5c38]">6s HIT</div>
                  <div className="mt-0.5 font-mono text-base font-extrabold text-[#f26522] sm:text-lg">
                    {sixes}
                  </div>
                </div>
              </div>

              {/* Global Top 10 Leaderboard */}
              <div className="mt-2.5 border-2 border-[#5b3d1e] bg-[#fbf6e8] p-2 text-left">
                <div className="font-pixel text-[7.5px] text-[#c2410c]">
                  GLOBAL TOP 10 LEADERBOARD
                </div>
                <div className="mt-1.5 max-h-28 space-y-0.5 overflow-y-auto font-mono text-[11px]">
                  {submitStatus === "error" && (
                    <div className="mb-1 flex items-center justify-between gap-2 border border-red-400 bg-red-100 px-2 py-1 text-[10px] font-bold text-red-900">
                      <span className="min-w-0 truncate">{submitError || "Could not save score."}</span>
                      {onRetrySubmit && (
                        <button
                          type="button"
                          onClick={onRetrySubmit}
                          className="shrink-0 border border-red-700 bg-red-600 px-2 py-0.5 font-pixel text-[7px] text-white"
                        >
                          Retry
                        </button>
                      )}
                    </div>
                  )}
                  {leaderboard.length === 0 ? (
                    <div className="text-[#7c5c38]">
                      {submitStatus === "error"
                        ? "Score not saved yet — tap Retry."
                        : submitStatus === "submitting"
                          ? "Submitting score..."
                          : "No scores yet — be #1!"}
                    </div>
                  ) : (
                    leaderboard.slice(0, 10).map((entry, idx) => (
                      <div
                        key={`${entry.player_name}-${idx}`}
                        className={`flex items-center justify-between gap-2 px-1.5 py-0.5 ${
                          entry.player_name.toLowerCase() === playerName.toLowerCase()
                            ? "bg-[#f26522]/20 font-bold text-[#9a3412]"
                            : ""
                        }`}
                      >
                        <span className="min-w-0 truncate">
                          #{idx + 1} {entry.player_name}
                        </span>
                        <span className="shrink-0 font-extrabold">{entry.best_score}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            {/* Pinned Actions */}
            <div className="mt-2.5 flex shrink-0 flex-col gap-2 border-t-2 border-[#5b3d1e]/20 pt-2.5 sm:flex-row">
              <button
                type="button"
                onClick={onPlayAgain}
                className="flex-1 border-4 border-[#5b3d1e] bg-[#f26522] px-4 py-2.5 font-pixel text-[9px] text-white shadow-[inset_2px_2px_0_#fdba74,0_4px_0_#3e2412] hover:bg-[#ff7433] active:translate-y-0.5"
              >
                Play Again
              </button>
              <button
                type="button"
                onClick={onExit}
                className="flex-1 border-4 border-[#5b3d1e] bg-[#e5d9b8] px-4 py-2.5 font-pixel text-[9px] text-[#2b1d0e] shadow-[inset_2px_2px_0_#fffdf5,0_4px_0_#3e2412] hover:bg-[#dfd2b5] active:translate-y-0.5"
              >
                Exit
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
