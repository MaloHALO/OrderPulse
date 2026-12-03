// Форматирование чисел, денег и дат в русской локали

const nf0 = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 1 });
const nf2 = new Intl.NumberFormat("ru-RU", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function fmtMoney(v: number): string {
  return `${nf0.format(Math.round(v))} ₽`;
}

export function fmtMoney2(v: number): string {
  return `${nf2.format(v)} ₽`;
}

/** Компактная подпись для осей графиков: 12 500 → «12,5 тыс ₽», 3 400 000 → «3,4 млн ₽» */
export function fmtMoneyShort(v: number): string {
  const abs = Math.abs(v);
  if (abs >= 1_000_000) return `${nf1.format(v / 1_000_000)} млн ₽`;
  if (abs >= 10_000) return `${nf0.format(Math.round(v / 1000))} тыс ₽`;
  if (abs >= 1000) return `${nf1.format(v / 1000)} тыс ₽`;
  return `${nf0.format(v)} ₽`;
}

export function fmtNum(v: number): string {
  return nf0.format(v);
}

export function fmtPct(v: number | null | undefined, digits = 1): string {
  if (v === null || v === undefined) return "—";
  return `${v > 0 ? "+" : ""}${v.toFixed(digits).replace(".", ",")} %`;
}

const monthShort = new Intl.DateTimeFormat("ru-RU", { month: "short" });
const dayMonth = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "short" });
const full = new Intl.DateTimeFormat("ru-RU", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});
const withTime = new Intl.DateTimeFormat("ru-RU", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

function d(iso: string): Date {
  return new Date(iso.includes("T") ? iso : `${iso}T00:00:00`);
}

/** Подпись точки оси X в зависимости от интервала агрегации */
export function fmtPeriod(iso: string, interval: "day" | "week" | "month"): string {
  const date = d(iso);
  if (interval === "month") {
    return `${monthShort.format(date).replace(".", "")} ${date.getFullYear()}`;
  }
  return dayMonth.format(date).replace(".", "");
}

export function fmtDate(iso: string): string {
  return full.format(d(iso));
}

export function fmtDateTime(iso: string): string {
  return withTime.format(new Date(iso));
}

/** «сегодня / вчера / 12.11.2026» для свежих записей */
export function fmtDateHuman(iso: string): string {
  const date = d(iso);
  const now = new Date();
  const yest = new Date(now);
  yest.setDate(now.getDate() - 1);
  const sameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  if (sameDay(date, now)) return "сегодня";
  if (sameDay(date, yest)) return "вчера";
  return full.format(date);
}

export function toDateInput(date: Date): string {
  const m = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${date.getFullYear()}-${m}-${day}`;
}

export function daysAgo(n: number): Date {
  const date = new Date();
  date.setDate(date.getDate() - n);
  return date;
}
