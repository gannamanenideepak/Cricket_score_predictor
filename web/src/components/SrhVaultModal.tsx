import React, { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import rawVaultData from "../data/srhVaultData.json";
import { castSrhVote, fetchSrhVotes } from "../api/client";
import { InteractiveSrhChart } from "./InteractiveSrhChart";
import type {
  SrhMoment2026,
  SrhMomentHistoric,
  SrhStatChartItem,
  SrhVaultData,
  SrhVoteCategory,
  SrhVotesResponse,
} from "../types/cricket";

const VAULT_DATA = rawVaultData as unknown as SrhVaultData;

type SidebarSection = "moments_2026" | "stats_2026" | "moments_historic" | "stats_historic";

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

const SIDEBAR_TABS: Array<{
  id: SidebarSection;
  label: string;
  sub: string;
  badge: string;
}> = [
  { id: "moments_2026", label: "Best Moments · 2026", sub: "Live Global Fan Poll", badge: "5" },
  { id: "stats_2026", label: "2026 Season Stats", sub: "Interactive Charts", badge: "15" },
  { id: "moments_historic", label: "Historic Moments", sub: "2013–2026 Era Vote", badge: "6" },
  { id: "stats_historic", label: "Historical Stats", sub: "Interactive Charts", badge: "18" },
];

export const SrhVaultModal: React.FC<SrhVaultModalProps> = ({ reducedMotion, onClose }) => {
  const voterId = useMemo(() => getOrCreateVoterId(), []);
  const [section, setSection] = useState<SidebarSection>("moments_2026");

  const [selected2026StatId, setSelected2026StatId] = useState<string>(
    VAULT_DATA.stats_2026[0]?.id ?? ""
  );
  const [selectedHistStatId, setSelectedHistStatId] = useState<string>(
    VAULT_DATA.stats_historical[0]?.id ?? ""
  );

  const [votes2026, setVotes2026] = useState<SrhVotesResponse>({
    category: "2026",
    total_votes: 0,
    user_vote: null,
    counts: {},
  });
  const [votesHistoric, setVotesHistoric] = useState<SrhVotesResponse>({
    category: "historic",
    total_votes: 0,
    user_vote: null,
    counts: {},
  });
  const [votingMomentId, setVotingMomentId] = useState<string | null>(null);
  const [zoomedChart, setZoomedChart] = useState<SrhStatChartItem | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const [v26, vHist] = await Promise.all([
        fetchSrhVotes("2026", voterId),
        fetchSrhVotes("historic", voterId),
      ]);
      if (!active) return;
      setVotes2026(v26 ?? readOfflineVotes("2026"));
      setVotesHistoric(vHist ?? readOfflineVotes("historic"));
    })();
    return () => {
      active = false;
    };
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
    if (category === "2026") setVotes2026(nextState);
    else setVotesHistoric(nextState);
    setVotingMomentId(null);
  };

  const active2026Stat =
    VAULT_DATA.stats_2026.find((s) => s.id === selected2026StatId) ?? VAULT_DATA.stats_2026[0];
  const activeHistStat =
    VAULT_DATA.stats_historical.find((s) => s.id === selectedHistStatId) ??
    VAULT_DATA.stats_historical[0];

  const renderVoteBar = (
    category: SrhVoteCategory,
    momentId: string,
    voteState: SrhVotesResponse
  ) => {
    const count = voteState.counts[momentId] ?? 0;
    const total = voteState.total_votes;
    const pct = total > 0 ? Math.round((count / total) * 100) : 0;
    const isVoted = voteState.user_vote === momentId;
    const isBusy = votingMomentId === momentId;

    return (
      <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex-1">
          <div className="mb-1 flex items-center justify-between font-mono text-[11px] font-semibold">
            <span className="text-[#9a3412]">{pct}% fan share</span>
            <span className="text-[#4b4231]">
              {count} {count === 1 ? "vote" : "votes"}
            </span>
          </div>
          <div className="h-3 w-full overflow-hidden border-2 border-[#5b3d1e] bg-[#e6dcc0] p-0.5">
            <div
              className={`h-full transition-all duration-300 ${
                isVoted ? "bg-[#ea580c]" : "bg-[#f97316]"
              }`}
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        <button
          type="button"
          disabled={isBusy}
          onClick={() => handleVote(category, momentId)}
          className={`shrink-0 border-2 px-3 py-1.5 font-pixel text-[8px] transition-colors focus:outline-none focus:ring-2 focus:ring-[#f97316] ${
            isVoted
              ? "border-[#14532d] bg-[#22c55e] text-[#052e16]"
              : "border-[#9a3412] bg-[#f97316] text-white hover:bg-[#ea580c]"
          } disabled:opacity-60`}
        >
          {isBusy ? "VOTING..." : isVoted ? "VOTED ✓" : "VOTE"}
        </button>
      </div>
    );
  };

  const renderMoments2026 = () => (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#cbbd99] pb-2.5">
        <div>
          <h3 className="font-pixel text-[10px] text-[#9a3412]">
            BEST MOMENTS OF SRH · 2026 SEASON
          </h3>
          <p className="mt-0.5 text-xs text-[#4b4231]">
            Vote for your favourite 2026 Sunrisers victory — live global fan poll.
          </p>
        </div>
        <span className="border-2 border-[#9a3412] bg-[#ffedd5] px-2.5 py-1 font-mono text-xs font-bold text-[#9a3412]">
          {votes2026.total_votes} Global {votes2026.total_votes === 1 ? "Vote" : "Votes"}
        </span>
      </div>

      <div className="grid gap-3">
        {VAULT_DATA.moments_2026.map((m: SrhMoment2026, idx: number) => {
          const isVoted = votes2026.user_vote === m.id;
          return (
            <div
              key={m.id}
              className={`border-2 p-3.5 transition-colors ${
                isVoted
                  ? "border-[#ea580c] bg-[#fff7ed]"
                  : "border-[#cbbd99] bg-[#fbf7ec] hover:border-[#f97316]"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <span className="border border-[#9a3412] bg-[#f97316] px-1.5 py-0.5 font-pixel text-[7px] text-white">
                    #{idx + 1} · 2026
                  </span>
                  <h4 className="mt-1.5 text-sm font-extrabold text-[#1f241c]">{m.title}</h4>
                  <p className="mt-0.5 font-mono text-[11px] font-semibold text-[#c2410c]">
                    {m.date} · vs {m.opponent} · {m.venue}
                  </p>
                </div>
                <div className="border-2 border-[#cbbd99] bg-white px-2.5 py-1 text-right font-mono text-xs">
                  <div className="font-bold text-[#1f241c]">{m.score}</div>
                  <div className="text-[11px] font-bold text-[#166534]">{m.result}</div>
                </div>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#332d21]">{m.highlight}</p>
              {renderVoteBar("2026", m.id, votes2026)}
            </div>
          );
        })}
      </div>
    </div>
  );

  const renderHistoricMoments = () => (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#cbbd99] pb-2.5">
        <div>
          <h3 className="font-pixel text-[10px] text-[#9a3412]">
            ICONIC SRH MOMENTS (2013–2026)
          </h3>
          <p className="mt-0.5 text-xs text-[#4b4231]">
            From the 2016 Championship to the 287/3 blitz — vote for the all-time greatest SRH moment.
          </p>
        </div>
        <span className="border-2 border-[#9a3412] bg-[#ffedd5] px-2.5 py-1 font-mono text-xs font-bold text-[#9a3412]">
          {votesHistoric.total_votes} Global {votesHistoric.total_votes === 1 ? "Vote" : "Votes"}
        </span>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {VAULT_DATA.moments_historic.map((m: SrhMomentHistoric) => {
          const isVoted = votesHistoric.user_vote === m.id;
          return (
            <div
              key={m.id}
              className={`flex flex-col justify-between border-2 p-3.5 transition-colors ${
                isVoted
                  ? "border-[#ea580c] bg-[#fff7ed]"
                  : "border-[#cbbd99] bg-[#fbf7ec] hover:border-[#f97316]"
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="border border-[#9a3412] bg-[#f97316] px-2 py-0.5 font-pixel text-[7px] text-white">
                    {m.year}
                  </span>
                  <span className="border border-[#cbbd99] bg-white px-2 py-0.5 font-mono text-[10px] font-bold text-[#9a3412]">
                    {m.tag}
                  </span>
                </div>
                <h4 className="mt-2 text-sm font-extrabold text-[#1f241c]">{m.title}</h4>
                <p className="mt-0.5 font-mono text-[11px] font-semibold text-[#c2410c]">
                  vs {m.opponent} · {m.venue}
                </p>
                <p className="mt-2 text-xs leading-relaxed text-[#332d21]">{m.highlight}</p>
              </div>
              {renderVoteBar("historic", m.id, votesHistoric)}
            </div>
          );
        })}
      </div>
    </div>
  );

  const renderChartExplorer = (
    items: SrhStatChartItem[],
    activeItem: SrhStatChartItem | undefined,
    onSelect: (id: string) => void,
    heading: string
  ) => (
    <div className="space-y-3">
      {activeItem && (
        <div className="border-2 border-[#cbbd99] bg-[#fbf7ec] p-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="border border-[#9a3412] bg-[#f97316] px-1.5 py-0.5 font-pixel text-[7px] text-white">
                Q{activeItem.question_number}
              </span>
              <h4 className="text-sm font-extrabold text-[#1f241c]">{activeItem.title}</h4>
            </div>
            <button
              type="button"
              onClick={() => setZoomedChart(activeItem)}
              className="border-2 border-[#574b35] bg-[#e6dcc0] px-2.5 py-1 font-pixel text-[7px] text-[#1f241c] hover:bg-[#d8cbb0]"
            >
              ⤢ Expand Chart
            </button>
          </div>

          {activeItem.chart ? (
            <InteractiveSrhChart chart={activeItem.chart} height={290} />
          ) : null}

          <p className="mt-2.5 border-l-4 border-[#f97316] bg-white px-3 py-2 text-xs font-medium leading-relaxed text-[#1f241c]">
            {activeItem.insight}
          </p>
        </div>
      )}

      <div>
        <div className="mb-2 flex items-center justify-between">
          <span className="font-pixel text-[8px] text-[#265917]">
            {heading} · {items.length} QUESTIONS
          </span>
          <span className="font-mono text-[11px] text-[#574b35]">
            Hover bars/points for exact stats
          </span>
        </div>
        <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => {
            const active = activeItem?.id === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelect(item.id)}
                className={`flex items-start gap-2 border-2 px-2.5 py-2 text-left transition-colors focus:outline-none focus:ring-2 focus:ring-[#f97316] ${
                  active
                    ? "border-[#ea580c] bg-[#ffedd5] text-[#7c2d12]"
                    : "border-[#cbbd99] bg-[#fbf7ec] text-[#1f241c] hover:border-[#f97316] hover:bg-white"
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
    </div>
  );

  const render2026Stats = () => {
    const k = VAULT_DATA.kpis_2026;
    return (
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {[
            { label: "MATCHES", val: String(k.matches) },
            { label: "WINS", val: String(k.wins) },
            { label: "TOTAL RUNS", val: k.total_runs.toLocaleString() },
            { label: "SIXES", val: String(k.sixes) },
            { label: "TOP BATTER", val: `${k.top_batter.name.split(" ").pop()} ${k.top_batter.runs}` },
            { label: "TOP BOWLER", val: `${k.top_bowler.name.split(" ").pop()} ${k.top_bowler.wickets}w` },
          ].map((kpi) => (
            <div key={kpi.label} className="border-2 border-[#cbbd99] bg-white px-2.5 py-2">
              <div className="font-pixel text-[6px] text-[#9a3412]">{kpi.label}</div>
              <div className="mt-1 truncate font-mono text-sm font-extrabold text-[#1f241c]">
                {kpi.val}
              </div>
            </div>
          ))}
        </div>
        {renderChartExplorer(
          VAULT_DATA.stats_2026,
          active2026Stat,
          setSelected2026StatId,
          "2026 SEASON DEEP DIVE"
        )}
      </div>
    );
  };

  const renderHistoricalStats = () => {
    const h = VAULT_DATA.kpis_historical;
    return (
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {[
            { label: "2024-26 GAMES", val: String(h.matches) },
            { label: "WINS", val: String(h.wins) },
            { label: "TOTAL RUNS", val: h.total_runs.toLocaleString() },
            { label: "SIXES", val: String(h.sixes) },
            { label: "HIGHEST", val: h.highest_total },
            { label: "TOP BOWLER", val: `${h.top_bowler.name.split(" ").pop()} ${h.top_bowler.wickets}w` },
          ].map((kpi) => (
            <div key={kpi.label} className="border-2 border-[#cbbd99] bg-white px-2.5 py-2">
              <div className="font-pixel text-[6px] text-[#9a3412]">{kpi.label}</div>
              <div className="mt-1 truncate font-mono text-sm font-extrabold text-[#1f241c]">
                {kpi.val}
              </div>
            </div>
          ))}
        </div>

        <div className="grid gap-2 sm:grid-cols-3">
          {h.season_breakdown.map((sb) => (
            <div key={sb.season} className="border-2 border-[#cbbd99] bg-white px-3 py-2 font-mono text-xs">
              <div className="flex items-center justify-between font-bold text-[#9a3412]">
                <span>IPL {sb.season}</span>
                <span>{sb.wins}/{sb.matches} Wins</span>
              </div>
              <div className="mt-1 text-[11px] text-[#332d21]">
                {sb.total_runs.toLocaleString()} runs · {sb.sixes} 6s · High {sb.highest_total}
              </div>
            </div>
          ))}
        </div>

        {renderChartExplorer(
          VAULT_DATA.stats_historical,
          activeHistStat,
          setSelectedHistStatId,
          "HISTORICAL SRH ANALYTICS"
        )}
      </div>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="SRH Dugout Vault"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-2 backdrop-blur-[2px] sm:p-5"
      onClick={onClose}
    >
      <motion.div
        initial={reducedMotion ? false : { opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={reducedMotion ? undefined : { opacity: 0, scale: 0.96, y: 12 }}
        transition={{ duration: reducedMotion ? 0 : 0.22 }}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden border-4 border-[#5b3d1e] bg-[#f4edd8] p-1 shadow-[0_24px_70px_rgba(0,0,0,0.75)]"
      >
        <div className="flex max-h-[90vh] flex-col overflow-hidden border-2 border-[#a89b7c] bg-[#f4edd8] text-[#1f241c]">
          {/* Header with SRH_symbol.jpg in top-left */}
          <header className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#cbbd99] bg-[#fbf7ec] px-4 py-3 sm:px-5">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden border-2 border-[#ea580c] bg-white p-0.5 shadow-sm">
                <img
                  src="/srh-symbol.jpg"
                  alt="Sunrisers Hyderabad Eagle"
                  className="h-full w-full object-contain"
                />
              </div>
              <div>
                <h2 className="font-pixel text-[11px] text-[#9a3412] sm:text-sm">
                  SRH DUGOUT VAULT · ORANGE ARMY
                </h2>
                <p className="mt-0.5 text-xs text-[#4b4231]">
                  Sunrisers Hyderabad · Bird&apos;s-Eye Uppal Command Center
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="border-2 border-[#5b3d1e] bg-[#f97316] px-3 py-1.5 font-pixel text-[8px] text-white shadow-sm hover:bg-[#ea580c] focus:outline-none focus:ring-2 focus:ring-[#facc15]"
            >
              ← Back to Pitch
            </button>
          </header>

          {/* Body */}
          <div className="grid min-h-0 flex-1 md:grid-cols-[245px_1fr]">
            <aside className="flex flex-row gap-1.5 overflow-x-auto border-b-2 border-[#cbbd99] bg-[#e6dcc0]/60 p-3 md:flex-col md:overflow-y-auto md:border-b-0 md:border-r-2">
              {SIDEBAR_TABS.map((t) => {
                const active = section === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSection(t.id)}
                    className={`flex min-w-[165px] shrink-0 items-center justify-between gap-2 border-2 px-3 py-2.5 text-left transition-all md:min-w-0 ${
                      active
                        ? "border-[#9a3412] bg-[#f97316] text-white shadow-sm"
                        : "border-[#cbbd99] bg-[#fbf7ec] text-[#1f241c] hover:border-[#f97316] hover:bg-white"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="truncate text-xs font-extrabold">{t.label}</div>
                      <div
                        className={`truncate font-mono text-[10px] ${
                          active ? "text-orange-100" : "text-[#574b35]"
                        }`}
                      >
                        {t.sub}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 px-1.5 py-0.5 font-pixel text-[7px] ${
                        active ? "bg-white text-[#9a3412]" : "bg-[#e6dcc0] text-[#574b35]"
                      }`}
                    >
                      {t.badge}
                    </span>
                  </button>
                );
              })}

              <div className="mt-auto hidden border-2 border-[#cbbd99] bg-[#fbf7ec] p-3 md:block">
                <p className="font-pixel text-[7px] text-[#9a3412]">ORANGE ARMY INTEL</p>
                <p className="mt-1.5 text-[11px] leading-relaxed text-[#4b4231]">
                  Hover over any chart bar, point, slice, or cell for exact ball-by-ball stats.
                </p>
              </div>
            </aside>

            <main className="min-h-0 overflow-y-auto p-3.5 sm:p-5">
              {section === "moments_2026" && renderMoments2026()}
              {section === "stats_2026" && render2026Stats()}
              {section === "moments_historic" && renderHistoricMoments()}
              {section === "stats_historic" && renderHistoricalStats()}
            </main>
          </div>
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
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[92vh] w-full max-w-4xl overflow-y-auto border-4 border-[#5b3d1e] bg-[#f4edd8] p-4 shadow-2xl"
          >
            <div className="mb-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="border border-[#9a3412] bg-[#f97316] px-2 py-0.5 font-pixel text-[8px] text-white">
                  Q{zoomedChart.question_number}
                </span>
                <h3 className="text-sm font-extrabold text-[#1f241c]">{zoomedChart.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setZoomedChart(null)}
                className="border-2 border-[#574b35] bg-[#e6dcc0] px-2.5 py-1 font-pixel text-[8px] text-[#1f241c] hover:bg-[#d8cbb0]"
              >
                ✕ Close
              </button>
            </div>
            {zoomedChart.chart && <InteractiveSrhChart chart={zoomedChart.chart} height={420} />}
            <p className="mt-3 border-l-4 border-[#f97316] bg-white px-3 py-2 text-xs text-[#1f241c]">
              {zoomedChart.insight}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
