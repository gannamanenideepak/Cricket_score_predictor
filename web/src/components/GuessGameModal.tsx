import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ApiError, evaluateGuessRound, fetchGuessRound, fetchLeaderboard } from "../api/client";
import type {
  GuessEvaluateResponse,
  GuessQuestion,
  LeaderboardEntry,
} from "../types/cricket";

interface GuessGameModalProps {
  playerName: string;
  onSetPlayerName: (name: string) => void;
  reducedMotion: boolean;
  onClose: () => void;
}

export const GuessGameModal: React.FC<GuessGameModalProps> = ({
  playerName,
  onSetPlayerName,
  reducedMotion,
  onClose,
}) => {
  const [nameInput, setNameInput] = useState("");
  const [questions, setQuestions] = useState<GuessQuestion[]>([]);
  const [guesses, setGuesses] = useState<[string, string]>(["", ""]);
  const [loadingRound, setLoadingRound] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<GuessEvaluateResponse | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);

  const loadNewRound = async () => {
    setLoadingRound(true);
    setErrorMsg(null);
    setResult(null);
    setGuesses(["", ""]);
    try {
      const data = await fetchGuessRound();
      setQuestions(data.questions);
    } catch {
      setErrorMsg("Could not load IPL match snapshots. Make sure the API server is running.");
    } finally {
      setLoadingRound(false);
    }
  };

  const refreshLeaderboard = async () => {
    const rows = await fetchLeaderboard("guess_score", 10);
    setLeaderboard(rows);
  };

  useEffect(() => {
    refreshLeaderboard();
  }, []);

  // Only load questions once the player has entered their name
  useEffect(() => {
    if (playerName) {
      loadNewRound();
    }
  }, [playerName]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const handleSaveName = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = nameInput.trim().slice(0, 24);
    if (!cleaned || !/[A-Za-z0-9]/.test(cleaned)) {
      setErrorMsg("Enter a name with at least one letter or number (e.g. @Manoj_SRH).");
      return;
    }
    setErrorMsg(null);
    onSetPlayerName(cleaned);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!playerName || questions.length !== 2) return;
    const g0 = parseInt(guesses[0], 10);
    const g1 = parseInt(guesses[1], 10);
    if (Number.isNaN(g0) || Number.isNaN(g1) || g0 < 0 || g1 < 0 || g0 > 400 || g1 > 400) {
      setErrorMsg("Enter valid predicted scores (0–400) for both matches.");
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await evaluateGuessRound(playerName, [
        { snapshot_id: questions[0].snapshot_id, user_guess: g0 },
        { snapshot_id: questions[1].snapshot_id, user_guess: g1 },
      ]);
      setResult(res);
      setLeaderboard(res.leaderboard);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : "Could not submit your guesses. Please check the API connection."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Guess the Score Challenge"
      className="safe-pad-x fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2 backdrop-blur-sm sm:p-3"
      onClick={onClose}
    >
      <motion.div
        initial={reducedMotion ? false : { opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={reducedMotion ? undefined : { opacity: 0, scale: 0.96 }}
        transition={{ duration: 0.18 }}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[calc(100dvh-1rem)] w-full max-w-5xl flex-col overflow-hidden border-4 border-[#5b3d1e] bg-[#f4edd8] p-1 shadow-[0_24px_60px_rgba(0,0,0,0.75)]"
      >
        <div className="min-h-0 flex-1 overflow-y-auto border-2 border-[#a89b7c] bg-[#f4edd8] p-3 text-[#221d14] sm:p-5">
          {/* Header */}
          <div className="flex items-start justify-between gap-2 border-b-2 border-[#cbbd99] pb-3">
            <div className="min-w-0 flex-1">
              {playerName && (
                <p className="break-all font-pixel text-[8px] text-[#9a3412] sm:text-[9px]">
                  PLAYER: {playerName.toUpperCase()}{" "}
                  <button
                    type="button"
                    onClick={() => {
                      setNameInput(playerName);
                      onSetPlayerName("");
                    }}
                    className="ml-1 inline-block px-1.5 py-0.5 font-sans text-[11px] font-semibold underline hover:text-[#166534]"
                  >
                    Switch
                  </button>
                </p>
              )}
              <h2 className="mt-1 font-pixel text-[10px] text-[#1f241c] sm:text-sm">
                GUESS THE SCORE · BEAT THE LSTM
              </h2>
              <p className="mt-1 text-xs text-[#4b4231]">
                2 random unseen IPL match snapshots · 50 marks each · Total 100 marks (within ±2
                runs = full 50!)
              </p>
            </div>
            <button
              type="button"
              aria-label="Close Guess the Score modal"
              onClick={onClose}
              className="flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center border-2 border-[#574b35] bg-[#e6dcc0] px-2 font-pixel text-[10px] text-[#1f241c] hover:bg-[#d8cbb0]"
            >
              ×
            </button>
          </div>

          {errorMsg && (
            <div className="mt-3 border-2 border-red-500 bg-red-100 p-2 text-xs text-red-900">
              {errorMsg}
            </div>
          )}

          {/* Main 2-column layout: Game on Left, Global Top 10 always visible on Right */}
          <div className="mt-3.5 grid gap-4 lg:grid-cols-[1fr_270px]">
            {/* Left Column: Name Gate OR Questions OR Reveal */}
            <div className="min-w-0">
              {!playerName ? (
                <form
                  onSubmit={handleSaveName}
                  className="border-2 border-[#cbbd99] bg-[#fbf7ec] p-5 text-center"
                >
                  <p className="font-pixel text-[10px] text-[#265917]">ENTER YOUR TWITTER NAME</p>
                  <p className="mt-1.5 text-xs text-[#4b4231]">
                    Enter your Twitter / X name — saved for this game and all Crease Master
                    challenges on this device.
                  </p>
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                    <input
                      type="text"
                      maxLength={24}
                      required
                      autoFocus
                      placeholder="e.g. @Manoj_SRH"
                      value={nameInput}
                      onChange={(e) => setNameInput(e.target.value)}
                      className="w-full max-w-[14rem] border-2 border-[#574b35] bg-white px-3 py-2 font-mono text-base font-bold text-[#1f241c] focus:border-[#166534] focus:outline-none sm:w-56 sm:text-sm"
                    />
                    <button
                      type="submit"
                      className="w-full border-2 border-[#14532d] bg-[#22c55e] px-4 py-2 font-pixel text-[9px] text-[#052e16] hover:bg-[#16a34a] sm:w-auto"
                    >
                      START GAME →
                    </button>
                  </div>
                </form>
              ) : loadingRound ? (
                <p className="py-8 text-center font-pixel text-[9px] text-[#4b4231]">
                  LOADING 2 RANDOM IPL MATCHES...
                </p>
              ) : !result && questions.length === 2 ? (
                <form onSubmit={handleSubmit} className="space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    {questions.map((q, idx) => (
                      <div
                        key={q.snapshot_id}
                        className="border-2 border-[#cbbd99] bg-[#fbf7ec] p-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1 border-b border-[#e6dcc0] pb-1.5">
                          <span className="font-pixel text-[8px] text-[#265917]">
                            MATCH {idx + 1} OF 2 (50 MARKS)
                          </span>
                          <span className="font-mono text-[10px] text-[#574b35]">
                            #{q.snapshot_id}
                          </span>
                        </div>

                        <p className="mt-2 text-xs font-bold text-[#1f241c]">{q.venue}</p>
                        <div className="mt-2 grid grid-cols-2 gap-1.5 font-mono text-xs text-[#332d21]">
                          <div className="border border-[#e6dcc0] bg-[#f4edd8] px-2 py-1">
                            Score: <strong>{q.runs}/{q.wickets}</strong>
                          </div>
                          <div className="border border-[#e6dcc0] bg-[#f4edd8] px-2 py-1">
                            Overs: <strong>{q.overs}</strong>
                          </div>
                          <div className="border border-[#e6dcc0] bg-[#f4edd8] px-2 py-1">
                            Striker: <strong>{q.striker}*</strong>
                          </div>
                          <div className="border border-[#e6dcc0] bg-[#f4edd8] px-2 py-1">
                            Non-Stk: <strong>{q.non_striker}</strong>
                          </div>
                          <div className="col-span-2 border border-[#e6dcc0] bg-[#f4edd8] px-2 py-1">
                            Last 5 Ov: <strong>{q.runs_last_5} runs</strong> ·{" "}
                            <strong>{q.wickets_last_5} wkts</strong>
                          </div>
                        </div>

                        <label className="mt-3 block">
                          <span className="font-pixel text-[7px] text-[#4b4231]">
                            YOUR PREDICTED 1ST INNINGS TOTAL:
                          </span>
                          <input
                            type="number"
                            min={q.runs}
                            max={400}
                            required
                            placeholder="e.g. 175"
                            value={guesses[idx]}
                            onChange={(e) => {
                              const next: [string, string] = [...guesses] as [string, string];
                              next[idx] = e.target.value;
                              setGuesses(next);
                            }}
                            className="mt-1 w-full border-2 border-[#574b35] bg-white px-2.5 py-1.5 font-mono text-sm font-bold text-[#1f241c] focus:border-[#166534] focus:outline-none"
                          />
                        </label>
                      </div>
                    ))}
                  </div>

                  <div className="flex justify-end pt-1">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="border-2 border-[#14532d] bg-[#22c55e] px-4 py-2 font-pixel text-[9px] text-[#052e16] hover:bg-[#16a34a] disabled:opacity-60"
                    >
                      {submitting ? "EVALUATING..." : "LOCK IN & REVEAL →"}
                    </button>
                  </div>
                </form>
              ) : result ? (
                <div className="space-y-3">
                  {/* Summary Banner (without rank number) */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-2 border-[#166534] bg-[#dcfce7] p-3">
                    <div className="min-w-0">
                      <p className="font-pixel text-[8.5px] text-[#14532d] sm:text-[10px]">
                        YOUR ROUND SCORE: {result.user_total_score} / 100
                      </p>
                      <p className="mt-1 font-mono text-xs text-[#166534]">
                        Sequence LSTM scored: <strong>{result.lstm_total_score} / 100</strong> ·
                        Personal Best: <strong>{result.best_score} / 100</strong>
                      </p>
                    </div>
                    {result.is_new_best && (
                      <span className="border-2 border-[#eab308] bg-[#fef08a] px-2 py-1 font-pixel text-[8px] text-[#854d0e]">
                        ★ NEW PERSONAL BEST!
                      </span>
                    )}
                  </div>

                  {/* Per-Question Reveal */}
                  <div className="grid gap-3 sm:grid-cols-2">
                    {result.results.map((r, idx) => (
                      <div
                        key={r.snapshot_id}
                        className="border-2 border-[#cbbd99] bg-[#fbf7ec] p-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1 border-b border-[#e6dcc0] pb-1.5">
                          <span className="font-pixel text-[8px] text-[#265917]">
                            MATCH {idx + 1} REVEAL
                          </span>
                          {r.beat_lstm ? (
                            <span className="border border-[#14532d] bg-[#22c55e] px-1.5 py-0.5 font-pixel text-[6px] text-[#052e16]">
                              YOU BEAT LSTM!
                            </span>
                          ) : (
                            <span className="border border-[#9a3412] bg-[#ffedd5] px-1.5 py-0.5 font-pixel text-[6px] text-[#9a3412]">
                              LSTM CLOSER
                            </span>
                          )}
                        </div>

                        <p className="mt-1.5 text-xs font-bold text-[#1f241c]">
                          {r.bat_team} vs {r.bowl_team}
                        </p>
                        <p className="text-[11px] text-[#574b35]">
                          {r.date} · {r.venue}
                        </p>
                        <p className="mt-1 font-mono text-[11px] text-[#4b4231]">
                          State: {r.runs}/{r.wickets} in {r.overs} ov
                        </p>

                        <div className="mt-2 grid grid-cols-3 gap-1.5 text-center font-mono text-xs">
                          <div className="border border-[#cbbd99] bg-[#f4edd8] p-1.5">
                            <div className="text-[10px] text-[#574b35]">You</div>
                            <div className="text-sm font-bold text-[#1f241c]">{r.user_guess}</div>
                            <div className="text-[10px] font-semibold text-[#166534]">
                              {r.user_marks}/50
                            </div>
                          </div>
                          <div className="border border-[#16a34a] bg-[#ecfdf5] p-1.5">
                            <div className="text-[10px] text-[#166534]">LSTM</div>
                            <div className="text-sm font-bold text-[#14532d]">
                              {r.lstm_predicted}
                            </div>
                            <div className="text-[10px] font-semibold text-[#166534]">
                              {r.lstm_marks}/50
                            </div>
                          </div>
                          <div className="border border-[#9a3412] bg-[#fff7ed] p-1.5">
                            <div className="text-[10px] text-[#9a3412]">Actual</div>
                            <div className="text-sm font-bold text-[#7c2d12]">
                              {r.actual_total}
                            </div>
                            <div className="text-[10px] text-[#9a3412]">±{r.user_diff}</div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex justify-end pt-1">
                    <button
                      type="button"
                      onClick={loadNewRound}
                      className="w-full border-2 border-[#14532d] bg-[#22c55e] px-3 py-2 font-pixel text-[7.5px] text-[#052e16] hover:bg-[#16a34a] sm:w-auto sm:px-4 sm:text-[9px]"
                    >
                      PLAY AGAIN (2 NEW MATCHES) →
                    </button>
                  </div>
                </div>
              ) : null}
            </div>

            {/* Right Column: Global Top 10 Leaderboard always visible */}
            <div className="min-w-0 border-2 border-[#cbbd99] bg-[#fbf7ec] p-3">
              <h3 className="font-pixel text-[8px] text-[#265917]">
                GLOBAL TOP 10 · GUESS SCORE
              </h3>
              {leaderboard.length === 0 ? (
                <p className="mt-2.5 text-xs text-[#574b35]">
                  No scores yet. Play a round to claim #1!
                </p>
              ) : (
                <div className="mt-2 overflow-x-auto">
                <table className="w-full font-mono text-xs">
                  <thead>
                    <tr className="border-b-2 border-[#cbbd99] text-[#4b4231]">
                      <th className="py-1 text-left">#</th>
                      <th className="py-1 text-left">Player</th>
                      <th className="py-1 text-right">Best</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e6dcc0]">
                    {leaderboard.map((entry) => {
                      const isMe =
                        Boolean(playerName) &&
                        entry.player_name.toLowerCase() === playerName.toLowerCase();
                      return (
                        <tr key={entry.player_name} className={isMe ? "bg-emerald-50 font-bold" : ""}>
                          <td className="py-1.5 pr-1">#{entry.rank}</td>
                          <td className="max-w-[160px] truncate py-1.5 pr-1 lg:max-w-[120px]">
                            {entry.player_name}
                            {isMe && <span className="ml-1 text-[#166534]">(You)</span>}
                          </td>
                          <td className="py-1.5 text-right font-bold text-[#166534]">
                            {entry.best_score}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                </div>
              )}
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
