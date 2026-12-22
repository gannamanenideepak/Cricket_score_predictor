import React, { useEffect, useState } from "react";
import type { SrhInteractiveChart } from "../types/cricket";

interface TooltipState {
  title: string;
  value: string;
  extra?: string;
  x: number;
  y: number;
}

const SRH_PALETTE = [
  "#f97316",
  "#ea580c",
  "#eab308",
  "#c2410c",
  "#fb923c",
  "#1f241c",
  "#78350f",
  "#dc2626",
];

const AXIS_STROKE = "#5b3d1e";

function formatTick(val: number): string {
  if (Number.isInteger(val) || Math.abs(val) >= 100) {
    return String(Math.round(val));
  }
  return Number(val.toFixed(1)).toString();
}

export const InteractiveSrhChart: React.FC<{
  chart: SrhInteractiveChart;
  height?: number;
}> = ({ chart, height = 310 }) => {
  const [tip, setTip] = useState<TooltipState | null>(null);
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  useEffect(() => {
    setTip(null);
    setActiveIdx(null);
  }, [chart]);

  const showTip = (
    e: React.MouseEvent<SVGElement | HTMLDivElement>,
    title: string,
    value: string,
    extra?: string,
    idx?: number
  ) => {
    if (typeof idx === "number") setActiveIdx(idx);
    const wrap = e.currentTarget.closest(".srh-chart-wrap") as HTMLElement | null;
    if (!wrap) return;
    const rect = wrap.getBoundingClientRect();
    const scrollX = wrap.scrollLeft || 0;
    const maxW = Math.max(wrap.scrollWidth || rect.width, rect.width);
    setTip({
      title,
      value,
      extra,
      x: Math.min(Math.max(e.clientX - rect.left + scrollX + 12, 8), Math.max(8, maxW - 210)),
      y: Math.min(Math.max(e.clientY - rect.top - 48, 8), Math.max(8, rect.height - 72)),
    });
  };

  const clearTip = () => {
    setTip(null);
    setActiveIdx(null);
  };

  const renderTooltip = () =>
    tip ? (
      <div
        onClick={clearTip}
        className="absolute z-20 min-w-[140px] max-w-[220px] cursor-pointer border-2 border-[#5b3d1e] bg-[#1f241c] px-2.5 py-1.5 text-white shadow-lg"
        style={{ left: tip.x, top: tip.y }}
      >
        <p className="font-pixel text-[7px] text-[#fbbf24]">{tip.title}</p>
        <p className="mt-0.5 font-mono text-xs font-bold text-white">{tip.value}</p>
        {tip.extra && <p className="font-mono text-[10px] text-orange-200">{tip.extra}</p>}
      </div>
    ) : null;

  const renderAxisTitles = (
    padL: number,
    padT: number,
    plotW: number,
    plotH: number,
    svgH: number
  ) => (
    <>
      {chart.yLabel && (
        <text
          x={14}
          y={padT + plotH / 2}
          textAnchor="middle"
          transform={`rotate(-90 14 ${padT + plotH / 2})`}
          className="fill-[#5b3d1e] font-mono text-[10px] font-bold"
        >
          {chart.yLabel}
        </text>
      )}
      {chart.xLabel && (
        <text
          x={padL + plotW / 2}
          y={svgH - 8}
          textAnchor="middle"
          className="fill-[#5b3d1e] font-mono text-[10px] font-bold"
        >
          {chart.xLabel}
        </text>
      )}
    </>
  );

  if (chart.type === "hbar" && chart.series) {
    const items = chart.series;
    const maxVal = Math.max(...items.map((d) => d.value), 1);
    const rowH = 30;
    const padL = 166;
    const padT = 14;
    const padR = 46;
    const padB = 46;
    const plotH = Math.max(items.length * rowH, 120);
    const svgW = 580;
    const svgH = padT + plotH + padB;
    const barMaxW = svgW - padL - padR;

    return (
      <div className="srh-chart-wrap relative w-full overflow-x-auto border-2 border-[#cbbd99] bg-white p-2">
        <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full min-w-[300px] sm:min-w-[420px]" style={{ maxHeight: height }}>
          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const x = padL + barMaxW * t;
            return (
              <g key={t}>
                <line
                  x1={x}
                  x2={x}
                  y1={padT}
                  y2={padT + plotH}
                  stroke="#e6dcc0"
                  strokeDasharray="3 3"
                />
                <line
                  x1={x}
                  x2={x}
                  y1={padT + plotH}
                  y2={padT + plotH + 4}
                  stroke={AXIS_STROKE}
                  strokeWidth="1.2"
                />
                <text
                  x={x}
                  y={padT + plotH + 15}
                  textAnchor="middle"
                  className="fill-[#574b35] font-mono text-[9px]"
                >
                  {formatTick(maxVal * t)}
                </text>
              </g>
            );
          })}

          {items.map((d, i) => {
            const y = padT + i * rowH;
            const w = Math.max(4, (d.value / maxVal) * barMaxW);
            const isActive = activeIdx === i;
            return (
              <g
                key={d.label}
                className="cursor-pointer"
                onClick={(e) => showTip(e, d.label, `${d.value} ${chart.xLabel || ""}`, d.extra, i)}
                onMouseMove={(e) => showTip(e, d.label, `${d.value} ${chart.xLabel || ""}`, d.extra, i)}
                onMouseLeave={clearTip}
              >
                <text
                  x={padL - 8}
                  y={y + 15}
                  textAnchor="end"
                  className="fill-[#1f241c] font-mono text-[11px] font-semibold"
                >
                  {d.label.length > 18 ? `${d.label.slice(0, 17)}…` : d.label}
                </text>
                <rect x={padL} y={y + 2} width={barMaxW} height={20} fill="#f4edd8" opacity={0.55} />
                <rect
                  x={padL}
                  y={y + 2}
                  width={w}
                  height={20}
                  fill={isActive ? "#c2410c" : SRH_PALETTE[i % 2 === 0 ? 0 : 1]}
                  stroke={isActive ? "#1f241c" : "#7c2d12"}
                  strokeWidth={isActive ? 2 : 1}
                />
                <text
                  x={padL + w + 6}
                  y={y + 16}
                  className="fill-[#1f241c] font-mono text-[11px] font-bold"
                >
                  {d.value}
                </text>
              </g>
            );
          })}

          <line
            x1={padL}
            x2={padL}
            y1={padT}
            y2={padT + plotH}
            stroke={AXIS_STROKE}
            strokeWidth="1.5"
          />
          <line
            x1={padL}
            x2={padL + barMaxW}
            y1={padT + plotH}
            y2={padT + plotH}
            stroke={AXIS_STROKE}
            strokeWidth="1.5"
          />
          {renderAxisTitles(padL, padT, barMaxW, plotH, svgH)}
        </svg>
        {renderTooltip()}
      </div>
    );
  }

  if (chart.type === "bar" && chart.series) {
    const items = chart.series;
    const maxVal = Math.max(...items.map((d) => d.value), 1);
    const svgW = 580;
    const svgH = 275;
    const padL = 62;
    const padT = 22;
    const padR = 20;
    const padB = 54;
    const plotW = svgW - padL - padR;
    const plotH = svgH - padT - padB;
    const step = plotW / Math.max(items.length, 1);
    const barW = Math.min(36, step * 0.68);

    return (
      <div className="srh-chart-wrap relative w-full overflow-x-auto border-2 border-[#cbbd99] bg-white p-2">
        <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full min-w-[300px] sm:min-w-[420px]" style={{ maxHeight: height }}>
          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const y = padT + plotH * (1 - t);
            return (
              <g key={t}>
                <line x1={padL} x2={padL + plotW} y1={y} y2={y} stroke="#e6dcc0" strokeDasharray="3 3" />
                <line x1={padL - 4} x2={padL} y1={y} y2={y} stroke={AXIS_STROKE} strokeWidth="1.2" />
                <text x={padL - 7} y={y + 3.5} textAnchor="end" className="fill-[#574b35] font-mono text-[10px]">
                  {formatTick(maxVal * t)}
                </text>
              </g>
            );
          })}
          {items.map((d, i) => {
            const h = Math.max(3, (d.value / maxVal) * plotH);
            const x = padL + i * step + (step - barW) / 2;
            const y = padT + plotH - h;
            const isActive = activeIdx === i;
            return (
              <g
                key={`${d.label}-${i}`}
                className="cursor-pointer"
                onClick={(e) => showTip(e, d.label, `${d.value} ${chart.yLabel || ""}`, d.extra, i)}
                onMouseMove={(e) => showTip(e, d.label, `${d.value} ${chart.yLabel || ""}`, d.extra, i)}
                onMouseLeave={clearTip}
              >
                <rect
                  x={x}
                  y={y}
                  width={barW}
                  height={h}
                  fill={isActive ? "#c2410c" : "#f97316"}
                  stroke={isActive ? "#1f241c" : "#9a3412"}
                  strokeWidth={isActive ? 2 : 1}
                />
                <text
                  x={x + barW / 2}
                  y={y - 4}
                  textAnchor="middle"
                  className="fill-[#1f241c] font-mono text-[9px] font-bold"
                >
                  {d.value}
                </text>
                <text
                  x={x + barW / 2}
                  y={padT + plotH + 16}
                  textAnchor="middle"
                  className="fill-[#332d21] font-mono text-[9px]"
                >
                  {d.label.length > 9 ? `${d.label.slice(0, 8)}…` : d.label}
                </text>
              </g>
            );
          })}
          <line x1={padL} x2={padL} y1={padT} y2={padT + plotH} stroke={AXIS_STROKE} strokeWidth="1.5" />
          <line
            x1={padL}
            x2={padL + plotW}
            y1={padT + plotH}
            y2={padT + plotH}
            stroke={AXIS_STROKE}
            strokeWidth="1.5"
          />
          {renderAxisTitles(padL, padT, plotW, plotH, svgH)}
        </svg>
        {renderTooltip()}
      </div>
    );
  }

  if (chart.type === "grouped_bar" && chart.series) {
    const items = chart.series;
    const maxVal = Math.max(...items.flatMap((d) => [d.value, d.value2 ?? 0]), 1);
    const svgW = 580;
    const svgH = 275;
    const padL = 62;
    const padT = 22;
    const padR = 20;
    const padB = 54;
    const plotW = svgW - padL - padR;
    const plotH = svgH - padT - padB;
    const step = plotW / Math.max(items.length, 1);
    const groupW = Math.min(46, step * 0.74);
    const barW = Math.max(8, (groupW - 3) / 2);
    const l1 = chart.legend1 || "Series 1";
    const l2 = chart.legend2 || "Series 2";

    return (
      <div className="srh-chart-wrap relative w-full overflow-x-auto border-2 border-[#cbbd99] bg-white p-2">
        <div className="mb-1.5 flex flex-wrap items-center justify-center gap-5 font-mono text-[11px] font-semibold text-[#1f241c]">
          <div className="flex items-center gap-1.5">
            <span className="inline-block h-3 w-3 border border-[#9a3412] bg-[#f97316]" />
            <span>{l1}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="inline-block h-3 w-3 border border-[#1f241c] bg-[#332d21]" />
            <span>{l2}</span>
          </div>
        </div>
        <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full min-w-[420px]" style={{ maxHeight: height }}>
          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const y = padT + plotH * (1 - t);
            return (
              <g key={t}>
                <line x1={padL} x2={padL + plotW} y1={y} y2={y} stroke="#e6dcc0" strokeDasharray="3 3" />
                <line x1={padL - 4} x2={padL} y1={y} y2={y} stroke={AXIS_STROKE} strokeWidth="1.2" />
                <text x={padL - 7} y={y + 3.5} textAnchor="end" className="fill-[#574b35] font-mono text-[10px]">
                  {formatTick(maxVal * t)}
                </text>
              </g>
            );
          })}
          {items.map((d, i) => {
            const v2 = d.value2 ?? 0;
            const h1 = Math.max(3, (d.value / maxVal) * plotH);
            const h2 = Math.max(3, (v2 / maxVal) * plotH);
            const gx = padL + i * step + (step - groupW) / 2;
            const x1 = gx;
            const x2 = gx + barW + 3;
            const y1 = padT + plotH - h1;
            const y2 = padT + plotH - h2;
            const isActive = activeIdx === i;

            return (
              <g
                key={`${d.label}-${i}`}
                className="cursor-pointer"
                onClick={(e) => showTip(e, d.label, `${l1}: ${d.value} · ${l2}: ${v2}`, d.extra, i)}
                onMouseMove={(e) => showTip(e, d.label, `${l1}: ${d.value} · ${l2}: ${v2}`, d.extra, i)}
                onMouseLeave={clearTip}
              >
                <rect
                  x={x1}
                  y={y1}
                  width={barW}
                  height={h1}
                  fill={isActive ? "#c2410c" : "#f97316"}
                  stroke={isActive ? "#1f241c" : "#9a3412"}
                  strokeWidth={isActive ? 2 : 1}
                />
                <text
                  x={x1 + barW / 2}
                  y={y1 - 4}
                  textAnchor="middle"
                  className="fill-[#9a3412] font-mono text-[8px] font-bold"
                >
                  {d.value}
                </text>

                <rect
                  x={x2}
                  y={y2}
                  width={barW}
                  height={h2}
                  fill={isActive ? "#1f241c" : "#332d21"}
                  stroke="#1f241c"
                  strokeWidth={isActive ? 2 : 1}
                />
                <text
                  x={x2 + barW / 2}
                  y={y2 - 4}
                  textAnchor="middle"
                  className="fill-[#332d21] font-mono text-[8px] font-bold"
                >
                  {v2}
                </text>

                <text
                  x={gx + groupW / 2}
                  y={padT + plotH + 16}
                  textAnchor="middle"
                  className="fill-[#332d21] font-mono text-[9px]"
                >
                  {d.label.length > 10 ? `${d.label.slice(0, 9)}…` : d.label}
                </text>
              </g>
            );
          })}
          <line x1={padL} x2={padL} y1={padT} y2={padT + plotH} stroke={AXIS_STROKE} strokeWidth="1.5" />
          <line
            x1={padL}
            x2={padL + plotW}
            y1={padT + plotH}
            y2={padT + plotH}
            stroke={AXIS_STROKE}
            strokeWidth="1.5"
          />
          {renderAxisTitles(padL, padT, plotW, plotH, svgH)}
        </svg>
        {renderTooltip()}
      </div>
    );
  }

  if (chart.type === "line" && chart.series) {
    const items = chart.series;
    const maxVal = Math.max(...items.map((d) => d.value), 1);
    const minVal = Math.min(...items.map((d) => d.value), 0);
    const span = Math.max(maxVal - minVal, 1);
    const svgW = 580;
    const svgH = 265;
    const padL = 62;
    const padT = 20;
    const padR = 26;
    const padB = 50;
    const plotW = svgW - padL - padR;
    const plotH = svgH - padT - padB;

    const coords = items.map((d, i) => ({
      ...d,
      cx: padL + (items.length > 1 ? (i / (items.length - 1)) * plotW : plotW / 2),
      cy: padT + plotH - ((d.value - minVal) / span) * plotH,
    }));
    const polyPoints = coords.map((c) => `${c.cx},${c.cy}`).join(" ");

    return (
      <div className="srh-chart-wrap relative w-full overflow-x-auto border-2 border-[#cbbd99] bg-white p-2">
        <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full min-w-[300px] sm:min-w-[420px]" style={{ maxHeight: height }}>
          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const y = padT + plotH * (1 - t);
            return (
              <g key={t}>
                <line x1={padL} x2={padL + plotW} y1={y} y2={y} stroke="#e6dcc0" strokeDasharray="3 3" />
                <line x1={padL - 4} x2={padL} y1={y} y2={y} stroke={AXIS_STROKE} strokeWidth="1.2" />
                <text x={padL - 7} y={y + 3.5} textAnchor="end" className="fill-[#574b35] font-mono text-[10px]">
                  {formatTick(minVal + span * t)}
                </text>
              </g>
            );
          })}

          <line x1={padL} x2={padL} y1={padT} y2={padT + plotH} stroke={AXIS_STROKE} strokeWidth="1.5" />
          <line
            x1={padL}
            x2={padL + plotW}
            y1={padT + plotH}
            y2={padT + plotH}
            stroke={AXIS_STROKE}
            strokeWidth="1.5"
          />

          <polyline fill="none" stroke="#ea580c" strokeWidth="3" points={polyPoints} />
          {coords.map((c, i) => {
            const isActive = activeIdx === i;
            const showLabel = items.length <= 10 || i % 2 === 0;
            return (
              <g
                key={c.label}
                className="cursor-pointer"
                onClick={(e) => showTip(e, c.label, `${c.value} ${chart.yLabel || ""}`, c.extra, i)}
                onMouseMove={(e) => showTip(e, c.label, `${c.value} ${chart.yLabel || ""}`, c.extra, i)}
                onMouseLeave={clearTip}
              >
                {showLabel && (
                  <>
                    <line
                      x1={c.cx}
                      x2={c.cx}
                      y1={padT + plotH}
                      y2={padT + plotH + 4}
                      stroke={AXIS_STROKE}
                      strokeWidth="1.2"
                    />
                    <text
                      x={c.cx}
                      y={padT + plotH + 16}
                      textAnchor="middle"
                      className="fill-[#332d21] font-mono text-[9px]"
                    >
                      {c.label}
                    </text>
                  </>
                )}
                <circle cx={c.cx} cy={c.cy} r={14} fill="transparent" />
                <rect
                  x={c.cx - (isActive ? 6 : 4)}
                  y={c.cy - (isActive ? 6 : 4)}
                  width={isActive ? 12 : 8}
                  height={isActive ? 12 : 8}
                  fill={isActive ? "#facc15" : "#f97316"}
                  stroke="#1f241c"
                  strokeWidth="1.5"
                />
              </g>
            );
          })}
          {renderAxisTitles(padL, padT, plotW, plotH, svgH)}
        </svg>
        {renderTooltip()}
      </div>
    );
  }

  if (chart.type === "scatter" && chart.points) {
    const pts = chart.points;
    const xs = pts.map((p) => p.x);
    const ys = pts.map((p) => p.y);
    const minX = Math.max(0, Math.min(...xs) - 3);
    const maxX = Math.max(...xs) + 3;
    const minY = Math.max(0, Math.min(...ys) - 10);
    const maxY = Math.max(...ys) + 12;
    const svgW = 580;
    const svgH = 280;
    const padL = 62;
    const padT = 22;
    const padR = 48;
    const padB = 52;
    const plotW = svgW - padL - padR;
    const plotH = svgH - padT - padB;

    return (
      <div className="srh-chart-wrap relative w-full overflow-x-auto border-2 border-[#cbbd99] bg-white p-2">
        <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full min-w-[300px] sm:min-w-[420px]" style={{ maxHeight: height }}>
          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const y = padT + plotH * (1 - t);
            return (
              <g key={`y-${t}`}>
                <line x1={padL} x2={padL + plotW} y1={y} y2={y} stroke="#e6dcc0" strokeDasharray="3 3" />
                <line x1={padL - 4} x2={padL} y1={y} y2={y} stroke={AXIS_STROKE} strokeWidth="1.2" />
                <text x={padL - 7} y={y + 3.5} textAnchor="end" className="fill-[#574b35] font-mono text-[10px]">
                  {formatTick(minY + (maxY - minY) * t)}
                </text>
              </g>
            );
          })}
          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const x = padL + plotW * t;
            return (
              <g key={`x-${t}`}>
                <line x1={x} x2={x} y1={padT} y2={padT + plotH} stroke="#f0e8d2" strokeDasharray="3 3" />
                <line x1={x} x2={x} y1={padT + plotH} y2={padT + plotH + 4} stroke={AXIS_STROKE} strokeWidth="1.2" />
                <text
                  x={x}
                  y={padT + plotH + 16}
                  textAnchor="middle"
                  className="fill-[#574b35] font-mono text-[10px]"
                >
                  {formatTick(minX + (maxX - minX) * t)}
                </text>
              </g>
            );
          })}

          <line x1={padL} x2={padL} y1={padT} y2={padT + plotH} stroke={AXIS_STROKE} strokeWidth="1.5" />
          <line
            x1={padL}
            x2={padL + plotW}
            y1={padT + plotH}
            y2={padT + plotH}
            stroke={AXIS_STROKE}
            strokeWidth="1.5"
          />

          {pts.map((p, i) => {
            const cx = padL + ((p.x - minX) / Math.max(maxX - minX, 1)) * plotW;
            const cy = padT + plotH - ((p.y - minY) / Math.max(maxY - minY, 1)) * plotH;
            const isActive = activeIdx === i;
            const r = isActive ? 8 : 6;
            const anchorEnd = cx > padL + plotW - 65;
            const labelX = anchorEnd ? cx - 9 : cx + 8;
            const labelY = cy < padT + 14 ? cy + 12 : cy + 3;

            return (
              <g
                key={p.label}
                className="cursor-pointer"
                onClick={(e) =>
                  showTip(e, p.label, `${chart.xLabel || "X"}: ${p.x} · ${chart.yLabel || "Y"}: ${p.y}`, p.extra, i)
                }
                onMouseMove={(e) =>
                  showTip(e, p.label, `${chart.xLabel || "X"}: ${p.x} · ${chart.yLabel || "Y"}: ${p.y}`, p.extra, i)
                }
                onMouseLeave={clearTip}
              >
                <circle cx={cx} cy={cy} r={14} fill="transparent" />
                <circle
                  cx={cx}
                  cy={cy}
                  r={r}
                  fill={isActive ? "#facc15" : "#f97316"}
                  stroke="#1f241c"
                  strokeWidth={isActive ? 2 : 1.5}
                />
                <text
                  x={labelX}
                  y={labelY}
                  textAnchor={anchorEnd ? "end" : "start"}
                  className="fill-[#1f241c] font-mono text-[9px] font-semibold"
                >
                  {p.label.split(" ").slice(-1)[0]}
                </text>
              </g>
            );
          })}
          {renderAxisTitles(padL, padT, plotW, plotH, svgH)}
        </svg>
        {renderTooltip()}
      </div>
    );
  }

  if (chart.type === "donut" && chart.series) {
    const items = chart.series;
    const total = Math.max(items.reduce((s, d) => s + d.value, 0), 1);
    const cx = 135;
    const cy = 125;
    const r = 82;
    let angle = -Math.PI / 2;

    return (
      <div className="srh-chart-wrap relative flex flex-wrap items-center justify-center gap-4 border-2 border-[#cbbd99] bg-white p-3">
        <svg viewBox="0 0 270 250" className="h-[210px] w-full max-w-[230px] shrink-0 sm:h-[230px] sm:w-[250px]">
          {items.map((d, i) => {
            const sliceAngle = (d.value / total) * Math.PI * 2;
            const a1 = angle;
            const a2 = angle + sliceAngle;
            angle = a2;
            const large = sliceAngle > Math.PI ? 1 : 0;
            const x1 = cx + r * Math.cos(a1);
            const y1 = cy + r * Math.sin(a1);
            const x2 = cx + r * Math.cos(a2);
            const y2 = cy + r * Math.sin(a2);
            const isActive = activeIdx === i;
            return (
              <path
                key={d.label}
                d={`M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2} Z`}
                fill={SRH_PALETTE[i % SRH_PALETTE.length]}
                stroke="#ffffff"
                strokeWidth={isActive ? 3 : 2}
                opacity={activeIdx === null || isActive ? 1 : 0.65}
                className="cursor-pointer transition-opacity"
                onClick={(e) =>
                  showTip(e, d.label, `${d.value} (${Math.round((d.value / total) * 100)}%)`, d.extra, i)
                }
                onMouseMove={(e) =>
                  showTip(e, d.label, `${d.value} (${Math.round((d.value / total) * 100)}%)`, d.extra, i)
                }
                onMouseLeave={clearTip}
              />
            );
          })}
          <circle cx={cx} cy={cy} r={42} fill="#ffffff" />
          <text x={cx} y={cy - 2} textAnchor="middle" className="fill-[#1f241c] font-mono text-xs font-bold">
            {total}
          </text>
          <text x={cx} y={cy + 13} textAnchor="middle" className="fill-[#574b35] font-mono text-[9px]">
            TOTAL
          </text>
        </svg>
        <div className="space-y-1.5 font-mono text-xs">
          {items.map((d, i) => (
            <div
              key={d.label}
              onClick={(e) =>
                showTip(e, d.label, `${d.value} (${Math.round((d.value / total) * 100)}%)`, d.extra, i)
              }
              onMouseMove={(e) =>
                showTip(e, d.label, `${d.value} (${Math.round((d.value / total) * 100)}%)`, d.extra, i)
              }
              onMouseLeave={clearTip}
              className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-0.5 hover:bg-[#f4edd8]"
            >
              <span
                className="inline-block h-3 w-3 shrink-0 border border-[#1f241c]"
                style={{ backgroundColor: SRH_PALETTE[i % SRH_PALETTE.length] }}
              />
              <span className="text-[#1f241c]">{d.label}</span>
              <span className="ml-auto pl-2 font-bold text-[#1f241c]">{d.value}</span>
              <span className="font-bold text-[#c2410c]">
                ({Math.round((d.value / total) * 100)}%)
              </span>
            </div>
          ))}
        </div>
        {renderTooltip()}
      </div>
    );
  }

  if (chart.type === "heatmap" && chart.rows && chart.cols && chart.cells) {
    const maxVal = Math.max(...chart.cells.map((c) => c.value), 1);
    const cellMap = new Map(chart.cells.map((c) => [`${c.row}__${c.col}`, c]));
    const rowHeader = chart.yLabel || "Player";

    return (
      <div className="srh-chart-wrap relative overflow-x-auto border-2 border-[#cbbd99] bg-white p-2 sm:p-3">
        <table className="w-full min-w-[300px] border-collapse font-mono text-xs sm:min-w-[380px]">
          <thead>
            <tr>
              <th className="border-b-2 border-[#5b3d1e] p-1.5 text-left font-bold text-[#4b4231]">
                {rowHeader}
              </th>
              {chart.cols.map((col) => (
                <th
                  key={col}
                  className="border-b-2 border-[#5b3d1e] p-1.5 text-center font-bold text-[#4b4231]"
                >
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {chart.rows.map((row) => (
              <tr key={row}>
                <td className="border border-[#e6dcc0] bg-[#fbf7ec] p-1.5 font-semibold text-[#1f241c]">
                  {row}
                </td>
                {chart.cols!.map((col) => {
                  const cell = cellMap.get(`${row}__${col}`);
                  const val = cell?.value ?? 0;
                  const ratio = val / maxVal;
                  const bg =
                    ratio > 0.7
                      ? "#ea580c"
                      : ratio > 0.4
                      ? "#f97316"
                      : ratio > 0.15
                      ? "#fed7aa"
                      : "#fff7ed";
                  const txt = ratio > 0.4 ? "#ffffff" : "#1f241c";
                  return (
                    <td
                      key={col}
                      onClick={(e) => showTip(e, `${row} · ${col}`, `${val}`, cell?.extra)}
                      onMouseMove={(e) => showTip(e, `${row} · ${col}`, `${val}`, cell?.extra)}
                      onMouseLeave={clearTip}
                      className="cursor-pointer border border-[#e6dcc0] p-2 text-center font-bold transition-transform hover:scale-105"
                      style={{ backgroundColor: bg, color: txt }}
                    >
                      {val}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] text-[#574b35]">
          {chart.xLabel ? <span className="font-bold text-[#5b3d1e]">{chart.xLabel}</span> : <span />}
          <div className="flex items-center gap-1.5">
            <span>Low</span>
            {["#fff7ed", "#fed7aa", "#f97316", "#ea580c"].map((c) => (
              <span
                key={c}
                className="inline-block h-3 w-5 border border-[#cbbd99]"
                style={{ backgroundColor: c }}
              />
            ))}
            <span>High</span>
          </div>
        </div>
        {renderTooltip()}
      </div>
    );
  }

  return null;
};
