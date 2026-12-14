// Cohesive 24-color pixel-art palette with 3-tone shading and dark outline

export const PALETTE = {
  // Outline & Deep Shadow
  outline: "#0b0e14",
  shadow: "#111622",

  // Sky (Night default + Day)
  skyNightTop: "#060b1a",
  skyNightMid: "#0d1936",
  skyNightLow: "#182c56",
  skyDayTop: "#2563eb",
  skyDayMid: "#60a5fa",
  skyDayLow: "#bae6fd",

  // Clouds & Moon/Sun
  cloudLight: "#f1f5f9",
  cloudShade: "#94a3b8",
  glowWarm: "#fef08a",
  sunGold: "#facc15",

  // Stadium Concrete / Roof (3-tone)
  concreteLight: "#64748b",
  concreteMid: "#334155",
  concreteDark: "#1e293b",

  // Turf (3-tone night & day)
  grassNightDark: "#0d2614",
  grassNightMid: "#14381c",
  grassNightLit: "#225a2b",
  grassDayDark: "#2b611a",
  grassDayMid: "#3c7d24",
  grassDayLit: "#4fa331",

  // Pitch Sandy Strip (3-tone)
  pitchDark: "#8f6b3e",
  pitchMid: "#b88f58",
  pitchLight: "#dec08c",

  // Scoreboard & Accents
  boardBg: "#111c14",
  boardTrim: "#2d5a34",
  teamYellow: "#eab308",
  teamBlue: "#2563eb",
  redBall: "#dc2626",
  orange: "#f97316",
  white: "#f8fafc",
} as const;

export function bayerDither(x: number, y: number, ratio: number): boolean {
  const m = [
    [0, 2],
    [3, 1],
  ];
  return ratio > (m[y & 1][x & 1] + 0.5) / 4;
}
