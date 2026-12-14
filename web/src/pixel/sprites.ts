// Uniform-grid 12-16 art-pixel character sprites with 1-pixel dark outline (#0b0e14).
// Drawn at 1:1 scale on the 480x270 canvas so every pixel matches the background.

export type SpriteKey =
  | "batsman_idle"
  | "batsman_tap"
  | "batsman_shot"
  | "batsman_celebrate"
  | "bowler_idle"
  | "bowler_run0"
  | "bowler_run1"
  | "bowler_deliver"
  | "keeper"
  | "umpire"
  | "fielder_0"
  | "fielder_1";

// Legend:
// O = #0b0e14 (1px outline)
// B = #1e3a8a (helmet/dark blue)
// G = #94a3b8 (helmet grille/shade)
// S = #e0ac69 (skin)
// Y = #eab308 (batsman yellow jersey)
// L = #fef08a (yellow highlight)
// A = #2563eb (fielder/bowler blue jersey)
// W = #f8fafc (white pads/umpire coat)
// P = #cbd5e1 (trousers shade)
// K = #d97706 (bat willow)
// C = #1e293b (cap/dark trousers)
// H = #f1f5f9 (umpire hat)

const MAPS: Record<SpriteKey, string[]> = {
  // 11x15 right-handed batsman facing RIGHT
  batsman_idle: [
    "...OOOO....",
    "..OBBBBO...",
    "..OBSSGO...",
    "...OSSO....",
    "..OYYYYO...",
    ".OYYLYYYO..",
    ".OYOYYOYO..",
    "...OYYO.OO.",
    "..OWWWWO.K.",
    "..OPOOPO.K.",
    "..OWOOWO.K.",
    "..OWOOWOOK.",
    "..OBOOBO.O.",
    "...O..O....",
  ],
  batsman_tap: [
    "...OOOO....",
    "..OBBBBO...",
    "..OBSSGO...",
    "...OSSO....",
    "..OYYYYO...",
    ".OYYLYYYO..",
    ".OYOYYOYO..",
    "...OYYO....",
    "..OWWWWO.O.",
    "..OPOOPOOK.",
    "..OWOOWO.K.",
    "..OWOOWO.K.",
    "..OBOOBO.O.",
    "...O..O....",
  ],
  batsman_shot: [
    "...OOOO....",
    "..OBBBBO...",
    "..OBSSGO...",
    "...OSSO....",
    "..OYYYYO.OO",
    ".OYYLYYYOKK",
    ".OYOYYOWKO.",
    "...OYYOO...",
    "..OWWWWO...",
    "..OPOOPO...",
    "..OWOOWO...",
    "..OWOOWO...",
    "..OBOOBO...",
    "...O..O....",
  ],
  batsman_celebrate: [
    ".O.OOOO.O..",
    ".OOBBBBOO..",
    ".OOBSSGOO..",
    "..OOSSOO...",
    "..OYYYYO...",
    "...YLYY....",
    "...OYYO.K..",
    "...OYYO.K..",
    "..OWWWWO...",
    "..OPOOPO...",
    "..OWOOWO...",
    "..OWOOWO...",
    "..OBOOBO...",
    "...O..O....",
  ],
  // Bowler (right end, facing LEFT)
  bowler_idle: [
    "...OOOO....",
    "..OCCCCO...",
    "..OSSSSO...",
    "...OSSO....",
    "..OAAAAO...",
    ".OAAAAAAO..",
    ".OAOAAOAO..",
    "...OAAO....",
    "..OPPPPO...",
    "..OPOOPO...",
    "..OPOOPO...",
    "..OWOOWO...",
    "..OCOOOCO..",
    "...O..O....",
  ],
  bowler_run0: [
    "...OOOO....",
    "..OCCCCO...",
    "..OSSSSO...",
    "...OSSO....",
    "..OAAAAO...",
    ".OAAAAAAO..",
    ".OAOAAOAO..",
    "...OAAO....",
    "..OPPPPO...",
    ".OPO..OPO..",
    ".OWO...OWO.",
    ".OCO...OCO.",
    "..O.....O..",
    "...........",
  ],
  bowler_run1: [
    "...OOOO....",
    "..OCCCCO...",
    "..OSSSSO...",
    "...OSSO....",
    "..OAAAAO...",
    ".OAAAAAAO..",
    "..OOAAOO...",
    "...OAAO....",
    "..OPPPPO...",
    "...OPOPO...",
    "..OPO.OPO..",
    "..OWO.OWO..",
    "..OCO.OCO..",
    "...O...O...",
  ],
  bowler_deliver: [
    ".OO.OOOO...",
    "OAAOCCCCO..",
    ".OAOSSSSO..",
    "..OOSSO....",
    "..OAAAAO...",
    "...AAAAAO..",
    "...OAAO.O..",
    "...OAAO....",
    "..OPPPPO...",
    ".OPO..OPO..",
    ".OWO..OWO..",
    ".OCO..OCO..",
    "..O....O...",
    "...........",
  ],
  // Wicketkeeper crouching (left, facing RIGHT)
  keeper: [
    "...........",
    "...........",
    "...OOOO....",
    "..OBBBBO...",
    "..OBSSGO...",
    "...OSSO....",
    "..OAAAAO...",
    ".OAAAAAAO..",
    ".OAOAAOWO..",
    "..OPPPPPO..",
    ".OPO..OPO..",
    ".OWO..OWO..",
    ".OBO..OBO..",
    "..O....O...",
  ],
  // Umpire in white coat & hat
  umpire: [
    "..OOOOOO...",
    ".OHHHHHHO..",
    "..OSSSSO...",
    "...OSSO....",
    "..OWWWWO...",
    ".OWWWWWWO..",
    ".OWOWWOWO..",
    "...OWWO....",
    "..OCCCCO...",
    "..OCOOCO...",
    "..OCOOCO...",
    "..OCOOCO...",
    "..OBOOBO...",
    "...O..O....",
  ],
  // Outfield fielders
  fielder_0: [
    "...OOOO....",
    "..OCCCCO...",
    "..OSSSSO...",
    "...OSSO....",
    "..OAAAAO...",
    ".OAAAAAAO..",
    ".OAOAAOAO..",
    "...OAAO....",
    "..OPPPPO...",
    "..OPOOPO...",
    "..OPOOPO...",
    "..OWOOWO...",
    "..OCOOOCO..",
    "...O..O....",
  ],
  fielder_1: [
    "...........",
    "...OOOO....",
    "..OCCCCO...",
    "..OSSSSO...",
    "...OSSO....",
    "..OAAAAO...",
    ".OAAAAAAO..",
    ".OAOAAOAO..",
    "...OAAO....",
    "..OPPPPO...",
    ".OPO..OPO..",
    ".OWO..OWO..",
    ".OCO..OCO..",
    "..O....O...",
  ],
};

const COLOR_MAP: Record<string, string> = {
  O: "#0b0e14",
  B: "#1e3a8a",
  G: "#94a3b8",
  S: "#e0ac69",
  Y: "#eab308",
  L: "#fef08a",
  A: "#2563eb",
  W: "#f8fafc",
  P: "#cbd5e1",
  K: "#d97706",
  C: "#1e293b",
  H: "#f1f5f9",
};

export type SpriteAtlas = Record<SpriteKey, HTMLCanvasElement>;

export function createSpriteAtlas(): SpriteAtlas {
  const atlas = {} as SpriteAtlas;
  (Object.keys(MAPS) as SpriteKey[]).forEach((key) => {
    const rows = MAPS[key];
    const h = rows.length;
    const w = rows[0].length;
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d")!;
    for (let y = 0; y < h; y++) {
      const row = rows[y];
      for (let x = 0; x < w; x++) {
        const ch = row[x];
        if (ch !== "." && COLOR_MAP[ch]) {
          ctx.fillStyle = COLOR_MAP[ch];
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
    atlas[key] = c;
  });
  return atlas;
}
