import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import rawVaultData from "../data/srhVaultData.json";
import { InteractiveSrhChart } from "./InteractiveSrhChart";
import type {
  SrhSeasonDataEntry,
  SrhSeasonMatch,
  SrhStatChartItem,
  SrhVaultData,
} from "../types/cricket";

const VAULT_DATA = rawVaultData as unknown as SrhVaultData;

type YearTab = "2027" | "2026" | "2025" | "2024" | "2013-2026";
type SeasonYear = "2026" | "2025" | "2024";

interface SrhVaultModalProps {
  reducedMotion: boolean;
  onClose: () => void;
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
  const [yearTab, setYearTab] = useState<YearTab>("2027");

  const [selectedStatByYear, setSelectedStatByYear] = useState<Record<SeasonYear, string>>({
    "2026": VAULT_DATA.season_data["2026"]?.stats[0]?.id ?? "",
    "2025": VAULT_DATA.season_data["2025"]?.stats[0]?.id ?? "",
    "2024": VAULT_DATA.season_data["2024"]?.stats[0]?.id ?? "",
  });
  const [selectedHistStatId, setSelectedHistStatId] = useState<string>(
    VAULT_DATA.stats_historical[0]?.id ?? ""
  );

  const [hoveredMatch, setHoveredMatch] = useState<number | null>(null);
  const [carouselPaused, setCarouselPaused] = useState<boolean>(false);
  const [zoomedChart, setZoomedChart] = useState<SrhStatChartItem | null>(null);

  // Auto-advance the active Interactive Analytics Chart every 3 seconds
  useEffect(() => {
    if (yearTab === "2027" || carouselPaused || zoomedChart) return;
    const timer = window.setInterval(() => {
      if (yearTab === "2013-2026") {
        const list = VAULT_DATA.stats_historical;
        if (list.length === 0) return;
        setSelectedHistStatId((prev) => {
          const idx = list.findIndex((s) => s.id === prev);
          return list[(idx + 1) % list.length].id;
        });
      } else {
        const list = VAULT_DATA.season_data[yearTab]?.stats ?? [];
        if (list.length === 0) return;
        setSelectedStatByYear((prev) => {
          const idx = list.findIndex((s) => s.id === prev[yearTab]);
          return { ...prev, [yearTab]: list[(idx + 1) % list.length].id };
        });
      }
    }, 3000);
    return () => window.clearInterval(timer);
  }, [yearTab, carouselPaused, zoomedChart]);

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

  /** LinkedIn-style Interactive Chart Carousel (Left) + All Question Buttons (Right, no scrollbar) */
  const renderSideBySideExplorer = (
    items: SrhStatChartItem[],
    activeItem: SrhStatChartItem | undefined,
    onSelect: (id: string) => void,
    heading: string
  ) => {
    const activeIndex = activeItem ? items.findIndex((i) => i.id === activeItem.id) : 0;
    const safeIdx = activeIndex >= 0 ? activeIndex : 0;
    const goPrev = () => {
      if (items.length === 0) return;
      onSelect(items[(safeIdx - 1 + items.length) % items.length].id);
    };
    const goNext = () => {
      if (items.length === 0) return;
      onSelect(items[(safeIdx + 1) % items.length].id);
    };

    return (
      <div className="grid items-stretch gap-2.5 lg:grid-cols-[1fr_320px]">
        {/* Left: LinkedIn-Style Interactive Chart Carousel */}
        {activeItem && (
          <div
            onMouseEnter={() => setCarouselPaused(true)}
            onMouseLeave={() => setCarouselPaused(false)}
            className="relative flex min-w-0 flex-col justify-between border-2 border-[#cbbd99] bg-[#fbf7ec] p-2.5"
          >
            <div className="min-w-0">
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <span className="shrink-0 border border-[#9a3412] bg-[#f97316] px-1.5 py-0.5 font-pixel text-[7px] text-white">
                    {safeIdx + 1} / {items.length}
                  </span>
                  <h4 className="min-w-0 truncate text-xs font-extrabold text-[#1f241c] sm:text-sm">
                    {activeItem.title}
                  </h4>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setCarouselPaused((p) => !p)}
                    className={`min-h-[28px] border-2 px-2 py-0.5 font-pixel text-[6.5px] ${
                      carouselPaused
                        ? "border-[#9a3412] bg-[#ffedd5] text-[#9a3412]"
                        : "border-[#166534] bg-[#dcfce7] text-[#14532d]"
                    }`}
                  >
                    {carouselPaused ? "▶ 3S" : "⏸ 3S"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoomedChart(activeItem)}
                    className="min-h-[28px] border-2 border-[#574b35] bg-[#e6dcc0] px-2 py-0.5 font-pixel text-[6.5px] text-[#1f241c] hover:bg-[#d8cbb0]"
                  >
                    ⤢ Expand
                  </button>
                </div>
              </div>

              {/* Carousel Stage with Left/Right LinkedIn-style Arrow Buttons */}
              <div className="relative flex items-center">
                <button
                  type="button"
                  onClick={goPrev}
                  aria-label="Previous chart"
                  className="absolute left-1.5 z-10 flex h-8 w-8 items-center justify-center rounded-full border-2 border-[#5b3d1e] bg-[#f4edd8]/95 font-pixel text-[9px] text-[#1f241c] shadow-md hover:bg-[#f97316] hover:text-white"
                >
                  ◀
                </button>
                <div className="w-full min-w-0">
                  {activeItem.chart && <InteractiveSrhChart chart={activeItem.chart} height={240} />}
                </div>
                <button
                  type="button"
                  onClick={goNext}
                  aria-label="Next chart"
                  className="absolute right-1.5 z-10 flex h-8 w-8 items-center justify-center rounded-full border-2 border-[#5b3d1e] bg-[#f4edd8]/95 font-pixel text-[9px] text-[#1f241c] shadow-md hover:bg-[#f97316] hover:text-white"
                >
                  ▶
                </button>
              </div>
            </div>

            <div className="mt-2 space-y-1.5">
              <p className="border-l-4 border-[#f97316] bg-white px-2.5 py-1.5 text-[11px] font-medium leading-snug text-[#1f241c]">
                {activeItem.insight}
              </p>

              {/* Continuous LinkedIn-style Carousel Dots */}
              <div className="flex flex-wrap items-center justify-center gap-1.5 pt-0.5">
                {items.map((item, idx) => {
                  const active = idx === safeIdx;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-label={`Slide ${idx + 1}: ${item.title}`}
                      onClick={() => onSelect(item.id)}
                      className={`h-2 rounded-full transition-all ${
                        active
                          ? "w-5 bg-[#f97316]"
                          : "w-2 bg-[#cbbd99] hover:bg-[#ea580c]"
                      }`}
                    />
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Right: All Question Buttons in a Single No-Scroll Grid */}
        <div className="flex min-w-0 flex-col justify-between border-2 border-[#cbbd99] bg-[#fbf7ec] p-2">
          <div className="mb-1.5 flex items-center justify-between gap-1 border-b border-[#e6dcc0] pb-1">
            <span className="font-pixel text-[6.5px] text-[#265917]">
              {heading} ({items.length})
            </span>
            <span className="font-mono text-[9.5px] font-bold text-[#9a3412]">3s Auto</span>
          </div>
          <div className="grid flex-1 grid-cols-2 gap-1 sm:grid-cols-3 lg:grid-cols-2">
            {items.map((item) => {
              const active = activeItem?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelect(item.id)}
                  className={`flex items-center gap-1 border px-1.5 py-1 text-left transition-all focus:outline-none focus:ring-2 focus:ring-[#f97316] ${
                    active
                      ? "border-[#9a3412] bg-[#f97316] text-white shadow-sm"
                      : "border-[#cbbd99] bg-white text-[#1f241c] hover:border-[#f97316] hover:bg-[#fff7ed]"
                  }`}
                >
                  <span
                    className={`shrink-0 px-1 py-0.5 font-pixel text-[5.5px] ${
                      active ? "bg-white text-[#c2410c]" : "bg-[#e6dcc0] text-[#574b35]"
                    }`}
                  >
                    Q{item.question_number}
                  </span>
                  <span className="line-clamp-2 text-[9.5px] font-bold leading-tight">
                    {item.title}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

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
    const activeStatId = selectedStatByYear[year];
    const activeStat = entry.stats.find((s) => s.id === activeStatId) ?? entry.stats[0];

    return (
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

        {/* Interactive Chart Carousel + 5x4 Question Grid */}
        {renderSideBySideExplorer(
          entry.stats,
          activeStat,
          (id) => setSelectedStatByYear((prev) => ({ ...prev, [year]: id })),
          `${year} STATS`
        )}
      </div>
    );
  };

  const renderHistoricTab = () => {
    const h = VAULT_DATA.kpis_historical;
    const activeHistStat =
      VAULT_DATA.stats_historical.find((s) => s.id === selectedHistStatId) ??
      VAULT_DATA.stats_historical[0];

    return (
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

          {/* Full-Width Content Body (scrollable on 2027 Squad/Auctions; zero-scroll on 2026/2025/2024/Historic desktop) */}
          <main
            className={`srh-scroll min-h-0 flex-1 overflow-y-auto p-2 sm:p-2.5 lg:p-3 ${
              yearTab === "2027" ? "" : "lg:overflow-y-visible"
            }`}
          >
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
    </div>
  );
};
