import { useState } from "react";
import {
  CHART_FONT,
  cssVar,
  roundRectPath,
  truncateText,
  useChartCanvas,
  withAlpha,
  type Point,
} from "./engine";
import { ChartTooltip, type TooltipState } from "./ChartTooltip";

export interface HBarItem {
  label: string;
  sub?: string;
  value: number;
  color?: string;
}

interface HBarChartProps {
  items: HBarItem[];
  valueFormat: (v: number) => string;
  rowHeight?: number;
  baseColor?: string;
}

/**
 * Горизонтальный бар-чарт (Canvas 2D) — для топа товаров:
 * слева название, справа бар со значением; hover подсвечивает строку.
 */
export function HBarChart({ items, valueFormat, rowHeight = 38, baseColor = "#6d8bff" }: HBarChartProps) {
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const maxValue = Math.max(1, ...items.map((i) => i.value));

  const layout = (w: number) => {
    const labelW = Math.min(230, Math.max(110, w * 0.34));
    const valueW = 92;
    const barX = labelW + 12;
    const barW = Math.max(20, w - barX - valueW - 8);
    return { labelW, barX, barW, valueW };
  };

  const render = (ctx: CanvasRenderingContext2D, w: number, _h: number, state: { progress: number; hover: Point | null }) => {
    const { labelW, barX, barW } = layout(w);
    const topPad = 6;

    if (state.hover && state.progress >= 1) {
      const idx = Math.floor((state.hover.y - topPad) / rowHeight);
      const active = idx >= 0 && idx < items.length ? idx : null;
      if (active !== hoverIdx) setHoverIdx(active);
    }

    items.forEach((item, i) => {
      const y = topPad + i * rowHeight;
      const cy = y + rowHeight / 2;
      const isHover = hoverIdx === i;
      const color = item.color ?? baseColor;

      if (isHover) {
        ctx.fillStyle = cssVar("--chart-slot-hover");
        roundRectPath(ctx, 4, y + 1, w - 8, rowHeight - 2, 8);
        ctx.fill();
      }

      // название + подзаголовок
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillStyle = isHover ? cssVar("--text") : cssVar("--text-dim");
      ctx.font = `${isHover ? 600 : 500} 12px ${CHART_FONT}`;
      ctx.fillText(truncateText(ctx, item.label, labelW - 6), 10, item.sub ? cy - 7 : cy);
      if (item.sub) {
        ctx.fillStyle = cssVar("--chart-text");
        ctx.font = `400 10px ${CHART_FONT}`;
        ctx.fillText(truncateText(ctx, item.sub, labelW - 6), 10, cy + 8);
      }

      // трек
      ctx.fillStyle = cssVar("--chart-track");
      roundRectPath(ctx, barX, cy - 5, barW, 10, 5);
      ctx.fill();

      // бар (анимация ширины + лёгкий стаггер)
      const stagger = Math.max(0, Math.min(1, state.progress * 1.25 - i * 0.04));
      const bw = (item.value / maxValue) * barW * stagger;
      if (bw > 1) {
        const grad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
        grad.addColorStop(0, withAlpha(color, 0.75));
        grad.addColorStop(1, color);
        ctx.fillStyle = grad;
        roundRectPath(ctx, barX, cy - 5, Math.max(bw, 10), 10, 5);
        ctx.fill();
      }

      // значение справа
      ctx.textAlign = "right";
      ctx.fillStyle = isHover ? cssVar("--text") : cssVar("--text-dim");
      ctx.font = `600 12px ${CHART_FONT}`;
      ctx.fillText(valueFormat(item.value), w - 10, cy);
    });
  };

  const height = Math.max(items.length * rowHeight + 12, 60);
  const deps = [items, maxValue, hoverIdx, rowHeight, valueFormat];
  const { wrapRef, canvasRef, handleMouseMove, handleMouseLeave, size } = useChartCanvas(render, deps);

  const onMove = (e: React.MouseEvent<HTMLDivElement>) => {
    handleMouseMove(e);
    const rect = wrapRef.current!.getBoundingClientRect();
    const idx = Math.floor((e.clientY - rect.top - 6) / rowHeight);
    if (idx < 0 || idx >= items.length) {
      setTooltip(null);
      return;
    }
    const item = items[idx];
    setTooltip({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      title: item.label,
      rows: [
        { color: item.color ?? baseColor, label: "Выручка", value: valueFormat(item.value) },
        ...(item.sub ? [{ label: "Категория", value: item.sub }] : []),
      ],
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
        setHoverIdx(null);
      }}
    >
      <canvas ref={canvasRef} style={{ width: "100%", height: "100%", display: "block" }} />
      <ChartTooltip state={tooltip} containerWidth={size.w} />
    </div>
  );
}
