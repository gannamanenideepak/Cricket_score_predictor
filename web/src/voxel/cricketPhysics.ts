import * as THREE from "three";

export type PhysicsBattingMode = "attack" | "defense";
export type PhysicsShotId =
  | "cover"
  | "ondrive"
  | "punch"
  | "defense"
  | "pull"
  | "loft"
  | "sweep";

export type PhysicsDeliveryKind =
  | "yorker"
  | "good"
  | "bouncer"
  | "outswinger"
  | "inswinger"
  | "offspin"
  | "legspin";

export interface BallRigidBody {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  spin: THREE.Vector3; // rad/s angular velocity for Magnus & bounce bite
  bounces: number;
  lastBouncePos: THREE.Vector3 | null;
  active: boolean;
}

export interface DeliveryPhysicsConfig {
  kind: PhysicsDeliveryKind;
  label: string;
  speedKmh: number;
  releasePos: THREE.Vector3;
  initialVel: THREE.Vector3;
  spin: THREE.Vector3;
  restitution: number;
  seamTurnZ: number;
  markerColor: number;
}

export interface BatContactResult {
  contact: boolean;
  edge: boolean;
  sweetSpot: number; // 0..1
  exitVel: THREE.Vector3;
  exitSpin: THREE.Vector3;
  reason: string;
}

export const PITCH_GROUND_Y = 0.125;
export const BALL_RADIUS = 0.12;
export const GRAVITY = 4.4; // tuned for 29-unit scaled cricket pitch & readable flight time
export const AIR_DRAG = 0.012;
export const MAGNUS_COEFF = 0.0018;
export const BOUNDARY_RADIUS = 46.5;
export const STUMP_X = -14.5;
export const STUMP_HALF_WIDTH = 0.44;
export const STUMP_TOP_Y = 1.26;

/**
 * Step a cricket ball rigid body using sub-stepped semi-implicit Euler
 * at up to 240 Hz for deterministic bounce, drag, Magnus, and rolling friction.
 */
export function stepBallPhysics(
  body: BallRigidBody,
  dt: number,
  restitution = 0.68,
  seamTurnZ = 0,
  grassMode = false
): { bouncedThisStep: boolean } {
  if (!body.active || dt <= 0) return { bouncedThisStep: false };

  const subSteps = Math.max(1, Math.min(8, Math.ceil(dt / (1 / 240))));
  const h = dt / subSteps;
  let bouncedThisStep = false;

  const magnus = new THREE.Vector3();

  for (let i = 0; i < subSteps; i++) {
    const speed = body.vel.length();

    // Aerodynamic drag: F_d = -AIR_DRAG * |v| * v
    if (speed > 0.001) {
      const dragFactor = AIR_DRAG * speed;
      body.vel.x -= body.vel.x * dragFactor * h;
      body.vel.y -= body.vel.y * dragFactor * h;
      body.vel.z -= body.vel.z * dragFactor * h;
    }

    // Magnus force: F_m = MAGNUS_COEFF * (spin x vel)
    magnus.crossVectors(body.spin, body.vel).multiplyScalar(MAGNUS_COEFF);
    body.vel.addScaledVector(magnus, h);

    // Gravity
    body.vel.y -= GRAVITY * h;

    // Integrate position
    body.pos.addScaledVector(body.vel, h);

    // Ground / Pitch collision
    const floorY = PITCH_GROUND_Y + BALL_RADIUS;
    if (body.pos.y <= floorY) {
      body.pos.y = floorY;

      if (body.vel.y < -0.55) {
        bouncedThisStep = true;
        body.bounces += 1;
        body.lastBouncePos = body.pos.clone();

        const e = grassMode ? Math.min(0.56, restitution * 0.82) : restitution;
        body.vel.y = -body.vel.y * e;

        // Surface friction & spin/seam bite on first bounce
        const friction = grassMode ? 0.84 : 0.93;
        body.vel.x *= friction;
        body.vel.z *= friction;

        if (!grassMode && body.bounces === 1) {
          body.vel.z += seamTurnZ;
        }
      } else {
        // Rolling on turf
        body.vel.y = 0;
        const rollFriction = Math.exp(-(grassMode ? 1.55 : 0.85) * h);
        body.vel.x *= rollFriction;
        body.vel.z *= rollFriction;
      }
    }
  }

  return { bouncedThisStep };
}

/**
 * Check if a ball segment crosses the striker's stumps box at x = STUMP_X (-14.5).
 */
export function checkStumpCollision(
  prevPos: THREE.Vector3,
  currPos: THREE.Vector3
): boolean {
  if (prevPos.x >= STUMP_X && currPos.x <= STUMP_X) {
    const dx = prevPos.x - currPos.x;
    const t = dx > 1e-5 ? (prevPos.x - STUMP_X) / dx : 0.5;
    const hitZ = THREE.MathUtils.lerp(prevPos.z, currPos.z, t);
    const hitY = THREE.MathUtils.lerp(prevPos.y, currPos.y, t);
    return (
      Math.abs(hitZ) <= STUMP_HALF_WIDTH + BALL_RADIUS * 0.65 &&
      hitY >= PITCH_GROUND_Y &&
      hitY <= STUMP_TOP_Y + BALL_RADIUS * 0.5
    );
  }
  return false;
}

/**
 * Generate a physically realistic delivery with exact release velocity,
 * Magnus swing/drift, and pitch bounce characteristics.
 */
export function createPhysicalDelivery(
  releasePos: THREE.Vector3
): DeliveryPhysicsConfig {
  const kinds: PhysicsDeliveryKind[] = [
    "yorker",
    "good",
    "bouncer",
    "outswinger",
    "inswinger",
    "offspin",
    "legspin",
  ];
  const kind = kinds[Math.floor(Math.random() * kinds.length)];

  // Analytically compute vy so every delivery bounces ONCE at its intended cricket length
  const lineOffset = (Math.random() - 0.5) * 0.55;
  let speedKmh = 138;
  let vx = -20.5;
  let targetBounceX = -4.5;
  let targetCreaseZ = lineOffset;
  let spin = new THREE.Vector3(0, 0, 0);
  let restitution = 0.72;
  let seamTurnZ = 0;
  let label = "GOOD LENGTH";
  let markerColor = 0xfacc15;

  switch (kind) {
    case "yorker": {
      label = "YORKER";
      speedKmh = 144 + Math.round(Math.random() * 6);
      vx = -22.5;
      targetBounceX = -11.2 + Math.random() * 1.1;
      targetCreaseZ = lineOffset * 0.55;
      restitution = 0.52;
      markerColor = 0xef4444;
      break;
    }
    case "bouncer": {
      label = "BOUNCER";
      speedKmh = 142 + Math.round(Math.random() * 7);
      vx = -21.5;
      targetBounceX = 0.8 + Math.random() * 2.0;
      targetCreaseZ = lineOffset * 0.7;
      restitution = 0.92;
      markerColor = 0xf97316;
      break;
    }
    case "outswinger": {
      label = "OUTSWINGER";
      speedKmh = 136 + Math.round(Math.random() * 6);
      vx = -20.0;
      targetBounceX = -5.2 + Math.random() * 1.6;
      targetCreaseZ = 0.25 + lineOffset * 0.5;
      spin = new THREE.Vector3(0, 8.5, 0);
      restitution = 0.72;
      seamTurnZ = 0.45;
      markerColor = 0xfacc15;
      break;
    }
    case "inswinger": {
      label = "INSWINGER";
      speedKmh = 137 + Math.round(Math.random() * 6);
      vx = -20.2;
      targetBounceX = -5.2 + Math.random() * 1.6;
      targetCreaseZ = -0.15 + lineOffset * 0.5;
      spin = new THREE.Vector3(0, -8.5, 0);
      restitution = 0.72;
      seamTurnZ = -0.45;
      markerColor = 0xfacc15;
      break;
    }
    case "offspin": {
      label = "OFF-SPIN";
      speedKmh = 84 + Math.round(Math.random() * 6);
      vx = -15.2;
      targetBounceX = -6.8 + Math.random() * 1.6;
      targetCreaseZ = 0.35 + lineOffset * 0.4;
      spin = new THREE.Vector3(0, -5.0, 0);
      restitution = 0.68;
      seamTurnZ = -1.45; // crisp turn in toward stumps/leg
      markerColor = 0x38bdf8;
      break;
    }
    case "legspin": {
      label = "LEG-SPIN";
      speedKmh = 82 + Math.round(Math.random() * 6);
      vx = -14.8;
      targetBounceX = -6.8 + Math.random() * 1.6;
      targetCreaseZ = -0.25 + lineOffset * 0.4;
      spin = new THREE.Vector3(0, 5.0, 0);
      restitution = 0.70;
      seamTurnZ = 1.45; // crisp turn away toward off-stump
      markerColor = 0x38bdf8;
      break;
    }
    case "good":
    default: {
      label = "GOOD LENGTH";
      speedKmh = 136 + Math.round(Math.random() * 6);
      vx = -20.0;
      targetBounceX = -4.8 + Math.random() * 1.8;
      targetCreaseZ = lineOffset * 0.8;
      restitution = 0.74;
      seamTurnZ = (Math.random() - 0.5) * 0.35;
      markerColor = 0xfacc15;
      break;
    }
  }

  const distToBounce = Math.max(4, releasePos.x - targetBounceX);
  const tBounce = (distToBounce / Math.abs(vx)) * 1.08;
  const floorY = PITCH_GROUND_Y + BALL_RADIUS;
  const vy = (floorY - releasePos.y + 0.5 * GRAVITY * tBounce * tBounce) / tBounce;
  const totalTime = ((releasePos.x + 12.8) / Math.abs(vx)) * 1.12;
  const vz = (targetCreaseZ - releasePos.z) / Math.max(0.5, totalTime);

  return {
    kind,
    label,
    speedKmh,
    releasePos: releasePos.clone(),
    initialVel: new THREE.Vector3(vx, vy, vz),
    spin,
    restitution,
    seamTurnZ,
    markerColor,
  };
}

/**
 * Predict the exact first bounce point on the pitch for the pitch marker.
 */
export function predictFirstBounce(
  config: DeliveryPhysicsConfig
): THREE.Vector3 {
  const sim: BallRigidBody = {
    pos: config.releasePos.clone(),
    vel: config.initialVel.clone(),
    spin: config.spin.clone(),
    bounces: 0,
    lastBouncePos: null,
    active: true,
  };

  for (let i = 0; i < 240; i++) {
    const res = stepBallPhysics(sim, 1 / 120, config.restitution, config.seamTurnZ, false);
    if (res.bouncedThisStep) {
      return sim.pos.clone();
    }
    if (sim.pos.x < STUMP_X - 2) break;
  }
  return new THREE.Vector3(-4, PITCH_GROUND_Y + 0.04, 0);
}

interface ShotReachProfile {
  reachZOffset: number; // relative to strikerZ (+Z = off, -Z = leg)
  idealHeight: number;
  widthTol: number;
  heightTol: number;
  baseAzimuthRad: number; // 0 = straight +X, + = off-side (+Z), - = leg-side (-Z)
  elevationDeg: number;
  powerFactor: number;
}

const SHOT_PROFILES: Record<PhysicsShotId, ShotReachProfile> = {
  cover: {
    reachZOffset: 0.35,
    idealHeight: 0.58,
    widthTol: 0.85,
    heightTol: 0.72,
    baseAzimuthRad: 0.62,
    elevationDeg: 14,
    powerFactor: 1.05,
  },
  ondrive: {
    reachZOffset: -0.22,
    idealHeight: 0.54,
    widthTol: 0.8,
    heightTol: 0.7,
    baseAzimuthRad: -0.35,
    elevationDeg: 12,
    powerFactor: 1.0,
  },
  punch: {
    reachZOffset: 0.18,
    idealHeight: 0.92,
    widthTol: 0.85,
    heightTol: 0.78,
    baseAzimuthRad: 0.42,
    elevationDeg: 10,
    powerFactor: 0.96,
  },
  defense: {
    reachZOffset: 0.0,
    idealHeight: 0.68,
    widthTol: 1.05,
    heightTol: 0.9,
    baseAzimuthRad: 0.12,
    elevationDeg: 3,
    powerFactor: 0.38,
  },
  pull: {
    reachZOffset: -0.15,
    idealHeight: 1.38,
    widthTol: 0.95,
    heightTol: 0.75,
    baseAzimuthRad: -1.05,
    elevationDeg: 24,
    powerFactor: 1.15,
  },
  loft: {
    reachZOffset: 0.05,
    idealHeight: 0.7,
    widthTol: 0.82,
    heightTol: 0.75,
    baseAzimuthRad: 0.04,
    elevationDeg: 32,
    powerFactor: 1.18,
  },
  sweep: {
    reachZOffset: -0.28,
    idealHeight: 0.42,
    widthTol: 0.9,
    heightTol: 0.68,
    baseAzimuthRad: -1.15,
    elevationDeg: 20,
    powerFactor: 1.02,
  },
};

/**
 * Evaluate real 3D bat-vs-ball contact physics using batsman crease position
 * (strikerZ), ball position at swing time, timing gauge accuracy, and mode.
 */
export function resolveBatBallContact(params: {
  ballPos: THREE.Vector3;
  ballVel: THREE.Vector3;
  strikerX: number;
  strikerZ: number;
  shot: PhysicsShotId;
  mode: PhysicsBattingMode;
  timingProgress: number;
  perfectZone: { start: number; end: number };
}): BatContactResult {
  const {
    ballPos,
    ballVel,
    strikerX,
    strikerZ,
    shot,
    mode,
    timingProgress,
    perfectZone,
  } = params;

  const profile = SHOT_PROFILES[shot];

  // Distance along X from the striker's hitting plane
  const xDist = Math.abs(ballPos.x - strikerX);
  const inTimingWindow =
    timingProgress >= 0.4 && timingProgress <= 0.99 && xDist <= 10.5;

  if (!inTimingWindow) {
    return {
      contact: false,
      edge: false,
      sweetSpot: 0,
      exitVel: ballVel.clone(),
      exitSpin: new THREE.Vector3(),
      reason:
        timingProgress < perfectZone.start
          ? "Swung too early!"
          : "Late on the ball!",
    };
  }

  // Lateral & vertical alignment between bat sweet-spot and actual ball position
  const batZ = strikerZ + profile.reachZOffset;
  const dz = ballPos.z - batZ;
  const dy = ballPos.y - profile.idealHeight;

  const zErr = Math.abs(dz) / profile.widthTol;
  const yErr = Math.abs(dy) / profile.heightTol;
  const spatialErr = Math.sqrt(zErr * zErr * 0.65 + yErr * yErr * 0.35);

  if (spatialErr > 1.28) {
    return {
      contact: false,
      edge: false,
      sweetSpot: 0,
      exitVel: ballVel.clone(),
      exitSpin: new THREE.Vector3(),
      reason:
        Math.abs(dz) > profile.widthTol
          ? "Too far from the line — adjust left/right!"
          : "Wrong shot for this height",
    };
  }

  // Timing accuracy [0..1]
  const zoneMid = (perfectZone.start + perfectZone.end) * 0.5;
  const zoneHalf = (perfectZone.end - perfectZone.start) * 0.5;
  const timingDist = Math.abs(timingProgress - zoneMid);
  const timingScore =
    timingDist <= zoneHalf
      ? 1.0
      : Math.max(0.15, 1.0 - (timingDist - zoneHalf) / 0.32);

  const sweetSpot = THREE.MathUtils.clamp(
    timingScore * (1.0 - spatialErr * 0.45),
    0.1,
    1.0
  );

  // Faint outside edge if spatial alignment is poor in attack mode
  const isEdge = mode === "attack" && spatialErr > 0.92 && shot !== "defense";

  // Exit speed & elevation driven by Attack vs Defense mode + sweetSpot + incoming pace
  const incomingPace = Math.min(24, ballVel.length());
  let exitSpeed = 12;
  let elevDeg = profile.elevationDeg;
  let azimuth = profile.baseAzimuthRad + (dz * 0.35);

  if (mode === "defense") {
    // Defense mode caps exit speed so ball stays inside boundary (0, 1, or 2 runs)
    if (shot === "defense") {
      exitSpeed = 5.5 + sweetSpot * 6.5;
      elevDeg = 2;
    } else {
      exitSpeed = 11.0 + sweetSpot * 10.5;
      elevDeg = Math.min(12, profile.elevationDeg * 0.55);
    }
  } else {
    // Attack mode transfers full bat speed + incoming momentum
    if (shot === "defense") {
      exitSpeed = 6.5 + sweetSpot * 7.0;
      elevDeg = 3;
    } else if (isEdge) {
      exitSpeed = 14.0 + incomingPace * 0.22;
      elevDeg = 32;
      azimuth = dz >= 0 ? Math.PI - 0.55 : -Math.PI + 0.55; // edge behind toward slip/keeper
    } else {
      exitSpeed = (15.5 + incomingPace * 0.3 + sweetSpot * 15.0) * profile.powerFactor;
      elevDeg =
        sweetSpot > 0.78
          ? profile.elevationDeg + (shot === "loft" || shot === "pull" ? 6 : 2)
          : profile.elevationDeg * 0.85;
    }
  }

  const elevRad = THREE.MathUtils.degToRad(elevDeg);
  const horiz = exitSpeed * Math.cos(elevRad);
  const exitVel = new THREE.Vector3(
    horiz * Math.cos(azimuth),
    exitSpeed * Math.sin(elevRad),
    horiz * Math.sin(azimuth)
  );

  const exitSpin = new THREE.Vector3(0, (Math.random() - 0.5) * 8, 0);

  return {
    contact: true,
    edge: isEdge,
    sweetSpot,
    exitVel,
    exitSpin,
    reason: isEdge ? "Thick outside edge!" : "Clean bat contact",
  };
}
