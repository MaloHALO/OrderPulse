import { useState } from "react";
import { CHART_FONT, cssVar, roundRectPath, useChartCanvas, type Point } from "./engine";
import { ChartTooltip, type TooltipState } from "./ChartTooltip";

interface HeatmapChartProps {
  /** matrix[день недели (пн=0)][час] — количество заказов */
  matrix: number[][];
  height?: number;
}

const DAY_LABELS = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];

function lerpColor(a: [number, number, number], b: [number, number, number], t: number): string {
  const r = Math.round(a[0] + (b[0] - a[0]) * t);
  const g = Math.round(a[1] + (b[1] - a[1]) * t);
  const bl = Math.round(a[2] + (b[2] - a[2]) * t);
  return `rgb(${r},${g},${bl})`;
}

/**
 * Тепловая карта активности заказов «день недели × час» (Canvas 2D).
 * Интенсивность цвета ~ √(v/max) — так лучше видны средние значения.
 */
export function HeatmapChart({ matrix, height = 240 }: HeatmapChartProps) {
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);
  const [hoverCell, setHoverCell] = useState<{ d: number; h: number } | null>(null);

  const maxValue = Math.max(1, ...matrix.flat());

  const layout = (w: number, h: number) => {
    const leftPad = 34;
    const topPad = 22;
    const cellW = (w - leftPad - 6) / 24;
    const cellH = (h - topPad - 6) / 7;
    return { leftPad, topPad, cellW, cellH };
  };

  const cellColor = (v: number): string => {
    if (v === 0) return cssVar("--chart-track");
    const t = Math.sqrt(v / maxValue);
    // низкие значения — индиго, высокие — циан
    const low: [number, number, number] = [59, 82, 168];
    const mid: [number, number, number] = [109, 139, 255];
    const high: [number, number, number] = [34, 211, 238];
    return t < 0.5 ? lerpColor(low, mid, t * 2) : lerpColor(mid, high, (t - 0.5) * 2);
  };

  const render = (ctx: CanvasRenderingContext2D, w: number, h: number, state: { progress: number; hover: Point | null }) => {
    const { leftPad, topPad, cellW, cellH } = layout(w, h);

    if (state.hover && state.progress >= 1) {
      const hc = Math.floor((state.hover.x - leftPad) / cellW);
      const dc = Math.floor((state.hover.y - topPad) / cellH);
      const next = hc >= 0 && hc < 24 && dc >= 0 && dc < 7 ? { d: dc, h: hc } : null;
      if (JSON.stringify(next) !== JSON.stringify(hoverCell)) setHoverCell(next);
    }

    // подписи часов сверху (каждые 2 часа)
    ctx.font = `500 10px ${CHART_FONT}`;
    ctx.fillStyle = cssVar("--chart-text");
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    for (let hr = 0; hr < 24; hr += 2) {
      ctx.fillText(`${hr}`.padStart(2, "0"), leftPad + cellW * hr + cellW / 2, topPad - 5);
    }

    // подписи дней слева
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    for (let d = 0; d < 7; d++) {
      ctx.fillStyle = hoverCell?.d === d ? cssVar("--text") : cssVar("--chart-text");
      ctx.font = `${hoverCell?.d === d ? 700 : 500} 11px ${CHART_FONT}`;
      ctx.fillText(DAY_LABELS[d], leftPad - 8, topPad + cellH * d + cellH / 2);
    }

    // ячейки
    const pad = Math.min(2.5, cellW * 0.08);
    for (let d = 0; d < 7; d++) {
      for (let hr = 0; hr < 24; hr++) {
        const v = matrix[d]?.[hr] ?? 0;
        const x = leftPad + cellW * hr + pad;
        const y = topPad + cellH * d + pad;
        const cw = cellW - pad * 2;
        const ch = cellH - pad * 2;

        ctx.globalAlpha = 0.25 + 0.75 * state.progress;
        ctx.fillStyle = cellColor(v);
        roundRectPath(ctx, x, y, cw, ch, 3.5);
        ctx.fill();
        ctx.globalAlpha = 1;

        if (hoverCell && hoverCell.d === d && hoverCell.h === hr) {
          ctx.strokeStyle = cssVar("--text");
          ctx.lineWidth = 1.5;
          roundRectPath(ctx, x - 0.5, y - 0.5, cw + 1, ch + 1, 4);
          ctx.stroke();
        }
      }
    }
  };

  const deps = [matrix, maxValue, hoverCell];
  const { wrapRef, canvasRef, handleMouseMove, handleMouseLeave, size } = useChartCanvas(render, deps, { duration: 900 });

  const onMove = (e: React.MouseEvent<HTMLDivElement>) => {
    handleMouseMove(e);
    const rect = wrapRef.current!.getBoundingClientRect();
    const { leftPad, topPad, cellW, cellH } = layout(size.w || rect.width, size.h || rect.height);
    const hc = Math.floor((e.clientX - rect.left - leftPad) / cellW);
    const dc = Math.floor((e.clientY - rect.top - topPad) / cellH);
    if (hc < 0 || hc > 23 || dc < 0 || dc > 6) {
      setTooltip(null);
      return;
    }
    const v = matrix[dc]?.[hc] ?? 0;
    setTooltip({
      x: leftPad + cellW * hc + cellW / 2,
      y: topPad + cellH * dc + cellH / 2,
      title: `${DAY_LABELS[dc]}, ${`${hc}`.padStart(2, "0")}:00–${`${(hc + 1) % 24}`.padStart(2, "0")}:00`,
      rows: [{ label: "Заказов", value: String(v) }],
    });
  };

  return (
    <div
      ref={wrapRef}
      className="chart-canvas-wrap"
      style={{ height }}
      onMouseMove={onMove}
      onMouseLeave={() => {
        handleMouseLeave();
        setTooltip(null);
        setHoverCell(null);
      }}
    >
      <canvas ref={canvasRef} style={{ width: "100%", height: "100%", display: "block" }} />
      <ChartTooltip state={tooltip} containerWidth={size.w} />
    </div>
  );
}
