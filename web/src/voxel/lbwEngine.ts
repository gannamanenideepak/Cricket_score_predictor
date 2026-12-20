/**
 * Deterministic MCC Law 36 LBW State Machine & Hawk-Eye Trajectory Projection.
 *
 * Coordinate system (aligned with stadiumBuilder.ts / StadiumScene3D.tsx):
 *   - Striker's middle stump base: (x = -10.5, y = 0, z = 0)
 *   - Bowler bowls from +X towards -X
 *   - Right-handed batsman faces +X:
 *       -Z = Leg side
 *       +Z = Off side
 *   - Stump half-width: 0.40 (covers -0.36..+0.36 stump centers + ball radius)
 *   - Stump top: 1.20
 */

export const STRIKER_STUMP_X = -10.5;
export const STUMP_HALF_WIDTH = 0.40;
export const STUMP_TOP_Y = 1.20;
export const PITCH_OUTSIDE_LEG_Z = -0.40;
export const BALL_RADIUS = 0.08;
export const BALL_DIAMETER = BALL_RADIUS * 2;
export const DEFAULT_GRAVITY_Y = -9.81;

export type OnFieldDecision = "OUT" | "NOT_OUT";
export type PitchingZone = "OUTSIDE_LEG" | "IN_LINE" | "OUTSIDE_OFF";
export type ImpactZone = "OUTSIDE_LEG" | "IN_LINE" | "OUTSIDE_OFF";
export type WicketsStatus = "HITTING" | "UMPIRES_CALL" | "MISSING";
export type DRSVerdict = "OUT" | "NOT_OUT" | "UMPIRES_CALL";

export interface LBWDeliveryInput {
  /** Delivery legality: true if front-foot or waist-high no-ball */
  isNoBall: boolean;
  /** True if ball struck bat or glove before hitting pad */
  hitBatBeforePad: boolean;
  /** True if the striker offered a genuine shot */
  isPlayingShot: boolean;
  /** Z-coordinate where the ball pitched (-Z = leg side, +Z = off side) */
  pitchZ: number;
  /** Optional X-coordinate where the ball pitched */
  pitchX?: number;
  /** Impact coordinates where ball struck pad */
  impactX: number;
  impactY: number;
  impactZ: number;
  /** Velocity at impact (units/s; vx < 0 towards striker stumps) */
  vx: number;
  vy: number;
  vz: number;
  /** Lateral spin/seam turn acceleration in Z (units/s^2) */
  spinTurnAccelZ?: number;
  /** Gravity acceleration in Y (defaults to -9.81) */
  gravityY?: number;
  /** On-field umpire's original call */
  onFieldDecision: OnFieldDecision;
}

export interface TrajectoryPoint {
  x: number;
  y: number;
  z: number;
  t: number;
}

export interface ProjectedStumpImpact {
  x: number;
  y: number;
  z: number;
  t: number;
  /** Fraction (0..1) of ball diameter overlapping the stump target */
  hitFraction: number;
}

export interface LBWResult {
  pitching: PitchingZone;
  impact: ImpactZone;
  wickets: WicketsStatus;
  onFieldDecision: OnFieldDecision;
  drsVerdict: DRSVerdict;
  overturned: boolean;
  reason: string;
  projectedAtStumps: ProjectedStumpImpact;
  trajectory: TrajectoryPoint[];
  decidingStep: 1 | 2 | 3 | 4 | 5 | 6;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function classifyPitchingZone(pitchZ: number): PitchingZone {
  if (pitchZ < PITCH_OUTSIDE_LEG_Z) return "OUTSIDE_LEG";
  if (pitchZ > STUMP_HALF_WIDTH) return "OUTSIDE_OFF";
  return "IN_LINE";
}

export function classifyImpactZone(impactZ: number): ImpactZone {
  if (impactZ < -STUMP_HALF_WIDTH) return "OUTSIDE_LEG";
  if (impactZ > STUMP_HALF_WIDTH) return "OUTSIDE_OFF";
  return "IN_LINE";
}

/**
 * Computes the fraction (0..1) of the ball's diameter hitting the stump target
 * at x = STRIKER_STUMP_X (z in [-0.40, +0.40], y in [0, 1.20]).
 *
 * - >= 0.50 => HITTING (ball center is inside or at stump-line boundary)
 * - > 0 && < 0.50 => UMPIRES_CALL (less than 50% of ball diameter hits stumps)
 * - 0 => MISSING
 */
export function computeStumpHitFraction(projY: number, projZ: number): number {
  const overlapZ = clamp(
    (STUMP_HALF_WIDTH + BALL_RADIUS - Math.abs(projZ)) / BALL_DIAMETER,
    0,
    1
  );
  const overlapTop = clamp(
    (STUMP_TOP_Y + BALL_RADIUS - projY) / BALL_DIAMETER,
    0,
    1
  );
  const overlapBottom = clamp(
    (projY + BALL_RADIUS) / BALL_DIAMETER,
    0,
    1
  );
  const overlapY = Math.min(overlapTop, overlapBottom);
  return Math.min(overlapZ, overlapY);
}

export function classifyWickets(hitFraction: number): WicketsStatus {
  if (hitFraction >= 0.5) return "HITTING";
  if (hitFraction > 0) return "UMPIRES_CALL";
  return "MISSING";
}

/**
 * Projects the ball's forward trajectory from (impactX, impactY, impactZ)
 * to the striker's stumps at x = -10.5 using gravity & spin/seam turn.
 */
export function projectHawkEyeTrajectory(
  input: Pick<
    LBWDeliveryInput,
    "impactX" | "impactY" | "impactZ" | "vx" | "vy" | "vz" | "spinTurnAccelZ" | "gravityY"
  >,
  steps = 24
): { projectedAtStumps: ProjectedStumpImpact; trajectory: TrajectoryPoint[] } {
  const gravityY = input.gravityY ?? DEFAULT_GRAVITY_Y;
  const spinAccelZ = input.spinTurnAccelZ ?? 0;

  // Ball travels towards -X; guard against non-negative vx or already past stumps
  const effectiveVx = input.vx < -0.05 ? input.vx : -0.05;
  const totalT =
    input.impactX > STRIKER_STUMP_X
      ? (STRIKER_STUMP_X - input.impactX) / effectiveVx
      : 0;

  const trajectory: TrajectoryPoint[] = [];
  const sampleCount = Math.max(2, steps);

  for (let i = 0; i <= sampleCount; i++) {
    const t = (i / sampleCount) * totalT;
    const x = input.impactX + effectiveVx * t;
    const rawY = input.impactY + input.vy * t + 0.5 * gravityY * t * t;
    const y = Math.max(0, rawY);
    const z = input.impactZ + input.vz * t + 0.5 * spinAccelZ * t * t;
    trajectory.push({ x, y, z, t });
  }

  const end = trajectory[trajectory.length - 1];
  const hitFraction = computeStumpHitFraction(end.y, end.z);

  return {
    projectedAtStumps: {
      x: STRIKER_STUMP_X,
      y: end.y,
      z: end.z,
      t: totalT,
      hitFraction,
    },
    trajectory,
  };
}

/**
 * Evaluates a delivery through the sequential MCC Law 36 LBW validation pipeline
 * and simulates On-Field Decision vs DRS Review.
 */
export function evaluateLBW(input: LBWDeliveryInput): LBWResult {
  const pitching = classifyPitchingZone(input.pitchZ);
  const impact = classifyImpactZone(input.impactZ);
  const { projectedAtStumps, trajectory } = projectHawkEyeTrajectory(input);
  const wickets = classifyWickets(projectedAtStumps.hitFraction);
  const { onFieldDecision } = input;

  // Step 1: Delivery legality (!isNoBall)
  if (input.isNoBall) {
    return {
      pitching,
      impact,
      wickets,
      onFieldDecision,
      drsVerdict: "NOT_OUT",
      overturned: onFieldDecision === "OUT",
      reason: "Law 36.1: Delivery is a No Ball — batsman cannot be out LBW.",
      projectedAtStumps,
      trajectory,
      decidingStep: 1,
    };
  }

  // Step 2: Bat/glove priority (!hitBatBeforePad)
  if (input.hitBatBeforePad) {
    return {
      pitching,
      impact,
      wickets,
      onFieldDecision,
      drsVerdict: "NOT_OUT",
      overturned: onFieldDecision === "OUT",
      reason: "Law 36.1.2: Ball struck bat/glove before pad (inside edge).",
      projectedAtStumps,
      trajectory,
      decidingStep: 2,
    };
  }

  // Step 3: Pitching zone (pitchZ < -0.40 = pitched outside leg -> NOT_OUT)
  if (pitching === "OUTSIDE_LEG") {
    return {
      pitching,
      impact,
      wickets,
      onFieldDecision,
      drsVerdict: "NOT_OUT",
      overturned: onFieldDecision === "OUT",
      reason: "Law 36.1.3: Ball pitched outside leg stump.",
      projectedAtStumps,
      trajectory,
      decidingStep: 3,
    };
  }

  // Step 4: Shot offered & outside-off impact
  // - impactZ > 0.40 && isPlayingShot => outside off while playing a shot => NOT_OUT
  if (impact === "OUTSIDE_OFF" && input.isPlayingShot) {
    return {
      pitching,
      impact,
      wickets,
      onFieldDecision,
      drsVerdict: "NOT_OUT",
      overturned: onFieldDecision === "OUT",
      reason: "Law 36.1.4: Impact was outside off stump while offering a genuine shot.",
      projectedAtStumps,
      trajectory,
      decidingStep: 4,
    };
  }

  // Step 5: Impact zone (impactZ < -0.40 => outside leg => NOT_OUT)
  if (impact === "OUTSIDE_LEG") {
    return {
      pitching,
      impact,
      wickets,
      onFieldDecision,
      drsVerdict: "NOT_OUT",
      overturned: onFieldDecision === "OUT",
      reason: "Law 36.1.4: Impact was outside leg stump.",
      projectedAtStumps,
      trajectory,
      decidingStep: 5,
    };
  }

  // Step 6: Forward trajectory projection to stumps (x = -10.5)
  if (wickets === "MISSING") {
    return {
      pitching,
      impact,
      wickets,
      onFieldDecision,
      drsVerdict: "NOT_OUT",
      overturned: onFieldDecision === "OUT",
      reason: "Law 36.1.5: Projected trajectory misses the stumps.",
      projectedAtStumps,
      trajectory,
      decidingStep: 6,
    };
  }

  if (wickets === "UMPIRES_CALL") {
    return {
      pitching,
      impact,
      wickets,
      onFieldDecision,
      drsVerdict: "UMPIRES_CALL",
      overturned: false,
      reason: `Umpire's Call: ${Math.round(projectedAtStumps.hitFraction * 100)}% of ball diameter hits stumps (<50% threshold); on-field ${onFieldDecision} stands.`,
      projectedAtStumps,
      trajectory,
      decidingStep: 6,
    };
  }

  // wickets === "HITTING" (>= 50% ball diameter hits stumps)
  return {
    pitching,
    impact,
    wickets,
    onFieldDecision,
    drsVerdict: "OUT",
    overturned: onFieldDecision === "NOT_OUT",
    reason:
      impact === "OUTSIDE_OFF" && !input.isPlayingShot
        ? "Law 36.2: No shot offered outside off, ball projected to hit stumps (>=50%)."
        : "Law 36.1: Pitched in line/outside off, impact in line, ball projected to hit stumps (>=50%).",
    projectedAtStumps,
    trajectory,
    decidingStep: 6,
  };
}
