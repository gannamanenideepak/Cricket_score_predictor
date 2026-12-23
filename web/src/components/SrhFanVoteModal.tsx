import React, { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import rawVaultData from "../data/srhVaultData.json";
import { castSrhVote, fetchSrhVotes } from "../api/client";
import type {
  SrhMomentHistoric,
  SrhSeasonMoment,
  SrhVaultData,
  SrhVoteCategory,
  SrhVotesResponse,
} from "../types/cricket";

const VAULT_DATA = rawVaultData as SrhVaultData;
const VOTER_STORAGE_KEY = "srh_vault_voter_id";

function getOrCreateVoterId(): string {
  if (typeof window === "undefined") return "ssr-voter";
  try {
    const existing = window.localStorage.getItem(VOTER_STORAGE_KEY);
    if (existing && existing.trim()) return existing;
    const created = `srh_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    window.localStorage.setItem(VOTER_STORAGE_KEY, created);
    return created;
  } catch {
    return `srh_${Math.random().toString(36).slice(2, 10)}`;
  }
}

interface SrhFanVoteModalProps {
  reducedMotion: boolean;
  onClose: () => void;
}

const VOTE_TABS: Array<{ id: SrhVoteCategory; label: string; subtitle: string }> = [
  { id: "2026", label: "2026", subtitle: "Playoff Campaign" },
  { id: "2025", label: "2025", subtitle: "286/6 & 141*" },
  { id: "2024", label: "2024", subtitle: "Record 287/3 & Final" },
  { id: "historic", label: "2013–2026", subtitle: "All-Time Legends" },
];

export const SrhFanVoteModal: React.FC<SrhFanVoteModalProps> = ({ reducedMotion, onClose }) => {
  const voterId = useMemo(() => getOrCreateVoterId(), []);
  const [activeTab, setActiveTab] = useState<SrhVoteCategory>("2026");
  const [votesByCat, setVotesByCat] = useState<Record<SrhVoteCategory, SrhVotesResponse>>({
    "2026": { category: "2026", total_votes: 0, user_vote: null, counts: {} },
    "2025": { category: "2025", total_votes: 0, user_vote: null, counts: {} },
    "2024": { category: "2024", total_votes: 0, user_vote: null, counts: {} },
    historic: { category: "historic", total_votes: 0, user_vote: null, counts: {} },
  });
  const [votingBusyCat, setVotingBusyCat] = useState<SrhVoteCategory | null>(null);
  const [voteError, setVoteError] = useState<string | null>(null);
  const [hoveredMomentId, setHoveredMomentId] = useState<string | null>(null);
  const [zoomedPhoto, setZoomedPhoto] = useState<{ title: string; image: string } | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const cats: SrhVoteCategory[] = ["2026", "2025", "2024", "historic"];
      const results = await Promise.all(cats.map((c) => fetchSrhVotes(c, voterId)));
      if (!active) return;
      setVotesByCat((prev) => {
        const next = { ...prev };
        results.forEach((res, idx) => {
          if (res) next[cats[idx]] = res;
        });
        return next;
      });
    })();
    return () => {
      active = false;
    };
  }, [voterId]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (zoomedPhoto) setZoomedPhoto(null);
        else onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, zoomedPhoto]);

  const handleVote = async (category: SrhVoteCategory, momentId: string) => {
    if (votingBusyCat === category) return;
    setVotingBusyCat(category);
    setVoteError(null);
    const live = await castSrhVote(category, momentId, voterId);
    if (live) {
      setVotesByCat((prev) => ({ ...prev, [category]: live }));
    } else {
      setVoteError("Could not reach the voting server. Please check your connection and try again.");
    }
    setVotingBusyCat(null);
  };

  const voteState = votesByCat[activeTab];
  const momentsList: Array<{
    id: string;
    badge: string;
    subBadge: string;
    title: string;
    highlight: string;
    image?: string | null;
  }> =
    activeTab === "historic"
      ? VAULT_DATA.moments_historic.map((m: SrhMomentHistoric) => ({
          id: m.id,
          badge: String(m.year),
          subBadge: m.tag,
          title: m.title,
          highlight: m.highlight,
          image: m.image,
        }))
      : (VAULT_DATA.season_data[activeTab]?.moments ?? []).map((m: SrhSeasonMoment, idx: number) => ({
          id: m.id,
          badge: `#${idx + 1} · ${m.date}`,
          subBadge: `vs ${m.opponent}`,
          title: m.title,
          highlight: m.highlight,
          image: m.image,
        }));

  // Compute leader for the active category
  const totalVotes = voteState.total_votes;
  let topMoment: (typeof momentsList)[number] | null = null;
  let topVotes = 0;
  for (const m of momentsList) {
    const c = voteState.counts[m.id] ?? 0;
    if (c > topVotes) {
      topVotes = c;
      topMoment = m;
    }
  }
  const topPct = totalVotes > 0 && topVotes > 0 ? Math.round((topVotes / totalVotes) * 100) : 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Orange Army Fan Voting"
      className="safe-pad-x fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-2 backdrop-blur-sm sm:p-3"
      onClick={onClose}
    >
      <motion.div
        initial={reducedMotion ? false : { opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={reducedMotion ? undefined : { opacity: 0, scale: 0.96, y: 12 }}
        transition={{ duration: reducedMotion ? 0 : 0.2 }}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[calc(100dvh-1rem)] w-full max-w-5xl flex-col overflow-hidden border-4 border-[#5b3d1e] bg-[#f4edd8] p-1 shadow-[0_24px_70px_rgba(0,0,0,0.8)]"
      >
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden border-2 border-[#a89b7c] bg-[#f4edd8] text-[#1f241c]">
          {/* Header */}
          <header className="flex items-center justify-between gap-2 border-b-2 border-[#cbbd99] bg-gradient-to-r from-[#fff7ed] via-[#ffedd5] to-[#fef3c7] px-3 py-2 sm:px-4">
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden border-2 border-[#ea580c] bg-white p-0.5 shadow-sm sm:h-10 sm:w-10">
                <img src="/srh-symbol.jpg" alt="SRH" className="h-full w-full object-contain" />
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="truncate font-pixel text-[9.5px] text-[#c2410c] sm:text-xs">
                  ★ ORANGE ARMY FAN STAND · VOTE BEST MOMENTS
                </h2>
                <p className="mt-0.5 hidden truncate text-[11px] font-medium text-[#574b35] sm:block">
                  Pick your #1 moment in every era (2026, 2025, 2024 &amp; Historic) and see live fan results!
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[36px] shrink-0 border-2 border-[#5b3d1e] bg-[#f97316] px-2.5 py-1.5 font-pixel text-[7.5px] text-white shadow-sm hover:bg-[#ea580c]"
            >
              ← Back
            </button>
          </header>

          {/* Year Tabs */}
          <nav
            aria-label="Vote Categories"
            className="srh-scroll flex items-center gap-1.5 overflow-x-auto border-b-2 border-[#cbbd99] bg-[#e6dcc0]/85 px-3 py-2"
          >
            {VOTE_TABS.map((t) => {
              const active = activeTab === t.id;
              const voted = votesByCat[t.id].user_vote !== null;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(t.id);
                    setVoteError(null);
                  }}
                  className={`flex min-h-[36px] shrink-0 items-center gap-2 border-2 px-3 py-1.5 transition-all ${
                    active
                      ? "border-[#9a3412] bg-[#f97316] text-white shadow-sm"
                      : "border-[#cbbd99] bg-[#fbf7ec] text-[#1f241c] hover:border-[#f97316]"
                  }`}
                >
                  <span className="font-pixel text-[8px] sm:text-[9px]">{t.label}</span>
                  <span
                    className={`font-mono text-[10px] font-bold ${
                      active ? "text-orange-100" : "text-[#9a3412]"
                    }`}
                  >
                    {voted ? "✓ Voted" : t.subtitle}
                  </span>
                </button>
              );
            })}
          </nav>

          {/* Main Body */}
          <main className="srh-scroll min-h-0 flex-1 space-y-3 overflow-y-auto p-3 sm:p-4">
            {/* Live Fan Poll Summary + #1 Leader Banner */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-2 border-[#ea580c] bg-[#fff7ed] p-2.5 shadow-sm">
              <div className="min-w-0 flex-1">
                <div className="font-pixel text-[7.5px] text-[#c2410c]">
                  {activeTab === "historic" ? "2013–2026 HISTORIC" : `IPL ${activeTab}`} FAN POLL LEADER
                </div>
                {topMoment && topVotes > 0 ? (
                  <p className="mt-1 font-mono text-xs font-extrabold text-[#1f241c]">
                    🏆 {topMoment.title}{" "}
                    <span className="text-[#ea580c]">
                      ({topVotes} {topVotes === 1 ? "vote" : "votes"} · {topPct}%)
                    </span>
                  </p>
                ) : (
                  <p className="mt-1 font-mono text-xs font-semibold text-[#574b35]">
                    No votes yet for {activeTab === "historic" ? "Historic" : activeTab} — cast the first vote!
                  </p>
                )}
              </div>
              <div className="shrink-0 border-2 border-[#9a3412] bg-[#facc15] px-2.5 py-1 font-mono text-xs font-extrabold text-[#422006]">
                {totalVotes} Total {totalVotes === 1 ? "Vote" : "Votes"}
              </div>
            </div>

            {voteError && (
              <div className="border-2 border-red-500 bg-red-100 px-3 py-2 text-xs font-bold text-red-900">
                {voteError}
              </div>
            )}

            {/* Moments Grid (Big Heading + Description, Hover Side Image Popover) */}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {momentsList.map((m, idx) => {
                const count = voteState.counts[m.id] ?? 0;
                const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
                const isUserPick = voteState.user_vote === m.id;
                const isLeader = topVotes > 0 && count === topVotes;
                const isBusy = votingBusyCat === activeTab;
                const isRightCol = idx % 3 === 2;
                const showHoverImg = Boolean(m.image) && hoveredMomentId === m.id;

                return (
                  <div
                    key={m.id}
                    onMouseEnter={() => m.image && setHoveredMomentId(m.id)}
                    onMouseLeave={() => setHoveredMomentId(null)}
                    className={`relative flex flex-col justify-between border-2 p-3 transition-colors ${
                      isUserPick
                        ? "border-[#16a34a] bg-[#f0fdf4]"
                        : isLeader
                          ? "border-[#ea580c] bg-[#fff7ed]"
                          : "border-[#cbbd99] bg-[#fbf7ec] hover:border-[#f97316]"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="border border-[#9a3412] bg-[#f97316] px-1.5 py-0.5 font-pixel text-[6.5px] text-white">
                          {m.badge}
                        </span>
                        <span className="truncate font-mono text-[10px] font-bold text-[#c2410c]">
                          {isLeader ? "🏆 #1 LEADER" : m.subBadge}
                        </span>
                      </div>

                      <h3 className="mt-2.5 text-sm font-extrabold leading-snug text-[#1f241c] sm:text-base">
                        {m.title}
                      </h3>
                      <p className="mt-1.5 text-xs leading-relaxed text-[#332d21]">
                        {m.highlight}
                      </p>

                      {m.image && (
                        <button
                          type="button"
                          onClick={() => setZoomedPhoto({ title: m.title, image: m.image! })}
                          className="mt-2 inline-block font-mono text-[10.5px] font-bold text-[#9a3412] underline lg:hidden"
                        >
                          📷 Tap to view photo
                        </button>
                      )}
                    </div>

                    {/* Vote Bar + Action */}
                    <div className="mt-3 border-t border-[#e6dcc0] pt-2.5">
                      <div className="mb-1.5 flex items-center justify-between font-mono text-[10.5px] font-bold">
                        <span className="text-[#4b4231]">
                          {count} {count === 1 ? "vote" : "votes"}
                        </span>
                        <span className="text-[#ea580c]">{pct}%</span>
                      </div>
                      <div className="mb-2 h-2 w-full overflow-hidden border border-[#cbbd99] bg-white">
                        <div
                          className={`h-full transition-all duration-300 ${
                            isUserPick ? "bg-[#16a34a]" : "bg-[#f97316]"
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleVote(activeTab, m.id)}
                        className={`min-h-[36px] w-full border-2 px-3 py-1.5 font-pixel text-[7.5px] transition-colors ${
                          isUserPick
                            ? "border-[#14532d] bg-[#22c55e] text-[#052e16]"
                            : "border-[#9a3412] bg-[#f97316] text-white hover:bg-[#ea580c]"
                        } disabled:opacity-60`}
                      >
                        {isBusy ? "SAVING..." : isUserPick ? "YOUR PICK ✓" : "VOTE FOR THIS"}
                      </button>
                    </div>

                    {/* Desktop Hover Side Popover (uncropped image beside card) */}
                    {showHoverImg && (
                      <div
                        className={`pointer-events-none absolute z-40 hidden w-64 border-4 border-[#5b3d1e] bg-[#f4edd8] p-1.5 shadow-2xl lg:block ${
                          idx < 3 ? "top-0" : "bottom-0"
                        } ${isRightCol ? "right-full mr-2.5" : "left-full ml-2.5"}`}
                      >
                        <img
                          src={m.image!}
                          alt={m.title}
                          className="max-h-56 w-full bg-white object-contain"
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
          </main>
        </div>
      </motion.div>

      {/* Enlarged Moment Photo Lightbox */}
      {zoomedPhoto && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={zoomedPhoto.title}
          onClick={(e) => {
            e.stopPropagation();
            setZoomedPhoto(null);
          }}
          className="fixed inset-0 z-[65] flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[calc(100dvh-1.5rem)] w-full max-w-md overflow-y-auto border-4 border-[#5b3d1e] bg-[#f4edd8] p-3 shadow-2xl"
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="min-w-0 flex-1 font-mono text-xs font-extrabold text-[#9a3412]">
                {zoomedPhoto.title}
              </p>
              <button
                type="button"
                onClick={() => setZoomedPhoto(null)}
                className="min-h-[34px] shrink-0 border-2 border-[#574b35] bg-[#e6dcc0] px-2.5 py-1 font-pixel text-[8px] text-[#1f241c]"
              >
                ✕
              </button>
            </div>
            <img
              src={zoomedPhoto.image}
              alt={zoomedPhoto.title}
              className="max-h-[65dvh] w-full border-2 border-[#cbbd99] bg-white object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
};
