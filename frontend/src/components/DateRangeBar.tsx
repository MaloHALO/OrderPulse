import { useCallback, useMemo, useState } from "react";
import { daysAgo, toDateInput } from "../lib/format";
import type { Interval } from "../lib/types";
import { IconCalendar } from "./Icons";

export type Preset = "7d" | "30d" | "90d" | "12m" | "custom";

export interface Period {
  from: string;
  to: string;
  interval: Interval;
}

export interface PeriodState extends Period {
  preset: Preset;
  setPreset: (p: Preset) => void;
  setCustom: (from: string, to: string) => void;
  setInterval: (i: Interval) => void;
}

function presetPeriod(p: Exclude<Preset, "custom">): Period {
  switch (p) {
    case "7d":
      return { from: toDateInput(daysAgo(6)), to: toDateInput(new Date()), interval: "day" };
    case "30d":
      return { from: toDateInput(daysAgo(29)), to: toDateInput(new Date()), interval: "day" };
    case "90d":
      return { from: toDateInput(daysAgo(89)), to: toDateInput(new Date()), interval: "day" };
    case "12m": {
      const now = new Date();
      const start = new Date(now.getFullYear(), now.getMonth() - 11, 1);
      return { from: toDateInput(start), to: toDateInput(now), interval: "month" };
    }
  }
}

/** Состояние периода: пресеты + произвольные даты + интервал агрегации. */
export function usePeriod(initial: Exclude<Preset, "custom"> = "30d"): PeriodState {
  const [preset, setPresetState] = useState<Preset>(initial);
  const [period, setPeriod] = useState<Period>(() => presetPeriod(initial));

  const setPreset = useCallback((p: Preset) => {
    if (p === "custom") return;
    setPresetState(p);
    setPeriod(presetPeriod(p));
  }, []);

  const setCustom = useCallback((from: string, to: string) => {
    if (!from || !to) return;
    setPresetState("custom");
    // авто-подбор интервала по длине диапазона
    const days = (new Date(to).getTime() - new Date(from).getTime()) / 86_400_000;
    const interval: Interval = days <= 62 ? "day" : days <= 220 ? "week" : "month";
    setPeriod({ from, to, interval });
  }, []);

  const setInterval = useCallback((i: Interval) => {
    setPeriod((p) => ({ ...p, interval: i }));
  }, []);

  return useMemo(
    () => ({ ...period, preset, setPreset, setCustom, setInterval }),
    [period, preset, setPreset, setCustom, setInterval],
  );
}

const PRESETS: { id: Exclude<Preset, "custom">; label: string }[] = [
  { id: "7d", label: "7 дней" },
  { id: "30d", label: "30 дней" },
  { id: "90d", label: "90 дней" },
  { id: "12m", label: "12 месяцев" },
];

const INTERVALS: { id: Interval; label: string }[] = [
  { id: "day", label: "День" },
  { id: "week", label: "Неделя" },
  { id: "month", label: "Месяц" },
];

interface DateRangeBarProps {
  state: PeriodState;
  /** селект категории (значение + onChange), если нужен на странице */
  category?: {
    value: number | "all";
    options: { id: number; name: string }[];
    onChange: (v: number | "all") => void;
  };
  showInterval?: boolean;
}

/** Панель фильтров периода для страниц дашборда и аналитики. */
export function DateRangeBar({ state, category, showInterval = true }: DateRangeBarProps) {
  return (
    <div className="filters-bar">
      <div className="segmented">
        {PRESETS.map((p) => (
          <button
            key={p.id}
            className={state.preset === p.id ? "is-active" : ""}
            onClick={() => state.setPreset(p.id)}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="filters-bar__dates">
        <IconCalendar size={16} />
        <input
          type="date"
          className="input"
          value={state.from}
          max={state.to}
          onChange={(e) => state.setCustom(e.target.value, state.to)}
          aria-label="Дата начала"
        />
        <span>—</span>
        <input
          type="date"
          className="input"
          value={state.to}
          min={state.from}
          onChange={(e) => state.setCustom(state.from, e.target.value)}
          aria-label="Дата окончания"
        />
      </div>

      {category && (
        <select
          className="select"
          value={category.value}
          onChange={(e) =>
            category.onChange(e.target.value === "all" ? "all" : Number(e.target.value))
          }
          aria-label="Категория"
        >
          <option value="all">Все категории</option>
          {category.options.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      )}

      <div className="filters-bar__spacer" />

      {showInterval && (
        <div className="segmented">
          {INTERVALS.map((i) => (
            <button
              key={i.id}
              className={state.interval === i.id ? "is-active" : ""}
              onClick={() => state.setInterval(i.id)}
            >
              {i.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
