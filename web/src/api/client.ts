import type {
  AllMetricsResponse,
  CricketFormat,
  GuessEvaluateResponse,
  GuessRoundResponse,
  LeaderboardEntry,
  MatchInput,
  ModelType,
  PredictResponse,
  SrhVoteCategory,
  SrhVotesResponse,
  T20ComparisonResponse,
} from "../types/cricket";

export interface PredictOptions {
  model_type?: ModelType;
  venue?: string;
  runs_last_5?: number;
  wickets_last_5?: number;
}

function normalizeApiBaseUrl(raw?: string): string {
  const trimmed = (raw || "").trim().replace(/\/+$/, "");
  if (!trimmed) return "http://localhost:8000";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export const API_BASE_URL = normalizeApiBaseUrl(import.meta.env.VITE_API_URL);

export class ApiError extends Error {
  kind: "timeout" | "network" | "validation" | "server";
  status?: number;

  constructor(
    message: string,
    kind: "timeout" | "network" | "validation" | "server",
    status?: number
  ) {
    super(message);
    this.kind = kind;
    this.status = status;
  }
}

export async function pingHealth(timeoutMs = 55000): Promise<boolean> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_BASE_URL}/health`, {
      method: "GET",
      signal: controller.signal,
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function fetchMetrics(timeoutMs = 55000): Promise<AllMetricsResponse | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_BASE_URL}/metrics`, {
      method: "GET",
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return (await res.json()) as AllMetricsResponse;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function fetchVenues(timeoutMs = 15000): Promise<string[] | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_BASE_URL}/venues`, {
      method: "GET",
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { venues?: string[] };
    return Array.isArray(data?.venues) ? data.venues : null;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function fetchComparison(timeoutMs = 15000): Promise<T20ComparisonResponse | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_BASE_URL}/comparison`, {
      method: "GET",
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as T20ComparisonResponse;
    return Array.isArray(data?.algorithms) ? data : null;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function predictScore(
  format: CricketFormat,
  input: MatchInput,
  options: PredictOptions = {},
  timeoutMs = 60000
): Promise<PredictResponse> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  const payload: Record<string, unknown> = {
    format,
    ...input,
    model_type: options.model_type ?? "rf",
  };
  if (options.model_type === "lstm") {
    if (options.venue) payload.venue = options.venue;
    if (typeof options.runs_last_5 === "number" && Number.isFinite(options.runs_last_5)) {
      payload.runs_last_5 = options.runs_last_5;
    }
    if (typeof options.wickets_last_5 === "number" && Number.isFinite(options.wickets_last_5)) {
      payload.wickets_last_5 = options.wickets_last_5;
    }
  }

  try {
    const res = await fetch(`${API_BASE_URL}/predict`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    if (!res.ok) {
      let detail = `Server returned ${res.status}`;
      try {
        const body = await res.json();
        if (typeof body?.detail === "string") {
          detail = body.detail;
        } else if (Array.isArray(body?.detail) && body.detail[0]?.msg) {
          detail = body.detail[0].msg;
        }
      } catch {
        // ignore JSON parse failure
      }
      if (res.status === 422) {
        throw new ApiError(detail, "validation", 422);
      }
      throw new ApiError(detail, "server", res.status);
    }

    return (await res.json()) as PredictResponse;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new ApiError(
        "The stadium server took longer than 60 seconds to wake up. Please retry.",
        "timeout"
      );
    }
    throw new ApiError(
      "Could not reach the prediction API. It may be offline or still starting up.",
      "network"
    );
  } finally {
    window.clearTimeout(timer);
  }
}


export async function fetchGuessRound(timeoutMs = 15000): Promise<GuessRoundResponse> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_BASE_URL}/game/guess/round`, {
      method: "GET",
      signal: controller.signal,
    });
    if (!res.ok) throw new ApiError("Could not load Guess the Score round.", "server", res.status);
    return (await res.json()) as GuessRoundResponse;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function evaluateGuessRound(
  playerName: string,
  answers: Array<{ snapshot_id: number; user_guess: number }>,
  timeoutMs = 60000
): Promise<GuessEvaluateResponse> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_BASE_URL}/game/guess/evaluate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ player_name: playerName, answers }),
      signal: controller.signal,
    });
    if (!res.ok) {
      let detail = "Failed to evaluate guesses.";
      try {
        const body = (await res.json()) as { detail?: string };
        if (body?.detail) detail = body.detail;
      } catch {
        // ignore JSON parse errors
      }
      throw new ApiError(detail, res.status === 422 ? "validation" : "server", res.status);
    }
    return (await res.json()) as GuessEvaluateResponse;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new ApiError("Server took too long to respond. Please retry.", "timeout");
    }
    throw new ApiError("Could not submit your guesses. Please check the API connection.", "network");
  } finally {
    window.clearTimeout(timer);
  }
}

export async function submitSuperOverScore(
  payload: { player_name: string; runs: number; wickets: number; balls: number },
  timeoutMs = 60000
): Promise<{
  player_name: string;
  runs: number;
  best_score: number;
  is_new_best: boolean;
  rank: number;
  is_top10: boolean;
  leaderboard: LeaderboardEntry[];
}> {
  const attempt = async () => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(`${API_BASE_URL}/game/super-over/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      if (!res.ok) {
        let detail = "Failed to submit Super Over score.";
        try {
          const body = (await res.json()) as { detail?: string };
          if (body?.detail) detail = body.detail;
        } catch {
          // ignore
        }
        throw new ApiError(detail, res.status === 422 ? "validation" : "server", res.status);
      }
      return (await res.json()) as {
        player_name: string;
        runs: number;
        best_score: number;
        is_new_best: boolean;
        rank: number;
        is_top10: boolean;
        leaderboard: LeaderboardEntry[];
      };
    } catch (err) {
      if (err instanceof ApiError) throw err;
      if (err instanceof DOMException && err.name === "AbortError") {
        throw new ApiError("Score submission timed out.", "timeout");
      }
      throw new ApiError("Could not reach the server to save your score.", "network");
    } finally {
      window.clearTimeout(timer);
    }
  };

  try {
    return await attempt();
  } catch (err) {
    if (err instanceof ApiError && (err.kind === "network" || (err.status ?? 0) >= 500)) {
      return await attempt();
    }
    throw err;
  }
}

export async function fetchLeaderboard(
  game = "guess_score",
  limit = 10,
  timeoutMs = 15000
): Promise<LeaderboardEntry[]> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(
      `${API_BASE_URL}/leaderboard?game=${encodeURIComponent(game)}&limit=${limit}`,
      { method: "GET", signal: controller.signal }
    );
    if (!res.ok) return [];
    const data = (await res.json()) as { leaderboard?: LeaderboardEntry[] };
    return Array.isArray(data?.leaderboard) ? data.leaderboard : [];
  } catch {
    return [];
  } finally {
    window.clearTimeout(timer);
  }
}

export async function fetchSrhVotes(
  category: SrhVoteCategory,
  voterId?: string,
  timeoutMs = 10000
): Promise<SrhVotesResponse | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const params = new URLSearchParams({ category });
    if (voterId) params.set("voter_id", voterId);
    const res = await fetch(`${API_BASE_URL}/srh/votes?${params.toString()}`, {
      method: "GET",
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return (await res.json()) as SrhVotesResponse;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function castSrhVote(
  category: SrhVoteCategory,
  momentId: string,
  voterId: string,
  timeoutMs = 10000
): Promise<SrhVotesResponse | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_BASE_URL}/srh/vote`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        category,
        moment_id: momentId,
        voter_id: voterId,
      }),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return (await res.json()) as SrhVotesResponse;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}
