import type { AllMetricsResponse, CricketFormat, MatchInput, PredictResponse } from "../types/cricket";

export const API_BASE_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:8000"
).replace(/\/+$/, "");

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

export async function predictScore(
  format: CricketFormat,
  input: MatchInput,
  timeoutMs = 60000
): Promise<PredictResponse> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`${API_BASE_URL}/predict`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ format, ...input }),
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
