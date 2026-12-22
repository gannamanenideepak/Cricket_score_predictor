export type CricketFormat = "ipl" | "t20" | "odi";

export type ModelType = "lstm" | "rf" | "lr";

export interface MatchInput {
  runs: number;
  wickets: number;
  overs: number;
  striker: number;
  non_striker: number;
}

export interface LstmExtras {
  venue: string;
  runs_last_5: number;
  wickets_last_5: number;
}

export interface AlgorithmBenchmark {
  id: ModelType;
  name: string;
  hyperparams: string;
  is_active: boolean;
  r2: number;
  mae: number;
  rmse: number;
  acc10: number;
  acc20: number;
}

export interface T20ComparisonResponse {
  dataset: string;
  split: string;
  train_samples: number;
  test_samples: number;
  best_algorithm: string;
  algorithms: AlgorithmBenchmark[];
}

export const MODEL_OPTIONS: Array<{
  id: ModelType;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    id: "lstm",
    label: "LSTM",
    shortLabel: "LSTM",
    description: "Sequence LSTM · 20-ball + Stadium RR + Last 5 ov",
  },
  {
    id: "rf",
    label: "Random Forest",
    shortLabel: "RF",
    description: "80 trees · 5 base match-state features",
  },
  {
    id: "lr",
    label: "Linear Regression",
    shortLabel: "LR",
    description: "OLS linear baseline · 5 base features",
  },
];

export const DEFAULT_VENUES: string[] = [
  "Wankhede Stadium",
  "M Chinnaswamy Stadium",
  "Eden Gardens",
  "MA Chidambaram Stadium, Chepauk",
  "Feroz Shah Kotla",
  "Rajiv Gandhi International Stadium, Uppal",
  "Sawai Mansingh Stadium",
  "Punjab Cricket Association Stadium, Mohali",
];

export const SAVED_T20_COMPARISON: T20ComparisonResponse = {
  dataset: "IPL + T20I (781 matches, 95,981 ball-by-ball rows)",
  split: "Unseen match-level split (624 train / 157 test matches, overs >= 5.0)",
  train_samples: 57065,
  test_samples: 14445,
  best_algorithm: "Sequence LSTM",
  algorithms: [
    {
      id: "lstm",
      name: "Sequence LSTM",
      hyperparams: "20-ball sequence + Stadium RR",
      is_active: true,
      r2: 66.78,
      mae: 11.76,
      rmse: 15.48,
      acc10: 53.13,
      acc20: 82.31,
    },
    {
      id: "rf",
      name: "Random Forest",
      hyperparams: "80 trees, max_depth=16 (5 base features)",
      is_active: false,
      r2: 66.12,
      mae: 11.64,
      rmse: 15.63,
      acc10: 53.9,
      acc20: 82.08,
    },
    {
      id: "lr",
      name: "Linear Regression",
      hyperparams: "OLS + StandardScaler (5 base features)",
      is_active: false,
      r2: 65.7,
      mae: 12.07,
      rmse: 15.73,
      acc10: 51.77,
      acc20: 81.5,
    },
  ],
};

export interface PredictResponse {
  predicted: number;
  min_score: number;
  max_score: number;
  crr: number;
  crr_projection: number;
  remaining_overs: number;
  remaining_runs: number;
  balls_left: number;
  runs_per_remaining_over: number;
}

export interface FormatMetrics {
  r2: number;
  acc10: number;
  acc20: number;
  mae: number;
  samples: number;
  name: string;
  max_overs: number;
  par_score: number;
  feature_importances: Record<keyof MatchInput, number>;
}

export type AllMetricsResponse = Record<CricketFormat, FormatMetrics>;

export interface PresetScenario {
  id: string;
  label: string;
  description: string;
  input: MatchInput;
  savedIplResult: PredictResponse;
  mood: "calm" | "steady" | "boundary" | "collapse" | "explosive";
}

export const FORMAT_CONFIG: Record<
  CricketFormat,
  { label: string; shortLabel: string; maxOvers: number; parScore: number; datasetNote: string }
> = {
  ipl: {
    label: "IPL (20 Overs)",
    shortLabel: "IPL",
    maxOvers: 20,
    parScore: 161,
    datasetNote: "76,014 rows · 617 matches · 2008–2017",
  },
  t20: {
    label: "T20I (20 Overs)",
    shortLabel: "T20I",
    maxOvers: 20,
    parScore: 159,
    datasetNote: "19,967 rows · 164 matches · 2005–2009",
  },
  odi: {
    label: "ODI (50 Overs)",
    shortLabel: "ODI",
    maxOvers: 50,
    parScore: 256,
    datasetNote: "22,656 rows · 75 matches · 2006–2007",
  },
};

export const PRESET_SCENARIOS: PresetScenario[] = [
  {
    id: "early",
    label: "Early game",
    description: "45/1 in 5.2 ov — brisk powerplay start",
    input: { runs: 45, wickets: 1, overs: 5.2, striker: 24, non_striker: 15 },
    savedIplResult: {
      predicted: 176,
      min_score: 167,
      max_score: 185,
      crr: 8.44,
      crr_projection: 169,
      remaining_overs: 14.7,
      remaining_runs: 131,
      balls_left: 88,
      runs_per_remaining_over: 8.93,
    },
    mood: "steady",
  },
  {
    id: "mid",
    label: "Mid game",
    description: "105/2 in 12.3 ov — set pair building",
    input: { runs: 105, wickets: 2, overs: 12.3, striker: 52, non_striker: 36 },
    savedIplResult: {
      predicted: 184,
      min_score: 180,
      max_score: 188,
      crr: 8.4,
      crr_projection: 168,
      remaining_overs: 7.5,
      remaining_runs: 79,
      balls_left: 45,
      runs_per_remaining_over: 10.53,
    },
    mood: "steady",
  },
  {
    id: "death",
    label: "Death overs",
    description: "158/3 in 16.2 ov — launchpad set",
    input: { runs: 158, wickets: 3, overs: 16.2, striker: 72, non_striker: 30 },
    savedIplResult: {
      predicted: 192,
      min_score: 188,
      max_score: 196,
      crr: 9.67,
      crr_projection: 193,
      remaining_overs: 3.7,
      remaining_runs: 34,
      balls_left: 22,
      runs_per_remaining_over: 9.27,
    },
    mood: "boundary",
  },
  {
    id: "collapse",
    label: "Collapse",
    description: "38/4 in 6.4 ov — top order blown away",
    input: { runs: 38, wickets: 4, overs: 6.4, striker: 14, non_striker: 8 },
    savedIplResult: {
      predicted: 125,
      min_score: 117,
      max_score: 133,
      crr: 5.7,
      crr_projection: 114,
      remaining_overs: 13.3,
      remaining_runs: 87,
      balls_left: 80,
      runs_per_remaining_over: 6.53,
    },
    mood: "collapse",
  },
  {
    id: "big_hitting",
    label: "Big hitting",
    description: "178/2 in 15.0 ov — 200+ blitz on",
    input: { runs: 178, wickets: 2, overs: 15.0, striker: 88, non_striker: 54 },
    savedIplResult: {
      predicted: 235,
      min_score: 231,
      max_score: 239,
      crr: 11.87,
      crr_projection: 237,
      remaining_overs: 5.0,
      remaining_runs: 57,
      balls_left: 30,
      runs_per_remaining_over: 11.4,
    },
    mood: "explosive",
  },
];

export const FALLBACK_METRICS: AllMetricsResponse = {
  ipl: {
    r2: 66.29,
    acc10: 60.38,
    acc20: 82.5,
    mae: 11.42,
    samples: 76014,
    name: "IPL (Indian Premier League)",
    max_overs: 20,
    par_score: 161,
    feature_importances: {
      runs: 0.3386,
      striker: 0.2623,
      wickets: 0.1746,
      overs: 0.1437,
      non_striker: 0.0807,
    },
  },
  t20: {
    r2: 76.69,
    acc10: 67.59,
    acc20: 84.88,
    mae: 10.31,
    samples: 19967,
    name: "T20 International (T20I)",
    max_overs: 20,
    par_score: 159,
    feature_importances: {
      runs: 0.3391,
      striker: 0.2553,
      wickets: 0.1754,
      overs: 0.1477,
      non_striker: 0.0825,
    },
  },
  odi: {
    r2: 88.87,
    acc10: 73.99,
    acc20: 85.79,
    mae: 9.81,
    samples: 22656,
    name: "ODI (One Day International)",
    max_overs: 50,
    par_score: 256,
    feature_importances: {
      runs: 0.3295,
      wickets: 0.2241,
      striker: 0.1936,
      overs: 0.1663,
      non_striker: 0.0864,
    },
  },
};

export type ValidationErrors = Partial<Record<keyof MatchInput, string>>;

export type LstmValidationErrors = Partial<Record<"runs_last_5" | "wickets_last_5", string>>;

export function validateLstmExtras(input: MatchInput, extras: LstmExtras): LstmValidationErrors {
  const errors: LstmValidationErrors = {};
  if (!Number.isInteger(extras.runs_last_5) || extras.runs_last_5 < 0) {
    errors.runs_last_5 = "Last 5 ov runs must be a non-negative integer.";
  } else if (Number.isInteger(input.runs) && extras.runs_last_5 > input.runs) {
    errors.runs_last_5 = `Last 5 ov runs (${extras.runs_last_5}) cannot exceed total runs (${input.runs}).`;
  }

  if (!Number.isInteger(extras.wickets_last_5) || extras.wickets_last_5 < 0 || extras.wickets_last_5 > 10) {
    errors.wickets_last_5 = "Last 5 ov wickets must be an integer from 0 to 10.";
  } else if (Number.isInteger(input.wickets) && extras.wickets_last_5 > input.wickets) {
    errors.wickets_last_5 = `Last 5 ov wickets (${extras.wickets_last_5}) cannot exceed total wickets (${input.wickets}).`;
  }

  return errors;
}

export function validateMatchInput(format: CricketFormat, input: MatchInput): ValidationErrors {
  const errors: ValidationErrors = {};
  const maxOvers = FORMAT_CONFIG[format].maxOvers;
  const maxRuns = format === "odi" ? 500 : 350;

  if (!Number.isInteger(input.runs) || input.runs < 0 || input.runs > maxRuns) {
    errors.runs = `Runs must be an integer between 0 and ${maxRuns}.`;
  }

  if (!Number.isInteger(input.wickets) || input.wickets < 0 || input.wickets > 10) {
    errors.wickets = "Wickets must be an integer from 0 to 10.";
  }

  if (Number.isNaN(input.overs) || input.overs < 0 || input.overs > maxOvers) {
    errors.overs = `Overs must be between 0.0 and ${maxOvers}.0 for ${FORMAT_CONFIG[format].shortLabel}.`;
  } else {
    const completed = Math.floor(input.overs);
    const remainder = Math.round((input.overs - completed) * 1000) / 100;
    const ball = Math.round(remainder);
    if (Math.abs(remainder - ball) > 0.001 || ball < 0 || ball > 6) {
      errors.overs = "Decimal part is the ball number (0–6), e.g., 12.3. Values like 12.7 are invalid.";
    } else if (completed === maxOvers && ball > 0) {
      errors.overs = `Overs cannot exceed ${maxOvers}.0.`;
    }
  }

  if (!Number.isInteger(input.striker) || input.striker < 0) {
    errors.striker = "Striker runs must be a non-negative integer.";
  }

  if (!Number.isInteger(input.non_striker) || input.non_striker < 0) {
    errors.non_striker = "Non-striker runs must be a non-negative integer.";
  }

  if (
    Number.isInteger(input.runs) &&
    Number.isInteger(input.striker) &&
    Number.isInteger(input.non_striker) &&
    input.striker + input.non_striker > input.runs
  ) {
    errors.striker = `Striker (${input.striker}) + non-striker (${input.non_striker}) cannot exceed total runs (${input.runs}).`;
  }

  return errors;
}

export function getRandomRealisticInput(format: CricketFormat): MatchInput {
  const maxOvers = FORMAT_CONFIG[format].maxOvers;
  const minOv = format === "odi" ? 8 : 3;
  const maxOv = format === "odi" ? 45 : 18;
  const completedOv = Math.floor(Math.random() * (maxOv - minOv + 1)) + minOv;
  const balls = Math.floor(Math.random() * 6);
  const overs = Number(`${completedOv}.${balls}`);

  const effectiveOv = completedOv + balls / 6;
  const runRate = format === "odi" ? 4.8 + Math.random() * 2.5 : 6.2 + Math.random() * 4.2;
  const runs = Math.max(12, Math.round(effectiveOv * runRate));
  const wickets = Math.min(8, Math.floor((effectiveOv / maxOvers) * 6 + Math.random() * 2));

  const maxActivePartnership = Math.round(runs * (wickets === 0 ? 0.92 : 0.65));
  const striker = Math.max(2, Math.round(maxActivePartnership * (0.45 + Math.random() * 0.25)));
  const non_striker = Math.max(1, Math.min(runs - striker, Math.round(maxActivePartnership * 0.35)));

  return { runs, wickets, overs, striker, non_striker };
}

export interface GuessQuestion {
  snapshot_id: number;
  venue: string;
  overs: number;
  runs: number;
  wickets: number;
  striker: number;
  non_striker: number;
  runs_last_5: number;
  wickets_last_5: number;
}

export interface GuessRoundResponse {
  total_questions: number;
  marks_per_question: number;
  max_score: number;
  questions: GuessQuestion[];
}

export interface GuessQuestionResult {
  snapshot_id: number;
  venue: string;
  overs: number;
  runs: number;
  wickets: number;
  bat_team: string;
  bowl_team: string;
  date: string;
  actual_total: number;
  user_guess: number;
  lstm_predicted: number;
  user_marks: number;
  lstm_marks: number;
  user_diff: number;
  lstm_diff: number;
  beat_lstm: boolean;
}

export interface LeaderboardEntry {
  rank: number;
  player_name: string;
  best_score: number;
  updated_at: string;
}

export interface GuessEvaluateResponse {
  user_total_score: number;
  lstm_total_score: number;
  max_score: number;
  results: GuessQuestionResult[];
  player_name: string;
  score: number;
  best_score: number;
  is_new_best: boolean;
  rank: number;
  leaderboard: LeaderboardEntry[];
}

export interface SrhTopBatter {
  name: string;
  runs: number;
  sixes: number;
}

export interface SrhTopBowler {
  name: string;
  wickets: number;
}

export interface SrhSeasonKpi2026 {
  season: string;
  matches: number;
  wins: number;
  total_runs: number;
  bat_runs: number;
  sixes: number;
  fours: number;
  wickets: number;
  highest_total: string;
  top_batter: SrhTopBatter;
  top_bowler: SrhTopBowler;
}

export interface SrhSeasonBreakdown {
  season: number;
  matches: number;
  wins: number;
  total_runs: number;
  bat_runs: number;
  sixes: number;
  fours: number;
  wickets: number;
  highest_total: string;
  top_batter: SrhTopBatter;
  top_bowler: SrhTopBowler;
}

export interface SrhHistoricalKpi {
  window: string;
  notebook_span: string;
  matches: number;
  wins: number;
  total_runs: number;
  bat_runs: number;
  sixes: number;
  fours: number;
  wickets: number;
  highest_total: string;
  top_batter: SrhTopBatter;
  top_bowler: SrhTopBowler;
  season_breakdown: SrhSeasonBreakdown[];
}

export interface SrhChartSeriesItem {
  label: string;
  value: number;
  value2?: number;
  extra?: string;
}

export interface SrhChartPointItem {
  label: string;
  x: number;
  y: number;
  size?: number;
  extra?: string;
}

export interface SrhChartCellItem {
  row: string;
  col: string;
  value: number;
  extra?: string;
}

export interface SrhInteractiveChart {
  type: "bar" | "grouped_bar" | "hbar" | "scatter" | "donut" | "line" | "heatmap";
  xLabel?: string;
  yLabel?: string;
  legend1?: string;
  legend2?: string;
  series?: SrhChartSeriesItem[];
  points?: SrhChartPointItem[];
  rows?: string[];
  cols?: string[];
  cells?: SrhChartCellItem[];
}

export interface SrhStatChartItem {
  id: string;
  question_number: number;
  title: string;
  image?: string;
  insight: string;
  chart?: SrhInteractiveChart;
}

export interface SrhMoment2026 {
  id: string;
  match_id: number;
  title: string;
  date: string;
  opponent: string;
  venue: string;
  score: string;
  result: string;
  highlight: string;
  image: string | null;
}

export interface SrhMomentHistoric {
  id: string;
  year: string | number;
  title: string;
  opponent: string;
  venue: string;
  highlight: string;
  tag: string;
  image?: string | null;
}

export interface SrhSeasonStandings {
  rank: string;
  record: string;
  points: number;
  nrr: string;
  finish: string;
}

export interface SrhSeasonMatch {
  match_no: number;
  date: string;
  opponent: string;
  venue: string;
  srh_runs: number;
  opp_runs: number;
  outcome: "W" | "L" | "NR" | "T";
}

export interface SrhSeasonMoment {
  id: string;
  title: string;
  date: string;
  opponent: string;
  highlight: string;
  image?: string;
}

export type SrhSeasonKey = "2026" | "2025" | "2024";

export interface SrhSeasonDataEntry {
  standings: SrhSeasonStandings;
  intro: string;
  kpis: SrhSeasonKpi2026;
  matches: SrhSeasonMatch[];
  stats: SrhStatChartItem[];
  moments: SrhSeasonMoment[];
}

export interface Srh2027StrategyItem {
  title: string;
  detail: string;
}

export interface Srh2027AuctionBuy {
  player: string;
  role_country: string;
  price: string;
  key_stats: string;
  recent_form: string;
}

export interface Srh2027Data {
  purse_total: string;
  purse_spent: string;
  purse_left: string;
  slots_filled: string;
  strike_rate: string;
  strategy: Srh2027StrategyItem[];
  squad_image: string;
  squad_players: string[];
  auction_buys: Srh2027AuctionBuy[];
}

export interface SrhVaultData {
  kpis_2026: SrhSeasonKpi2026;
  kpis_historical: SrhHistoricalKpi;
  stats_2026: SrhStatChartItem[];
  stats_historical: SrhStatChartItem[];
  moments_2026: SrhMoment2026[];
  moments_historic: SrhMomentHistoric[];
  season_data: Record<SrhSeasonKey, SrhSeasonDataEntry>;
  srh_2027: Srh2027Data;
}

export type SrhVoteCategory = "2026" | "2025" | "2024" | "historic";

export interface SrhVotesResponse {
  category: SrhVoteCategory;
  total_votes: number;
  user_vote: string | null;
  counts: Record<string, number>;
}

