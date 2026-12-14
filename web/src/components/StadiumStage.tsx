import React, { useEffect, useRef, useState } from "react";
import { CricketFormat, FORMAT_CONFIG, MatchInput, PredictResponse } from "../types/cricket";
import { BlockyCricketer, CricketerAction } from "./BlockyCricketer";
import { FlipDigit } from "./FlipDigit";

export type SceneMood = "idle" | "predicting" | "boundary" | "collapse" | "explosive";

interface StadiumStageProps {
  format: CricketFormat;
  input: MatchInput;
  prediction: PredictResponse | null;
  isNight: boolean;
  mood: SceneMood;
  reducedMotion: boolean;
  onBallHit?: () => void;
  onDigitFlip?: () => void;
  onBoardClick?: () => void;
}

// 5 fielders cleanly on the grass (none overlapping stumps, board, hotbar, or Presets)
const FIELDERS = [
  { x: 33, y: 69 },
  { x: 20, y: 77 },
  { x: 52, y: 70 },
  { x: 58, y: 68 },
  { x: 80, y: 77 },
];

// Subtle twinkling phone-light sparks over the stands
const STAND_SPARKS = [
  { x: 14, y: 46 },
  { x: 24, y: 49 },
  { x: 36, y: 45 },
  { x: 47, y: 48 },
  { x: 59, y: 46 },
  { x: 88, y: 47 },
  { x: 93, y: 50 },
  { x: 19, y: 36 },
  { x: 51, y: 35 },
];

export const StadiumStage: React.FC<StadiumStageProps> = ({
  format,
  input,
  prediction,
  isNight,
  mood,
  reducedMotion,
  onBallHit,
  onDigitFlip,
  onBoardClick,
}) => {
  const [tick, setTick] = useState(0);
  const [shotType, setShotType] = useState<"drive" | "pull" | "lofted">("drive");
  const [predPhase, setPredPhase] = useState<
    "idle" | "walkback" | "runup" | "delivery" | "shot" | "celebrate"
  >("idle");
  const [ballPos, setBallPos] = useState<{ x: number; y: number; visible: boolean }>({
    x: 64,
    y: 80,
    visible: false,
  });
  const [ballTrail, setBallTrail] = useState<Array<{ x: number; y: number }>>([]);
  const [shake, setShake] = useState(false);

  const hitFiredRef = useRef(false);

  // Stepped animation clock
  useEffect(() => {
    if (reducedMotion) return;
    const id = window.setInterval(() => {
      if (!document.hidden) {
        setTick((t) => (t + 1) % 10000);
      }
    }, 260);
    return () => window.clearInterval(id);
  }, [reducedMotion]);

  // Prediction sequence
  useEffect(() => {
    if (mood !== "predicting" || reducedMotion) {
      setPredPhase("idle");
      setBallPos((b) => ({ ...b, visible: false }));
      setBallTrail([]);
      return;
    }

    hitFiredRef.current = false;
    const shots: Array<"drive" | "pull" | "lofted"> = ["drive", "pull", "lofted"];
    setShotType(shots[Math.floor(Math.random() * shots.length)]);
    setPredPhase("walkback");
    setBallPos({ x: 67, y: 81, visible: false });
    setBallTrail([]);

    const t1 = window.setTimeout(() => {
      setPredPhase("runup");
    }, 320);

    const t2 = window.setTimeout(() => {
      setPredPhase("delivery");
      setBallPos({ x: 60, y: 79, visible: true });
      setBallTrail([{ x: 62, y: 79 }]);
    }, 850);

    const t3 = window.setTimeout(() => {
      setBallPos({ x: 47, y: 82, visible: true });
      setBallTrail([
        { x: 56, y: 80 },
        { x: 51, y: 81 },
      ]);
    }, 1050);

    const t4 = window.setTimeout(() => {
      setPredPhase("shot");
      if (!hitFiredRef.current) {
        hitFiredRef.current = true;
        onBallHit?.();
      }
      setBallPos({ x: 40, y: 78, visible: true });
      setBallTrail([
        { x: 44, y: 81 },
        { x: 42, y: 80 },
      ]);
    }, 1220);

    const t5 = window.setTimeout(() => {
      setBallPos({ x: 70, y: 51, visible: true });
      setBallTrail([
        { x: 53, y: 65 },
        { x: 62, y: 57 },
      ]);
      setShake(true);
    }, 1550);

    const t6 = window.setTimeout(() => {
      setShake(false);
      setBallPos({ x: 75, y: 49, visible: false });
      setBallTrail([]);
      setPredPhase("celebrate");
    }, 1950);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.clearTimeout(t4);
      window.clearTimeout(t5);
      window.clearTimeout(t6);
    };
  }, [mood, reducedMotion, onBallHit]);

  useEffect(() => {
    if ((mood === "explosive" || mood === "boundary") && !reducedMotion) {
      setShake(true);
      const t = window.setTimeout(() => setShake(false), 350);
      return () => window.clearTimeout(t);
    }
  }, [mood, reducedMotion]);

  const maxOvers = FORMAT_CONFIG[format].maxOvers;
  const isPredicting = mood === "predicting";

  // Character actions & positions
  const batsmanAction: CricketerAction = (() => {
    if (mood === "collapse") return "out";
    if (isPredicting) {
      if (predPhase === "shot") return shotType;
      if (predPhase === "celebrate") return "jump";
      return "idle";
    }
    if (mood === "explosive" || mood === "boundary") return "jump";
    return "idle";
  })();

  const bowlerAction: CricketerAction = (() => {
    if (isPredicting) {
      if (predPhase === "walkback" || predPhase === "runup") return "walk";
      if (predPhase === "delivery") return "throw";
      if (predPhase === "celebrate") return "jump";
      return "idle";
    }
    if (mood === "explosive" || mood === "collapse") return "jump";
    return "idle";
  })();

  const bowlerX = (() => {
    if (isPredicting) {
      if (predPhase === "walkback") return 67.5;
      if (predPhase === "runup") return 63.5;
      if (predPhase === "delivery" || predPhase === "shot") return 62;
      return 64;
    }
    return 64.5;
  })();

  const nonStrikerAction: CricketerAction =
    isPredicting && (predPhase === "runup" || predPhase === "delivery" || predPhase === "shot")
      ? "walk"
      : "idle";

  const nonStrikerX =
    isPredicting && (predPhase === "delivery" || predPhase === "shot") ? 68.5 : 71.5;

  const umpireAction: CricketerAction = mood === "collapse" ? "out_signal" : "idle";
  const watchDirection = isPredicting && predPhase === "shot" ? "right" : undefined;

  return (
    <div className="relative flex h-full w-full items-end justify-center overflow-hidden bg-[#060b1a]">
      {/* Fixed 4:3 stage matching stadium-night.png / stadium-day.png */}
      <div
        className={`relative shrink-0 transition-transform duration-150 ${
          shake ? "translate-x-1 -translate-y-1" : ""
        }`}
        style={{
          width: "max(100vw, 133.33vh)",
          height: "max(75vw, 100vh)",
          minWidth: "100vw",
          minHeight: "100vh",
          aspectRatio: "2336 / 1752",
        }}
      >
        <div className="relative h-full w-full max-md:-translate-x-[10%]">
          {/* BACKGROUND IMAGES */}
          <img
            src="/stadium/stadium-night.png"
            alt="Pixel-art cricket stadium at night"
            className={`pixelated absolute inset-0 h-full w-full object-cover transition-opacity duration-500 ${
              isNight ? "opacity-100" : "opacity-0"
            }`}
          />
          <img
            src="/stadium/stadium-day.png"
            alt="Pixel-art cricket stadium in daylight"
            className={`pixelated absolute inset-0 h-full w-full object-cover transition-opacity duration-500 ${
              isNight ? "opacity-0" : "opacity-100"
            }`}
          />

          {/* SUBTLE TWINKLING PHONE-LIGHT SPARKS OVER THE STANDS */}
          {!reducedMotion && isNight && (
            <div aria-hidden="true" className="pointer-events-none absolute inset-0">
              {STAND_SPARKS.map((p, idx) => (
                <span
                  key={idx}
                  className="absolute h-[3px] w-[3px] bg-yellow-100"
                  style={{
                    left: `${p.x}%`,
                    top: `${p.y}%`,
                    opacity: (tick + idx) % 4 === 0 ? 0.9 : 0.2,
                  }}
                />
              ))}
            </div>
          )}

          {/* SPARKS FLASHING OVER THE STANDS ON PREDICT / BIG SCORE */}
          {!reducedMotion &&
            ((isPredicting && predPhase === "shot") ||
              mood === "explosive" ||
              mood === "boundary") && (
              <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-[30%] h-[22%]">
                {[16, 29, 44, 58, 76, 89].map((sx, i) => (
                  <span
                    key={i}
                    className="absolute h-1.5 w-1.5 animate-ping bg-yellow-300"
                    style={{ left: `${sx}%`, top: `${20 + (i % 3) * 24}%` }}
                  />
                ))}
              </div>
            )}

          {/* COLLAPSE CROWD DIM */}
          {mood === "collapse" && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-black/25 transition-opacity"
            />
          )}

          {/* LIVE SCOREBOARD PLATES ALIGNED INSIDE THE EMPTY BOARD PANELS (44.6%..54.0% y) */}
          <button
            type="button"
            onClick={onBoardClick}
            aria-label="Open project info from scoreboard"
            title="Click scoreboard for project info"
            className={`absolute z-20 cursor-pointer text-left transition-shadow focus:outline-none focus:ring-2 focus:ring-yellow-400 ${
              isNight ? "shadow-[0_0_20px_rgba(250,204,21,0.18)]" : ""
            }`}
            style={{
              left: "69.8%",
              top: "44.6%",
              width: "14.0%",
              height: "9.4%",
            }}
          >
            {/* Top Row: TOTAL | FOR | OVERS inside the 3 top panels */}
            <div className="grid h-[50%] grid-cols-[1.15fr_0.75fr_1.2fr] items-center gap-[3%] px-[2.5%]">
              <div className="flex justify-center">
                <FlipDigit
                  value={input.runs}
                  size="sm"
                  reducedMotion={reducedMotion}
                  onFlip={onDigitFlip}
                />
              </div>
              <div className="flex justify-center">
                <FlipDigit
                  value={input.wickets}
                  size="sm"
                  reducedMotion={reducedMotion}
                  onFlip={onDigitFlip}
                />
              </div>
              <div className="flex justify-center">
                <FlipDigit
                  value={input.overs.toFixed(1)}
                  size="sm"
                  reducedMotion={reducedMotion}
                  onFlip={onDigitFlip}
                />
              </div>
            </div>

            {/* Bottom Row: PREDICTED plate inside the right-hand PREDICTED panel */}
            <div className="flex h-[50%] items-center justify-end pr-[7%]">
              <FlipDigit
                value={isPredicting ? "---" : prediction ? prediction.predicted : "---"}
                highlight
                size="md"
                staggerDigits
                reducedMotion={reducedMotion}
                onFlip={onDigitFlip}
              />
            </div>

            <span className="sr-only">
              Scoreboard: Total {input.runs} for {input.wickets} in {input.overs.toFixed(1)} of{" "}
              {maxOvers} overs. Striker {input.striker}, Non-striker {input.non_striker}.
              {prediction ? ` Predicted final score ${prediction.predicted}.` : ""}
            </span>
          </button>

          {/* BLOCKY MINECRAFT-STYLE CRICKET CHARACTERS */}
          {/* 5 Fielders on the grass */}
          {FIELDERS.map((fl, i) => (
            <BlockyCricketer
              key={i}
              role="fielder"
              action={
                mood === "explosive" || mood === "boundary" ? "jump" : "idle"
              }
              facing={watchDirection ?? (fl.x > 50 ? "left" : "right")}
              xPct={fl.x}
              yPct={fl.y}
              reducedMotion={reducedMotion}
            />
          ))}

          {/* 2 Umpires in white with hats */}
          <BlockyCricketer
            role="umpire"
            action={umpireAction}
            facing="left"
            xPct={74.5}
            yPct={83.5}
            reducedMotion={reducedMotion}
          />
          <BlockyCricketer
            role="umpire"
            action="idle"
            facing="right"
            xPct={42}
            yPct={72}
            reducedMotion={reducedMotion}
          />

          {/* Wicketkeeper behind striker's stumps */}
          <BlockyCricketer
            role="keeper"
            action={mood === "collapse" ? "jump" : "idle"}
            facing="right"
            xPct={25.5}
            yPct={84.5}
            reducedMotion={reducedMotion}
          />

          {/* Right-handed Batsman (yellow kit + helmet + bat) */}
          <BlockyCricketer
            role="batsman"
            action={batsmanAction}
            facing="right"
            xPct={35.5}
            yPct={84}
            reducedMotion={reducedMotion}
          />

          {/* Bowler (blue kit + red ball) */}
          <BlockyCricketer
            role="bowler"
            action={bowlerAction}
            facing="left"
            xPct={bowlerX}
            yPct={84.5}
            reducedMotion={reducedMotion}
          />

          {/* Non-Striker (yellow kit + bat at bowler's end) */}
          <BlockyCricketer
            role="nonstriker"
            action={nonStrikerAction}
            facing="left"
            xPct={nonStrikerX}
            yPct={87}
            reducedMotion={reducedMotion}
          />

          {/* Red Block Cricket Ball + Short Trail */}
          {ballPos.visible && (
            <>
              {ballTrail.map((t, i) => (
                <div
                  key={i}
                  aria-hidden="true"
                  className="pointer-events-none absolute z-40 h-[0.65%] w-[0.5%] bg-yellow-200/70"
                  style={{
                    left: `${t.x}%`,
                    top: `${t.y}%`,
                    transform: "translate(-50%, -50%)",
                  }}
                />
              ))}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute z-40 h-[0.95%] w-[0.72%] border border-[#0b0e14] bg-[#dc2626] transition-all duration-150 ease-linear"
                style={{
                  left: `${ballPos.x}%`,
                  top: `${ballPos.y}%`,
                  transform: "translate(-50%, -50%)",
                }}
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
};
