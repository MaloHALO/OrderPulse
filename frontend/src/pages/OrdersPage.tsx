import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api";
import { fmtDate, fmtDateTime, fmtMoney } from "../lib/format";
import { useDebounced } from "../hooks/useDebounced";
import { ORDER_STATUSES, type Order, type OrderStatus } from "../lib/types";
import { STATUS_LABELS } from "../charts/engine";
import { Card } from "../components/Card";
import { Pagination } from "../components/Pagination";
import { StatusBadge } from "../components/StatusBadge";
import {
  DeleteConfirmModal,
  OrderFormModal,
  OrderViewModal,
} from "../components/OrderModals";
import {
  IconEye,
  IconOrders,
  IconPencil,
  IconPlus,
  IconSearch,
  IconTrash,
} from "../components/Icons";
import { useAuth } from "../auth/AuthContext";

const PAGE_SIZE = 12;

type SortField = "number" | "created_at" | "total" | "status";

type ModalState =
  | { kind: "none" }
  | { kind: "view"; id: number }
  | { kind: "create" }
  | { kind: "edit"; order: Order }
  | { kind: "delete"; order: Order };

export function OrdersPage() {
  const { isAdmin } = useAuth();

  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounced(search, 350);
  const [status, setStatus] = useState<OrderStatus | "all">("all");
  const [category, setCategory] = useState<number | "all">("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [ordering, setOrdering] = useState("-created_at");
  const [page, setPage] = useState(1);
  const [modal, setModal] = useState<ModalState>({ kind: "none" });

  // любой фильтр сбрасывает на первую страницу
  useEffect(() => setPage(1), [debouncedSearch, status, category, dateFrom, dateTo]);

  const catsQ = useQuery({ queryKey: ["categories"], queryFn: api.categories });

  const params = useMemo(
    () => ({
      page,
      search: debouncedSearch || undefined,
      status: status === "all" ? undefined : status,
      category,
      date_from: dateFrom || undefined,
      date_to: dateTo || undefined,
      ordering,
    }),
    [page, debouncedSearch, status, category, dateFrom, dateTo, ordering],
  );

  const ordersQ = useQuery({ queryKey: ["orders", params], queryFn: () => api.orders(params) });

  const toggleSort = (field: SortField) => {
    setOrdering((prev) => {
      if (prev === `-${field}`) return field;
      if (prev === field) return `-${field}`;
      return `-${field}`;
    });
  };

  const sortArrow = (field: SortField) =>
    ordering === `-${field}` ? "▼" : ordering === field ? "▲" : "";

  const data = ordersQ.data;

  return (
    <main className="page">
      <div className="page__header">
        <div>
          <h1 className="page__title">Заказы</h1>
          <div className="page__subtitle">
            {data ? `${data.count.toLocaleString("ru-RU")} заказов в выборке` : "Управление заказами магазина"}
          </div>
        </div>
        {isAdmin && (
          <button className="btn btn--primary" onClick={() => setModal({ kind: "create" })}>
            <IconPlus size={16} /> Новый заказ
          </button>
        )}
      </div>

      {/* фильтры */}
      <div className="filters-bar">
        <div className="search-input">
          <IconSearch size={15} />
          <input
            className="input"
            style={{ width: 240 }}
            placeholder="Номер, имя или email…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <select
          className="select"
          value={status}
          onChange={(e) => setStatus(e.target.value as OrderStatus | "all")}
          aria-label="Статус"
        >
          <option value="all">Все статусы</option>
          {ORDER_STATUSES.map((st) => (
            <option key={st} value={st}>
              {STATUS_LABELS[st]}
            </option>
          ))}
        </select>

        <select
          className="select"
          value={category}
          onChange={(e) => setCategory(e.target.value === "all" ? "all" : Number(e.target.value))}
          aria-label="Категория"
        >
          <option value="all">Все категории</option>
          {(catsQ.data ?? []).map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>

        <div className="filters-bar__spacer" />

        <div className="filters-bar__dates">
          <input
            type="date"
            className="input"
            value={dateFrom}
            max={dateTo || undefined}
            onChange={(e) => setDateFrom(e.target.value)}
            aria-label="Дата с"
          />
          <span>—</span>
          <input
            type="date"
            className="input"
            value={dateTo}
            min={dateFrom || undefined}
            onChange={(e) => setDateTo(e.target.value)}
            aria-label="Дата по"
          />
        </div>
      </div>

      {/* таблица */}
      <Card bodyClassName="no-pad">
        {ordersQ.isLoading ? (
          <div className="loading-row">
            <span className="spinner" /> Загрузка заказов…
          </div>
        ) : (data?.results.length ?? 0) === 0 ? (
          <div className="empty-state">
            <IconOrders size={40} />
            <div>
              <b>Ничего не найдено</b>
              <div style={{ fontSize: 13 }}>Попробуйте изменить фильтры или поисковый запрос</div>
            </div>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="orders">
              <thead>
                <tr>
                  <th className="sortable" onClick={() => toggleSort("number")}>
                    Номер <span className="sort-arrow">{sortArrow("number")}</span>
                  </th>
                  <th className="sortable" onClick={() => toggleSort("created_at")}>
                    Дата <span className="sort-arrow">{sortArrow("created_at")}</span>
                  </th>
                  <th>Покупатель</th>
                  <th className="sortable" onClick={() => toggleSort("status")}>
                    Статус <span className="sort-arrow">{sortArrow("status")}</span>
                  </th>
                  <th>Основной товар</th>
                  <th className="sortable right" style={{ textAlign: "right" }} onClick={() => toggleSort("total")}>
                    Сумма <span className="sort-arrow">{sortArrow("total")}</span>
                  </th>
                  <th style={{ textAlign: "right" }}>Действия</th>
                </tr>
              </thead>
              <tbody>
                {(data?.results ?? []).map((o) => (
                  <tr key={o.id}>
                    <td>
                      <span className="order-number" onClick={() => setModal({ kind: "view", id: o.id })}>
                        {o.number}
                      </span>
                    </td>
                    <td style={{ color: "var(--text-dim)", whiteSpace: "nowrap" }} title={fmtDateTime(o.created_at)}>
                      {fmtDate(o.created_at)}
                    </td>
                    <td>
                      <div className="customer-cell">
                        <span className="customer-cell__name">{o.customer_name}</span>
                        <span className="customer-cell__email">{o.customer_email}</span>
                      </div>
                    </td>
                    <td>
                      <StatusBadge status={o.status} />
                    </td>
                    <td style={{ color: "var(--text-dim)", maxWidth: 220 }}>
                      <span style={{ display: "inline-block", maxWidth: 220, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", verticalAlign: "bottom" }}>
                        {o.top_product ?? "—"}
                      </span>
                      <span style={{ color: "var(--muted)", fontSize: 11.5 }}> ×{o.items_count}</span>
                    </td>
                    <td className="total-cell" style={{ textAlign: "right" }}>
                      {fmtMoney(Number(o.total))}
                    </td>
                    <td>
                      <div className="row-actions">
                        <button
                          className="btn btn--ghost btn--icon"
                          title="Просмотр"
                          onClick={() => setModal({ kind: "view", id: o.id })}
                        >
                          <IconEye size={16} />
                        </button>
                        {isAdmin && (
                          <>
                            <button
                              className="btn btn--ghost btn--icon"
                              title="Редактировать"
                              onClick={() => {
                                api.order(o.id).then((full) => setModal({ kind: "edit", order: full }));
                              }}
                            >
                              <IconPencil size={16} />
                            </button>
                            <button
                              className="btn btn--ghost btn--icon"
                              title="Удалить"
                              style={{ color: "var(--danger)" }}
                              onClick={() => {
                                api.order(o.id).then((full) => setModal({ kind: "delete", order: full }));
                              }}
                            >
                              <IconTrash size={16} />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {data && data.count > 0 && (
          <Pagination page={page} pageSize={PAGE_SIZE} total={data.count} onPage={setPage} />
        )}
      </Card>

      {/* модалки */}
      {modal.kind === "view" && (
        <OrderViewModal
          id={modal.id}
          onClose={() => setModal({ kind: "none" })}
          onEdit={
            isAdmin
              ? (order) => setModal({ kind: "edit", order })
              : undefined
          }
        />
      )}
      {(modal.kind === "create" || modal.kind === "edit") && (
        <OrderFormModal
          order={modal.kind === "edit" ? modal.order : null}
          onClose={() => setModal({ kind: "none" })}
        />
      )}
      {modal.kind === "delete" && (
        <DeleteConfirmModal order={modal.order} onClose={() => setModal({ kind: "none" })} />
      )}
    </main>
  );
}
