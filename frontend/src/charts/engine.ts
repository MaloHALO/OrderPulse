/**
 * Ядро canvas-графиков OrderPulse.
 *
 * Все графики рисуются вручную через Canvas 2D API (требование темы):
 * — учёт devicePixelRatio (чёткость на retina),
 * — ResizeObserver (адаптивность),
 * — плавная анимация появления (requestAnimationFrame + easeOutCubic),
 * — интерактив: hover-состояние и перерисовка,
 * — цвета берутся из CSS-переменных → графики поддерживают тёмную/светлую тему.
 */
import { useCallback, useEffect, useRef, useState } from "react";

// ---------------------------------------------------------------------------
// Палитра серий (фиксированные цвета — читаются в обеих темах)
// ---------------------------------------------------------------------------
export const PALETTE = [
  "#6d8bff", // индиго
  "#22d3ee", // циан
  "#a78bfa", // фиолетовый
  "#fbbf24", // янтарный
  "#34d399", // изумрудный
  "#fb7185", // розовый
  "#f472b6", // пинк
  "#38bdf8", // голубой
];

export const STATUS_COLORS: Record<string, string> = {
  new: "#6d8bff",
  processing: "#a78bfa",
  paid: "#22d3ee",
  shipped: "#fbbf24",
  completed: "#34d399",
  cancelled: "#fb7185",
};

export const STATUS_LABELS: Record<string, string> = {
  new: "Новый",
  processing: "В обработке",
  paid: "Оплачен",
  shipped: "Доставляется",
  completed: "Выполнен",
  cancelled: "Отменён",
};

// ---------------------------------------------------------------------------
// Цвета из CSS-переменных (с кешем на один кадр отрисовки)
// ---------------------------------------------------------------------------
const varCache = new Map<string, string>();

export function cssVar(name: string): string {
  const cached = varCache.get(name);
  if (cached !== undefined) return cached;
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  varCache.set(name, value);
  return value;
}

/** Вызывается перед каждой отрисовкой — сбрасывает кеш CSS-переменных. */
export function invalidateCssCache() {
  varCache.clear();
}

/** hex → rgba(r,g,b,a) */
export function withAlpha(hex: string, alpha: number): string {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

// ---------------------------------------------------------------------------
// Математика графиков
// ---------------------------------------------------------------------------
export const easeOutCubic = (t: number): number => 1 - Math.pow(1 - t, 3);

/** Подбор «красивого» шага и максимума оси Y */
export function niceScale(max: number, tickCount = 4): { max: number; ticks: number[] } {
  if (!isFinite(max) || max <= 0) return { max: 1, ticks: [0, 1] };
  const rough = max / tickCount;
  const mag = Math.pow(10, Math.floor(Math.log10(rough)));
  const norm = rough / mag;
  let step: number;
  if (norm <= 1) step = 1;
  else if (norm <= 2) step = 2;
  else if (norm <= 2.5) step = 2.5;
  else if (norm <= 5) step = 5;
  else step = 10;
  step *= mag;
  const niceMax = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let v = 0; v <= niceMax + step / 2; v += step) ticks.push(Number(v.toFixed(10)));
  return { max: niceMax, ticks };
}

/** Скруглённый прямоугольник (путь, без fill/stroke) */
export function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rr = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
  ctx.beginPath();
  if (typeof ctx.roundRect === "function") {
    ctx.roundRect(x, y, w, h, rr);
    return;
  }
  // фолбэк для старых браузеров
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export interface Point {
  x: number;
  y: number;
}

/** Гладкая кривая через точки (Catmull-Rom → кубический Безье). */
export function traceSmoothPath(ctx: CanvasRenderingContext2D, pts: Point[]) {
  if (pts.length === 0) return;
  ctx.moveTo(pts[0].x, pts[0].y);
  if (pts.length < 3) {
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    return;
  }
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, p2.x, p2.y);
  }
}

/** Обрезка текста с многоточием по ширине */
export function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(t + "…").width > maxWidth) t = t.slice(0, -1);
  return t + "…";
}

export const CHART_FONT = '"Inter Variable", Inter, system-ui, sans-serif';

// ---------------------------------------------------------------------------
// Хук жизненного цикла canvas-графика
// ---------------------------------------------------------------------------
export interface RenderState {
  /** прогресс анимации появления 0..1 */
  progress: number;
  /** позиция курсора в CSS-пикселях (или null) */
  hover: Point | null;
}

export type RenderFn = (
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  state: RenderState,
) => void;

interface ChartCanvasOptions {
  /** перерисовывать с анимацией при изменении deps (по умолчанию true) */
  animate?: boolean;
  /** длительность анимации, мс */
  duration?: number;
}

export function useChartCanvas(
  render: RenderFn,
  deps: unknown[],
  options: ChartCanvasOptions = {},
) {
  const { animate = true, duration = 700 } = options;
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const renderRef = useRef(render);
  renderRef.current = render;

  const sizeRef = useRef({ w: 0, h: 0 });
  const progressRef = useRef(1);
  const hoverRef = useRef<Point | null>(null);
  const rafRef = useRef(0);
  const [size, setSize] = useState({ w: 0, h: 0 });

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const { w, h } = sizeRef.current;
    if (w === 0 || h === 0) return;
    const dpr = window.devicePixelRatio || 1;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    invalidateCssCache();
    renderRef.current(ctx, w, h, { progress: progressRef.current, hover: hoverRef.current });
  }, []);

  // Адаптивный размер
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0].contentRect;
      sizeRef.current = { w: rect.width, h: rect.height };
      setSize({ w: rect.width, h: rect.height });
      draw();
    });
    ro.observe(wrap);
    return () => ro.disconnect();
  }, [draw]);

  // Анимация появления при смене данных/темы
  useEffect(() => {
    if (!animate) {
      progressRef.current = 1;
      draw();
      return;
    }
    progressRef.current = 0;
    const start = performance.now();
    cancelAnimationFrame(rafRef.current);
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      progressRef.current = easeOutCubic(t);
      draw();
      if (t < 1) rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const wrap = wrapRef.current;
      if (!wrap) return;
      const rect = wrap.getBoundingClientRect();
      hoverRef.current = { x: e.clientX - rect.left, y: e.clientY - rect.top };
      draw();
    },
    [draw],
  );

  const handleMouseLeave = useCallback(() => {
    hoverRef.current = null;
    draw();
  }, [draw]);

  return { wrapRef, canvasRef, handleMouseMove, handleMouseLeave, size, redraw: draw };
}

/**
 * Раскладка области построения: отступы под оси.
 * plot = {x, y, w, h} — прямоугольник для данных.
 */
export interface PlotArea {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function makePlot(w: number, h: number, pad: { l: number; r: number; t: number; b: number }): PlotArea {
  return { x: pad.l, y: pad.t, w: Math.max(1, w - pad.l - pad.r), h: Math.max(1, h - pad.t - pad.b) };
}

/** Позиция значения в области построения */
export function yPos(value: number, max: number, plot: PlotArea): number {
  return plot.y + plot.h - (max === 0 ? 0 : (value / max) * plot.h);
}

/** Равномерные X-позиции для массива из n точек (по центрам сегментов) */
export function xPositions(n: number, plot: PlotArea): number[] {
  if (n <= 1) return [plot.x + plot.w / 2];
  return Array.from({ length: n }, (_, i) => plot.x + (i / (n - 1)) * plot.w);
}

/** Индексы подписей оси X, чтобы не перекрывались (maxTicks штук) */
export function pickTickIndices(n: number, maxTicks: number): number[] {
  if (n <= maxTicks) return Array.from({ length: n }, (_, i) => i);
  const step = (n - 1) / (maxTicks - 1);
  const idx = new Set<number>();
  for (let i = 0; i < maxTicks; i++) idx.add(Math.round(i * step));
  idx.add(n - 1);
  idx.add(0);
  return [...idx].sort((a, b) => a - b);
}
