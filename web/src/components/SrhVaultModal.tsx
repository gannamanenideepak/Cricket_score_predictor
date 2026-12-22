import React, { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import rawVaultData from "../data/srhVaultData.json";
import { castSrhVote, fetchSrhVotes } from "../api/client";
import { InteractiveSrhChart } from "./InteractiveSrhChart";
import type {
  SrhMomentHistoric,
  SrhSeasonDataEntry,
  SrhSeasonMatch,
  SrhSeasonMoment,
  SrhStatChartItem,
  SrhVaultData,
  SrhVoteCategory,
  SrhVotesResponse,
} from "../types/cricket";

const VAULT_DATA = rawVaultData as unknown as SrhVaultData;

type YearTab = "2027" | "2026" | "2025" | "2024" | "2013-2026";
type SeasonYear = "2026" | "2025" | "2024";
type SeasonSubTab = "stats" | "moments";
type HistoricSubTab = "stats" | "moments";

interface SrhVaultModalProps {
  reducedMotion: boolean;
  onClose: () => void;
}

const VOTER_STORAGE_KEY = "crease_voter_id";
const OFFLINE_VOTES_KEY = "crease_srh_offline_votes";

function getOrCreateVoterId(): string {
  try {
    const existing = window.localStorage.getItem(VOTER_STORAGE_KEY);
    if (existing && existing.trim()) return existing;
    const generated =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `fan_${Math.random().toString(36).slice(2)}_${Date.now().toString(36)}`;
    window.localStorage.setItem(VOTER_STORAGE_KEY, generated);
    return generated;
  } catch {
    return `fan_${Date.now().toString(36)}`;
  }
}

function readOfflineVotes(category: SrhVoteCategory): SrhVotesResponse {
  try {
    const raw = window.localStorage.getItem(OFFLINE_VOTES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Record<SrhVoteCategory, SrhVotesResponse>>;
      if (parsed[category]) return parsed[category]!;
    }
  } catch {
    // ignore storage errors
  }
  return { category, total_votes: 0, user_vote: null, counts: {} };
}

function writeOfflineVote(category: SrhVoteCategory, momentId: string): SrhVotesResponse {
  const prev = readOfflineVotes(category);
  const nextCounts = { ...prev.counts };
  let total = prev.total_votes;
  if (prev.user_vote && nextCounts[prev.user_vote]) {
    nextCounts[prev.user_vote] = Math.max(0, nextCounts[prev.user_vote] - 1);
    total = Math.max(0, total - 1);
  }
  nextCounts[momentId] = (nextCounts[momentId] ?? 0) + 1;
  total += 1;
  const next: SrhVotesResponse = { category, total_votes: total, user_vote: momentId, counts: nextCounts };
  try {
    const raw = window.localStorage.getItem(OFFLINE_VOTES_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, SrhVotesResponse>) : {};
    parsed[category] = next;
    window.localStorage.setItem(OFFLINE_VOTES_KEY, JSON.stringify(parsed));
  } catch {
    // ignore storage errors
  }
  return next;
}

const YEAR_TABS: Array<{ id: YearTab; label: string; badge: string }> = [
  { id: "2027", label: "2027", badge: "Squad & Auction" },
  { id: "2026", label: "2026", badge: "3rd · 18 pts" },
  { id: "2025", label: "2025", badge: "6th · 13 pts" },
  { id: "2024", label: "2024", badge: "Runners-Up" },
  { id: "2013-2026", label: "2013–2026", badge: "Historical" },
];

function shortPlayerName(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length <= 1) return name;
  return `${parts[0][0]}. ${parts.slice(1).join(" ")}`;
}

export const SrhVaultModal: React.FC<SrhVaultModalProps> = ({ reducedMotion, onClose }) => {
  const voterId = useMemo(() => getOrCreateVoterId(), []);

  const [yearTab, setYearTab] = useState<YearTab>("2026");
  const [seasonSubTab, setSeasonSubTab] = useState<SeasonSubTab>("stats");
  const [historicSubTab, setHistoricSubTab] = useState<HistoricSubTab>("stats");

  const [selectedStatByYear, setSelectedStatByYear] = useState<Record<SeasonYear, string>>({
    "2026": VAULT_DATA.season_data["2026"]?.stats[0]?.id ?? "",
    "2025": VAULT_DATA.season_data["2025"]?.stats[0]?.id ?? "",
    "2024": VAULT_DATA.season_data["2024"]?.stats[0]?.id ?? "",
  });
  const [selectedHistStatId, setSelectedHistStatId] = useState<string>(
    VAULT_DATA.stats_historical[0]?.id ?? ""
  );

  const [hoveredMatch, setHoveredMatch] = useState<number | null>(null);
  const [hoveredMomentId, setHoveredMomentId] = useState<string | null>(null);
  const [zoomedMoment, setZoomedMoment] = useState<{ title: string; image: string } | null>(null);
  const [votesByCat, setVotesByCat] = useState<Record<SrhVoteCategory, SrhVotesResponse>>({
    "2026": { category: "2026", total_votes: 0, user_vote: null, counts: {} },
    "2025": { category: "2025", total_votes: 0, user_vote: null, counts: {} },
    "2024": { category: "2024", total_votes: 0, user_vote: null, counts: {} },
    historic: { category: "historic", total_votes: 0, user_vote: null, counts: {} },
  });
  const [votingMomentId, setVotingMomentId] = useState<string | null>(null);
  const [zoomedChart, setZoomedChart] = useState<SrhStatChartItem | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const cats: SrhVoteCategory[] = ["2026", "2025", "2024", "historic"];
      const results = await Promise.all(cats.map((c) => fetchSrhVotes(c, voterId)));
      if (!active) return;
      const next = { ...votesByCat };
      cats.forEach((c, idx) => {
        next[c] = results[idx] ?? readOfflineVotes(c);
      });
      setVotesByCat(next);
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voterId]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (zoomedChart) setZoomedChart(null);
        else onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [zoomedChart, onClose]);

  const handleVote = async (category: SrhVoteCategory, momentId: string) => {
    setVotingMomentId(momentId);
    const liveRes = await castSrhVote(category, momentId, voterId);
    const nextState = liveRes ?? writeOfflineVote(category, momentId);
    setVotesByCat((prev) => ({ ...prev, [category]: nextState }));
    setVotingMomentId(null);
  };

  /** Before user votes: show ONLY the VOTE button (no 0% fan share). After voting: show % + bar on the right side. */
  const renderVoteControl = (
    category: SrhVoteCategory,
    momentId: string,
    voteState: SrhVotesResponse
  ) => {
    const hasVoted = voteState.user_vote !== null;
    const isVoted = voteState.user_vote === momentId;
    const isBusy = votingMomentId === momentId;
    const count = voteState.counts[momentId] ?? 0;
    const total = voteState.total_votes;
    const pct = total > 0 ? Math.round((count / total) * 100) : 0;

    return (
      <div className="mt-2 flex items-center justify-end gap-2 border-t border-[#e6dcc0] pt-2">
        {hasVoted && (
          <div className="flex flex-1 items-center gap-2">
            <div className="h-2.5 flex-1 overflow-hidden border border-[#5b3d1e] bg-[#e6dcc0] p-0.5">
              <div
                className={`h-full transition-all duration-300 ${
                  isVoted ? "bg-[#ea580c]" : "bg-[#f97316]"
                }`}
                style={{ width: `${pct}%` }}
              />
            </div>
            <span className="shrink-0 font-mono text-[11px] font-bold text-[#9a3412]">
              {pct}% ({count})
            </span>
          </div>
        )}

        <button
          type="button"
          disabled={isBusy}
          onClick={(e) => {
            e.stopPropagation();
            handleVote(category, momentId);
          }}
          className={`min-h-[34px] shrink-0 border-2 px-3 py-1.5 font-pixel text-[7px] transition-colors focus:outline-none focus:ring-2 focus:ring-[#f97316] ${
            isVoted
              ? "border-[#14532d] bg-[#22c55e] text-[#052e16]"
              : "border-[#9a3412] bg-[#f97316] text-white hover:bg-[#ea580c]"
          } disabled:opacity-60`}
        >
          {isBusy ? "..." : isVoted ? "VOTED ✓" : "VOTE"}
        </button>
      </div>
    );
  };

  /** Match-by-match Green (Win) & Red (Loss) dots with hover/tap detail */
  const renderMatchDots = (matches: SrhSeasonMatch[]) => {
    const activeMatch =
      hoveredMatch !== null ? matches.find((m) => m.match_no === hoveredMatch) ?? null : null;
    return (
      <div className="flex flex-col gap-2 border-2 border-[#cbbd99] bg-[#fbf7ec] px-2.5 py-2 sm:px-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 font-pixel text-[7px] text-[#574b35]">MATCHES ({matches.length}):</span>
          <div className="flex flex-wrap items-center gap-1.5">
            {matches.map((m) => {
              const isWin = m.outcome === "W";
              const isLoss = m.outcome === "L";
              const dotColor = isWin
                ? "bg-[#16a34a] border-[#14532d] hover:ring-2 hover:ring-[#22c55e]"
                : isLoss
                ? "bg-[#dc2626] border-[#7f1d1d] hover:ring-2 hover:ring-[#f87171]"
                : "bg-[#d97706] border-[#78350f] hover:ring-2 hover:ring-[#fbbf24]";
              const isHovered = hoveredMatch === m.match_no;
              const alignRight = m.match_no > matches.length - 5;

              return (
                <div key={m.match_no} className="relative">
                  <button
                    type="button"
                    aria-label={`Match ${m.match_no} vs ${m.opponent}: ${m.outcome}`}
                    onMouseEnter={() => setHoveredMatch(m.match_no)}
                    onMouseLeave={() => setHoveredMatch(null)}
                    onFocus={() => setHoveredMatch(m.match_no)}
                    onClick={() => setHoveredMatch(isHovered ? null : m.match_no)}
                    className={`h-6 w-6 rounded-full border-2 transition-transform hover:scale-110 focus:outline-none sm:h-5 sm:w-5 lg:h-4 lg:w-4 ${dotColor} ${
                      isHovered ? "ring-2 ring-[#f97316]" : ""
                    }`}
                  />
                  {isHovered && (
                    <div
                      role="tooltip"
                      className={`pointer-events-none absolute top-6 z-30 hidden w-56 border-2 border-[#5b3d1e] bg-[#1f241c] p-2 text-left text-white shadow-xl lg:block ${
                        alignRight ? "right-0" : "left-0"
                      }`}
                    >
                      <div className="flex items-center justify-between font-pixel text-[7px]">
                        <span className={isWin ? "text-[#4ade80]" : isLoss ? "text-[#f87171]" : "text-[#fbbf24]"}>
                          {isWin ? "WON" : isLoss ? "LOST" : m.outcome === "NR" ? "NO RESULT" : "TIED"} · M{m.match_no}
                        </span>
                        <span className="font-mono text-[10px] text-orange-200">{m.date}</span>
                      </div>
                      <p className="mt-1 font-mono text-xs font-bold text-white">vs {m.opponent}</p>
                      <p className="font-mono text-[10px] text-slate-300">{m.venue}</p>
                      <p className="mt-1 font-mono text-[11px] font-semibold text-[#fbbf24]">
                        {m.outcome === "NR"
                          ? `Opp: ${m.opp_runs} (Rain / NR)`
                          : `SRH ${m.srh_runs} vs ${m.opponent} ${m.opp_runs}`}
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <div className="ml-auto flex items-center gap-2 font-mono text-[10px] text-[#574b35]">
            <span className="flex items-center gap-1">
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#16a34a]" /> Win
            </span>
            <span className="flex items-center gap-1">
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#dc2626]" /> Loss
            </span>
          </div>
        </div>
        {activeMatch && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-2 border-[#5b3d1e] bg-[#1f241c] px-2.5 py-1.5 text-white lg:hidden">
            <div className="min-w-0 flex-1">
              <span
                className={`mr-2 font-pixel text-[7px] ${
                  activeMatch.outcome === "W"
                    ? "text-[#4ade80]"
                    : activeMatch.outcome === "L"
                    ? "text-[#f87171]"
                    : "text-[#fbbf24]"
                }`}
              >
                {activeMatch.outcome === "W"
                  ? "WON"
                  : activeMatch.outcome === "L"
                  ? "LOST"
                  : activeMatch.outcome === "NR"
                  ? "NO RESULT"
                  : "TIED"}{" "}
                · M{activeMatch.match_no} ({activeMatch.date})
              </span>
              <span className="font-mono text-xs font-bold text-white">vs {activeMatch.opponent}</span>
              <span className="ml-2 font-mono text-[11px] font-semibold text-[#fbbf24]">
                {activeMatch.outcome === "NR"
                  ? `Opp: ${activeMatch.opp_runs} (Rain / NR)`
                  : `SRH ${activeMatch.srh_runs} vs ${activeMatch.opponent} ${activeMatch.opp_runs}`}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setHoveredMatch(null)}
              className="shrink-0 font-pixel text-[7px] text-slate-300 hover:text-white"
            >
              ✕
            </button>
          </div>
        )}
      </div>
    );
  };

  /** Side-by-side Question Explorer: Scrollable Question List on Left + Active Chart on Right */
  const renderSideBySideExplorer = (
    items: SrhStatChartItem[],
    activeItem: SrhStatChartItem | undefined,
    onSelect: (id: string) => void,
    heading: string
  ) => (
    <div className="grid gap-3 md:grid-cols-[240px_1fr] lg:grid-cols-[265px_1fr]">
      {/* Left: Scrollable Question Buttons */}
      <div className="flex min-w-0 flex-col border-2 border-[#cbbd99] bg-[#fbf7ec]">
        <div className="border-b-2 border-[#cbbd99] bg-[#e6dcc0]/70 px-3 py-2">
          <span className="font-pixel text-[7px] text-[#265917]">
            {heading} ({items.length})
          </span>
        </div>
        <div className="srh-scroll max-h-[145px] space-y-1.5 overflow-y-auto p-2 md:max-h-[220px] lg:max-h-[370px]">
          {items.map((item) => {
            const active = activeItem?.id === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelect(item.id)}
                className={`flex w-full items-start gap-2 border-2 px-2.5 py-2 text-left transition-colors focus:outline-none focus:ring-2 focus:ring-[#f97316] ${
                  active
                    ? "border-[#ea580c] bg-[#ffedd5] text-[#7c2d12]"
                    : "border-[#cbbd99] bg-white text-[#1f241c] hover:border-[#f97316]"
                }`}
              >
                <span
                  className={`mt-0.5 shrink-0 px-1 py-0.5 font-pixel text-[6px] ${
                    active ? "bg-[#ea580c] text-white" : "bg-[#e6dcc0] text-[#574b35]"
                  }`}
                >
                  Q{item.question_number}
                </span>
                <span className="line-clamp-2 text-[11px] font-semibold leading-snug">
                  {item.title}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Right: Active Interactive Chart + Insight */}
      {activeItem && (
        <div className="flex min-w-0 flex-col justify-between border-2 border-[#cbbd99] bg-[#fbf7ec] p-2.5 sm:p-3">
          <div className="min-w-0">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <span className="shrink-0 border border-[#9a3412] bg-[#f97316] px-1.5 py-0.5 font-pixel text-[7px] text-white">
                  Q{activeItem.question_number}
                </span>
                <h4 className="min-w-0 break-words text-xs font-extrabold text-[#1f241c] sm:text-sm">
                  {activeItem.title}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setZoomedChart(activeItem)}
                className="min-h-[34px] shrink-0 border-2 border-[#574b35] bg-[#e6dcc0] px-2.5 py-1.5 font-pixel text-[7px] text-[#1f241c] hover:bg-[#d8cbb0]"
              >
                ⤢ Expand
              </button>
            </div>

            {activeItem.chart && <InteractiveSrhChart chart={activeItem.chart} height={285} />}
          </div>

          <p className="mt-2.5 border-l-4 border-[#f97316] bg-white px-3 py-2 text-xs font-medium leading-relaxed text-[#1f241c]">
            {activeItem.insight}
          </p>
        </div>
      )}
    </div>
  );

  const render2027Tab = () => {
    const s27 = VAULT_DATA.srh_2027;
    return (
      <div className="space-y-3">
        {/* Purse & Auction Summary Strip */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {[
            { label: "AUCTION PURSE", val: s27.purse_total },
            { label: "TOTAL SPENT", val: s27.purse_spent },
            { label: "PURSE LEFT", val: s27.purse_left },
            { label: "SLOTS FILLED", val: s27.slots_filled },
            { label: "TABLE STRIKE RATE", val: s27.strike_rate },
          ].map((item) => (
            <div key={item.label} className="border-2 border-[#cbbd99] bg-white px-2.5 py-2">
              <div className="font-pixel text-[6px] text-[#9a3412]">{item.label}</div>
              <div className="mt-1 font-mono text-sm font-extrabold text-[#1f241c]">{item.val}</div>
            </div>
          ))}
        </div>

        {/* Squad Poster Image + Full 25-Player Squad List */}
        <div className="grid gap-3 md:grid-cols-[260px_1fr]">
          <div className="overflow-hidden border-2 border-[#5b3d1e] bg-white p-1.5">
            <img
              src={s27.squad_image}
              alt="Sunrisers Hyderabad Squad of 2027"
              className="h-auto w-full object-contain"
            />
          </div>

          <div className="flex min-w-0 flex-col gap-3">
            {/* 25-Player Squad Names */}
            <div className="border-2 border-[#cbbd99] bg-[#fbf7ec] p-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-1.5">
                <h3 className="font-pixel text-[8px] text-[#9a3412] sm:text-[9px]">
                  SRH 2027 FULL SQUAD ({s27.squad_players.length} PLAYERS)
                </h3>
                <span className="font-mono text-[10px] font-bold text-[#166534]">PLAY WITH FIRE</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-5">
                {s27.squad_players.map((p, idx) => (
                  <div
                    key={p}
                    className="border border-[#cbbd99] bg-white px-2 py-1 font-mono text-[11px] font-semibold text-[#1f241c]"
                  >
                    <span className="mr-1 text-[#9a3412]">{idx + 1}.</span>
                    {p}
                  </div>
                ))}
              </div>
            </div>

            {/* 3 Auction Strategy Cards */}
            <div className="grid gap-2 sm:grid-cols-3">
              {s27.strategy.map((st) => (
                <div key={st.title} className="border-2 border-[#cbbd99] bg-[#fbf7ec] p-2.5">
                  <h4 className="font-pixel text-[7px] text-[#9a3412]">{st.title}</h4>
                  <p className="mt-1 text-[11px] leading-relaxed text-[#332d21]">{st.detail}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* All 7 Auction Buys Table */}
        <div className="border-2 border-[#cbbd99] bg-[#fbf7ec] p-3">
          <h3 className="mb-2 font-pixel text-[8px] text-[#9a3412]">
            ALL 7 SRH 2027 AUCTION BUYS · STATS &amp; RECENT FORM
          </h3>
          <div className="srh-scroll overflow-x-auto">
            <table className="w-full min-w-[520px] border-collapse font-mono text-xs sm:min-w-[600px]">
              <thead>
                <tr className="border-b-2 border-[#5b3d1e] bg-[#e6dcc0]/70 text-left text-[#4b4231]">
                  <th className="p-2">Player</th>
                  <th className="p-2">Price</th>
                  <th className="p-2">Key T20 / IPL Stats</th>
                  <th className="p-2">Recent Form (2026)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e6dcc0] bg-white">
                {s27.auction_buys.map((b) => (
                  <tr key={b.player} className="hover:bg-[#fff7ed]">
                    <td className="p-2 font-bold text-[#1f241c]">
                      <div>{b.player}</div>
                      <div className="text-[10px] font-normal text-[#574b35]">{b.role_country}</div>
                    </td>
                    <td className="whitespace-nowrap p-2 font-extrabold text-[#ea580c]">{b.price}</td>
                    <td className="p-2 text-[11px] text-[#332d21]">{b.key_stats}</td>
                    <td className="p-2 text-[11px] text-[#332d21]">{b.recent_form}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  };

  const renderSeasonTab = (year: SeasonYear) => {
    const entry: SrhSeasonDataEntry | undefined = VAULT_DATA.season_data[year];
    if (!entry) return null;
    const voteState = votesByCat[year];
    const activeStatId = selectedStatByYear[year];
    const activeStat = entry.stats.find((s) => s.id === activeStatId) ?? entry.stats[0];

    return (
      <div className="space-y-3">
        {/* Bold, Unmistakable Sub-Buttons: Season Stats vs Best Moments */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#cbbd99] pb-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSeasonSubTab("stats")}
              className={`min-h-[36px] border-2 px-2.5 py-1.5 font-pixel text-[7px] transition-all sm:px-4 sm:text-[8px] ${
                seasonSubTab === "stats"
                  ? "border-[#9a3412] bg-[#f97316] text-white shadow-sm"
                  : "border-[#5b3d1e] bg-white text-[#1f241c] hover:bg-[#ffedd5]"
              }`}
            >
              📊 {year} Season Stats
            </button>
            <button
              type="button"
              onClick={() => setSeasonSubTab("moments")}
              className={`min-h-[36px] border-2 px-2.5 py-1.5 font-pixel text-[7px] transition-all sm:px-4 sm:text-[8px] ${
                seasonSubTab === "moments"
                  ? "border-[#854d0e] bg-[#facc15] text-[#422006] shadow-sm"
                  : "border-[#ca8a04] bg-[#fef9c3] text-[#713f12] hover:bg-[#fde047]"
              }`}
            >
              ★ Best Moments (Fan Vote · {entry.moments.length})
            </button>
          </div>
          {seasonSubTab === "moments" && voteState.user_vote !== null && (
            <span className="border-2 border-[#9a3412] bg-[#ffedd5] px-2.5 py-1 font-mono text-xs font-bold text-[#9a3412]">
              {voteState.total_votes} Global {voteState.total_votes === 1 ? "Vote" : "Votes"}
            </span>
          )}
        </div>

        {seasonSubTab === "stats" ? (
          <div className="space-y-2.5">
            {/* Standings + Top Batter & Top Bowler all in one compact top bar */}
            <div className="grid grid-cols-2 gap-2 border-2 border-[#cbbd99] bg-white p-2.5 sm:grid-cols-4 lg:grid-cols-7">
              <div>
                <div className="font-pixel text-[6px] text-[#9a3412]">LEAGUE RANK</div>
                <div className="mt-0.5 font-mono text-sm font-extrabold text-[#1f241c]">
                  {entry.standings.rank}
                </div>
              </div>
              <div>
                <div className="font-pixel text-[6px] text-[#9a3412]">RECORD (P-W-L-NR)</div>
                <div className="mt-0.5 font-mono text-sm font-extrabold text-[#1f241c]">
                  {entry.standings.record}
                </div>
              </div>
              <div>
                <div className="font-pixel text-[6px] text-[#9a3412]">POINTS</div>
                <div className="mt-0.5 font-mono text-sm font-extrabold text-[#1f241c]">
                  {entry.standings.points}
                </div>
              </div>
              <div>
                <div className="font-pixel text-[6px] text-[#9a3412]">NRR</div>
                <div className="mt-0.5 font-mono text-sm font-extrabold text-[#1f241c]">
                  {entry.standings.nrr}
                </div>
              </div>
              <div>
                <div className="font-pixel text-[6px] text-[#9a3412]">PLAYOFF FINISH</div>
                <div className="mt-0.5 font-mono text-xs font-bold text-[#9a3412]">
                  {entry.standings.finish}
                </div>
              </div>
              <div className="border-t border-[#e6dcc0] pt-1 lg:border-l lg:border-t-0 lg:pl-2 lg:pt-0">
                <div className="font-pixel text-[6px] text-[#265917]">TOP BATTER</div>
                <div className="mt-0.5 whitespace-nowrap font-mono text-xs font-extrabold text-[#1f241c]">
                  {shortPlayerName(entry.kpis.top_batter.name)} ({entry.kpis.top_batter.runs})
                </div>
              </div>
              <div className="border-t border-[#e6dcc0] pt-1 lg:border-l lg:border-t-0 lg:pl-2 lg:pt-0">
                <div className="font-pixel text-[6px] text-[#265917]">TOP BOWLER</div>
                <div className="mt-0.5 whitespace-nowrap font-mono text-xs font-extrabold text-[#1f241c]">
                  {shortPlayerName(entry.kpis.top_bowler.name)} ({entry.kpis.top_bowler.wickets}w)
                </div>
              </div>
            </div>

            {/* Match-by-Match Green & Red Dots */}
            {renderMatchDots(entry.matches)}

            {/* Side-by-Side Question List (Left) + Interactive Chart (Right) */}
            {renderSideBySideExplorer(
              entry.stats,
              activeStat,
              (id) => setSelectedStatByYear((prev) => ({ ...prev, [year]: id })),
              `${year} STATS`
            )}
          </div>
        ) : (
          <div className="space-y-2.5">
            {/* 2-3 Line SRH Intro */}
            <div className="border-2 border-[#ea580c] bg-[#fff7ed] px-3 py-2 text-xs leading-relaxed text-[#332d21]">
              <span className="mr-1.5 font-pixel text-[7px] text-[#9a3412]">SRH {year}:</span>
              {entry.intro}
            </div>

            {/* Compact 3-Column Grid so all cards fit cleanly without scrolling */}
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {entry.moments.map((m: SrhSeasonMoment, idx: number) => {
                const isVoted = voteState.user_vote === m.id;
                const isRightCol = idx % 3 === 2;
                const showImg = Boolean(m.image) && hoveredMomentId === m.id;
                return (
                  <div
                    key={m.id}
                    onMouseEnter={() => m.image && setHoveredMomentId(m.id)}
                    onMouseLeave={() => setHoveredMomentId(null)}
                    onClick={() => m.image && setZoomedMoment({ title: m.title, image: m.image })}
                    className={`relative flex flex-col justify-between border-2 p-2.5 transition-colors ${
                      m.image ? "cursor-pointer" : ""
                    } ${
                      isVoted
                        ? "border-[#ea580c] bg-[#fff7ed]"
                        : "border-[#cbbd99] bg-[#fbf7ec] hover:border-[#f97316]"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="border border-[#9a3412] bg-[#f97316] px-1.5 py-0.5 font-pixel text-[6px] text-white">
                          #{idx + 1} · {m.date}
                        </span>
                        <span className="font-mono text-[10px] font-bold text-[#c2410c]">
                          vs {m.opponent}
                        </span>
                      </div>
                      <h4 className="mt-1.5 text-xs font-extrabold leading-snug text-[#1f241c]">
                        {m.title}
                      </h4>
                      <p className="mt-1 text-[11px] leading-snug text-[#332d21]">{m.highlight}</p>
                      {m.image && (
                        <p className="mt-1 font-mono text-[10px] font-bold text-[#9a3412] lg:hidden">
                          📷 Tap card to view photo
                        </p>
                      )}
                    </div>
                    {renderVoteControl(year, m.id, voteState)}

                    {showImg && (
                      <div
                        className={`pointer-events-none absolute z-40 hidden w-64 border-4 border-[#5b3d1e] bg-[#f4edd8] p-1.5 shadow-2xl lg:block ${
                          idx < 3 ? "top-0" : "bottom-0"
                        } ${isRightCol ? "right-full mr-2.5" : "left-full ml-2.5"}`}
                      >
                        <img
                          src={m.image}
                          alt={m.title}
                          className="max-h-52 w-full bg-white object-contain"
                        />
                        <p className="mt-1 truncate px-1 font-mono text-[10px] font-bold text-[#9a3412]">
                          {m.title}
                        </p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderHistoricTab = () => {
    const h = VAULT_DATA.kpis_historical;
    const voteState = votesByCat.historic;
    const activeHistStat =
      VAULT_DATA.stats_historical.find((s) => s.id === selectedHistStatId) ??
      VAULT_DATA.stats_historical[0];

    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#cbbd99] pb-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setHistoricSubTab("stats")}
              className={`min-h-[36px] border-2 px-2.5 py-1.5 font-pixel text-[7px] transition-all sm:px-4 sm:text-[8px] ${
                historicSubTab === "stats"
                  ? "border-[#9a3412] bg-[#f97316] text-white shadow-sm"
                  : "border-[#5b3d1e] bg-white text-[#1f241c] hover:bg-[#ffedd5]"
              }`}
            >
              📊 Historical Stats
            </button>
            <button
              type="button"
              onClick={() => setHistoricSubTab("moments")}
              className={`min-h-[36px] border-2 px-2.5 py-1.5 font-pixel text-[7px] transition-all sm:px-4 sm:text-[8px] ${
                historicSubTab === "moments"
                  ? "border-[#854d0e] bg-[#facc15] text-[#422006] shadow-sm"
                  : "border-[#ca8a04] bg-[#fef9c3] text-[#713f12] hover:bg-[#fde047]"
              }`}
            >
              ★ Historic Moments ({VAULT_DATA.moments_historic.length})
            </button>
          </div>
          {historicSubTab === "moments" && voteState.user_vote !== null && (
            <span className="border-2 border-[#9a3412] bg-[#ffedd5] px-2.5 py-1 font-mono text-xs font-bold text-[#9a3412]">
              {voteState.total_votes} Global {voteState.total_votes === 1 ? "Vote" : "Votes"}
            </span>
          )}
        </div>

        {historicSubTab === "stats" ? (
          <div className="space-y-2.5">
            {/* Compact Historical Top Summary + Top Batter & Top Bowler */}
            <div className="grid grid-cols-2 gap-2 border-2 border-[#cbbd99] bg-white p-2.5 sm:grid-cols-3 lg:grid-cols-5">
              <div>
                <div className="font-pixel text-[6px] text-[#9a3412]">2024–26 RECORD</div>
                <div className="mt-0.5 font-mono text-sm font-extrabold text-[#1f241c]">
                  {h.wins}/{h.matches} Wins
                </div>
              </div>
              <div>
                <div className="font-pixel text-[6px] text-[#9a3412]">HIGHEST TOTAL</div>
                <div className="mt-0.5 font-mono text-sm font-extrabold text-[#1f241c]">
                  {h.highest_total}
                </div>
              </div>
              <div>
                <div className="font-pixel text-[6px] text-[#9a3412]">ERA HIGHLIGHT</div>
                <div className="mt-0.5 font-mono text-xs font-bold text-[#9a3412]">
                  2016 Champions · 2024 Final
                </div>
              </div>
              <div>
                <div className="font-pixel text-[6px] text-[#265917]">TOP BATTER (24–26)</div>
                <div className="mt-0.5 font-mono text-xs font-extrabold text-[#1f241c]">
                  {shortPlayerName(h.top_batter.name)} ({h.top_batter.runs})
                </div>
              </div>
              <div>
                <div className="font-pixel text-[6px] text-[#265917]">TOP BOWLER (24–26)</div>
                <div className="mt-0.5 font-mono text-xs font-extrabold text-[#1f241c]">
                  {shortPlayerName(h.top_bowler.name)} ({h.top_bowler.wickets}w)
                </div>
              </div>
            </div>

            {renderSideBySideExplorer(
              VAULT_DATA.stats_historical,
              activeHistStat,
              setSelectedHistStatId,
              "HISTORICAL STATS"
            )}
          </div>
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {VAULT_DATA.moments_historic.map((m: SrhMomentHistoric, idx: number) => {
              const isVoted = voteState.user_vote === m.id;
              const isRightCol = idx % 3 === 2;
              const showImg = Boolean(m.image) && hoveredMomentId === m.id;
              return (
                <div
                  key={m.id}
                  onMouseEnter={() => m.image && setHoveredMomentId(m.id)}
                  onMouseLeave={() => setHoveredMomentId(null)}
                  onClick={() => m.image && setZoomedMoment({ title: m.title, image: m.image })}
                  className={`relative flex flex-col justify-between border-2 p-2.5 transition-colors ${
                    m.image ? "cursor-pointer" : ""
                  } ${
                    isVoted
                      ? "border-[#ea580c] bg-[#fff7ed]"
                      : "border-[#cbbd99] bg-[#fbf7ec] hover:border-[#f97316]"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="border border-[#9a3412] bg-[#f97316] px-1.5 py-0.5 font-pixel text-[6px] text-white">
                        {m.year}
                      </span>
                      <span className="border border-[#cbbd99] bg-white px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#9a3412]">
                        {m.tag}
                      </span>
                    </div>
                    <h4 className="mt-1.5 text-xs font-extrabold leading-snug text-[#1f241c]">
                      {m.title}
                    </h4>
                    <p className="mt-1 text-[11px] leading-snug text-[#332d21]">{m.highlight}</p>
                    {m.image && (
                      <p className="mt-1 font-mono text-[10px] font-bold text-[#9a3412] lg:hidden">
                        📷 Tap card to view photo
                      </p>
                    )}
                  </div>
                  {renderVoteControl("historic", m.id, voteState)}

                  {showImg && (
                    <div
                      className={`pointer-events-none absolute z-40 hidden w-64 border-4 border-[#5b3d1e] bg-[#f4edd8] p-1.5 shadow-2xl lg:block ${
                        idx < 3 ? "top-0" : "bottom-0"
                      } ${isRightCol ? "right-full mr-2.5" : "left-full ml-2.5"}`}
                    >
                      <img
                        src={m.image ?? undefined}
                        alt={m.title}
                        className="max-h-52 w-full bg-white object-contain"
                      />
                      <p className="mt-1 truncate px-1 font-mono text-[10px] font-bold text-[#9a3412]">
                        {m.title}
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="SRH Dugout Vault"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-1.5 backdrop-blur-[2px] sm:p-3"
      onClick={onClose}
    >
      <motion.div
        initial={reducedMotion ? false : { opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={reducedMotion ? undefined : { opacity: 0, scale: 0.96, y: 12 }}
        transition={{ duration: reducedMotion ? 0 : 0.22 }}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[calc(100dvh-0.75rem)] w-full max-w-6xl flex-col overflow-hidden border-4 border-[#5b3d1e] bg-[#f4edd8] p-1 shadow-[0_24px_70px_rgba(0,0,0,0.75)] sm:max-h-[calc(100dvh-1.5rem)]"
      >
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden border-2 border-[#a89b7c] bg-[#f4edd8] text-[#1f241c]">
          {/* Header with SRH_symbol.jpg in top-left */}
          <header className="flex items-center justify-between gap-2 border-b-2 border-[#cbbd99] bg-[#fbf7ec] px-2.5 py-1.5 sm:px-4 sm:py-2">
            <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden border-2 border-[#ea580c] bg-white p-0.5 shadow-sm sm:h-10 sm:w-10">
                <img
                  src="/srh-symbol.jpg"
                  alt="Sunrisers Hyderabad Eagle"
                  className="h-full w-full object-contain"
                />
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="truncate font-pixel text-[9px] text-[#9a3412] sm:text-xs lg:text-sm">
                  SRH DUGOUT VAULT · ORANGE ARMY
                </h2>
                <p className="mt-0.5 hidden truncate text-[11px] text-[#4b4231] sm:block">
                  Sunrisers Hyderabad · 2027 Auction, 2024–2026 Stats &amp; Historic Era
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="min-h-[36px] shrink-0 border-2 border-[#5b3d1e] bg-[#f97316] px-2.5 py-1.5 font-pixel text-[7.5px] text-white shadow-sm hover:bg-[#ea580c] focus:outline-none focus:ring-2 focus:ring-[#facc15] sm:px-3 sm:text-[8px]"
            >
              ← Back
              <span className="hidden sm:inline"> to Pitch</span>
            </button>
          </header>

          {/* Top Horizontal Year Tabs (Full-Width Screen Layout) */}
          <nav
            aria-label="SRH Vault Years"
            className="srh-scroll flex items-center gap-1.5 overflow-x-auto border-b-2 border-[#cbbd99] bg-[#e6dcc0]/80 px-2.5 py-1.5 sm:px-4 sm:py-2"
          >
            {YEAR_TABS.map((t) => {
              const active = yearTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setYearTab(t.id);
                    setHoveredMatch(null);
                  }}
                  className={`flex min-h-[34px] shrink-0 items-center gap-1.5 border-2 px-2.5 py-1 transition-all focus:outline-none focus:ring-2 focus:ring-[#f97316] sm:gap-2 sm:px-3 sm:py-1.5 ${
                    active
                      ? "border-[#9a3412] bg-[#f97316] text-white shadow-sm"
                      : "border-[#cbbd99] bg-[#fbf7ec] text-[#1f241c] hover:border-[#f97316] hover:bg-white"
                  }`}
                >
                  <span className="font-pixel text-[8px] sm:text-[9px]">{t.label}</span>
                  <span
                    className={`font-mono text-[9.5px] font-bold sm:text-[10px] ${
                      active ? "text-orange-100" : "text-[#9a3412]"
                    }`}
                  >
                    {t.badge}
                  </span>
                </button>
              );
            })}
          </nav>

          {/* Full-Width Content Body */}
          <main className="srh-scroll min-h-0 flex-1 overflow-y-auto p-2.5 sm:p-3.5 lg:p-4">
            {yearTab === "2027" && render2027Tab()}
            {(yearTab === "2026" || yearTab === "2025" || yearTab === "2024") &&
              renderSeasonTab(yearTab)}
            {yearTab === "2013-2026" && renderHistoricTab()}
          </main>
        </div>
      </motion.div>

      {/* Expanded Chart Lightbox */}
      {zoomedChart && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Expanded chart: ${zoomedChart.title}`}
          onClick={(e) => {
            e.stopPropagation();
            setZoomedChart(null);
          }}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-2 backdrop-blur-sm sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[calc(100dvh-1rem)] w-full max-w-4xl overflow-y-auto border-4 border-[#5b3d1e] bg-[#f4edd8] p-2.5 shadow-2xl sm:max-h-[calc(100dvh-2rem)] sm:p-4"
          >
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <span className="shrink-0 border border-[#9a3412] bg-[#f97316] px-2 py-0.5 font-pixel text-[8px] text-white">
                  Q{zoomedChart.question_number}
                </span>
                <h3 className="min-w-0 break-words text-xs font-extrabold text-[#1f241c] sm:text-sm">
                  {zoomedChart.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setZoomedChart(null)}
                className="min-h-[36px] shrink-0 border-2 border-[#574b35] bg-[#e6dcc0] px-2.5 py-1 font-pixel text-[8px] text-[#1f241c] hover:bg-[#d8cbb0]"
              >
                ✕ Close
              </button>
            </div>
            {zoomedChart.chart && (
              <InteractiveSrhChart
                chart={zoomedChart.chart}
                height={typeof window !== "undefined" && window.innerHeight < 520 ? 220 : 380}
              />
            )}
            <p className="mt-2.5 border-l-4 border-[#f97316] bg-white px-3 py-2 text-xs text-[#1f241c]">
              {zoomedChart.insight}
            </p>
          </div>
        </div>
      )}

      {/* Mobile Tap-to-View Moment Photo Lightbox */}
      {zoomedMoment && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={zoomedMoment.title}
          onClick={(e) => {
            e.stopPropagation();
            setZoomedMoment(null);
          }}
          className="fixed inset-0 z-[65] flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[calc(100dvh-1.5rem)] w-full max-w-md overflow-y-auto border-4 border-[#5b3d1e] bg-[#f4edd8] p-3 shadow-2xl"
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="min-w-0 flex-1 font-mono text-xs font-extrabold text-[#9a3412]">
                {zoomedMoment.title}
              </p>
              <button
                type="button"
                onClick={() => setZoomedMoment(null)}
                className="min-h-[36px] shrink-0 border-2 border-[#574b35] bg-[#e6dcc0] px-2.5 py-1 font-pixel text-[8px] text-[#1f241c]"
              >
                ✕
              </button>
            </div>
            <img
              src={zoomedMoment.image}
              alt={zoomedMoment.title}
              className="max-h-[65dvh] w-full border-2 border-[#cbbd99] bg-white object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
};
