import { IconChevronLeft, IconChevronRight } from "./Icons";

interface PaginationProps {
  page: number;
  pageSize: number;
  total: number;
  onPage: (page: number) => void;
}

function pageList(current: number, totalPages: number): (number | "…")[] {
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1);
  const pages: (number | "…")[] = [1];
  const from = Math.max(2, current - 1);
  const to = Math.min(totalPages - 1, current + 1);
  if (from > 2) pages.push("…");
  for (let i = from; i <= to; i++) pages.push(i);
  if (to < totalPages - 1) pages.push("…");
  pages.push(totalPages);
  return pages;
}

/** Пагинация таблицы: «Показано x–y из n» + номера страниц. */
export function Pagination({ page, pageSize, total, onPage }: PaginationProps) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);

  return (
    <div className="pagination">
      <div className="pagination__info num">
        Показано {from}–{to} из {total.toLocaleString("ru-RU")}
      </div>
      <div className="pagination__controls">
        <button
          className="pagination__page"
          disabled={page <= 1}
          onClick={() => onPage(page - 1)}
          aria-label="Предыдущая страница"
        >
          <IconChevronLeft size={15} />
        </button>
        {pageList(page, totalPages).map((p, i) =>
          p === "…" ? (
            <span key={`gap-${i}`} className="pagination__info" style={{ padding: "0 2px" }}>
              …
            </span>
          ) : (
            <button
              key={p}
              className={`pagination__page${p === page ? " is-active" : ""}`}
              onClick={() => onPage(p)}
            >
              {p}
            </button>
          ),
        )}
        <button
          className="pagination__page"
          disabled={page >= totalPages}
          onClick={() => onPage(page + 1)}
          aria-label="Следующая страница"
        >
          <IconChevronRight size={15} />
        </button>
      </div>
    </div>
  );
}
