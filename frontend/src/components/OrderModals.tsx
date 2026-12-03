import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api";
import { fieldErrors } from "../lib/errors";
import { fmtDate, fmtDateTime, fmtMoney, fmtMoney2 } from "../lib/format";
import { ORDER_STATUSES, type Order, type OrderStatus, type Product } from "../lib/types";
import { STATUS_LABELS } from "../charts/engine";
import { Modal } from "./Modal";
import { StatusBadge } from "./StatusBadge";
import { IconPencil, IconPlus, IconTrash } from "./Icons";

// ---------------------------------------------------------------------------
// Просмотр заказа
// ---------------------------------------------------------------------------
export function OrderViewModal({
  id,
  onClose,
  onEdit,
}: {
  id: number;
  onClose: () => void;
  onEdit?: (order: Order) => void;
}) {
  const { data: order, isLoading } = useQuery({
    queryKey: ["order", id],
    queryFn: () => api.order(id),
  });

  return (
    <Modal
      title={order ? `Заказ ${order.number}` : "Заказ"}
      onClose={onClose}
      wide
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Закрыть
          </button>
          {onEdit && order && (
            <button className="btn btn--primary" onClick={() => onEdit(order)}>
              <IconPencil size={15} /> Редактировать
            </button>
          )}
        </>
      }
    >
      {isLoading || !order ? (
        <div className="loading-row">
          <span className="spinner" /> Загрузка…
        </div>
      ) : (
        <>
          <div className="order-view__meta">
            <div className="meta-item">
              <div className="meta-item__label">Статус</div>
              <div className="meta-item__value">
                <StatusBadge status={order.status} />
              </div>
            </div>
            <div className="meta-item">
              <div className="meta-item__label">Покупатель</div>
              <div className="meta-item__value">{order.customer_name}</div>
            </div>
            <div className="meta-item">
              <div className="meta-item__label">Email</div>
              <div className="meta-item__value">{order.customer_email}</div>
            </div>
            <div className="meta-item">
              <div className="meta-item__label">Создан</div>
              <div className="meta-item__value">{fmtDateTime(order.created_at)}</div>
            </div>
            <div className="meta-item">
              <div className="meta-item__label">Сумма</div>
              <div className="meta-item__value num" style={{ color: "var(--accent)", fontWeight: 800 }}>
                {fmtMoney(Number(order.total))}
              </div>
            </div>
          </div>

          <table className="items-table">
            <thead>
              <tr>
                <th>Товар</th>
                <th>Артикул</th>
                <th className="right">Цена</th>
                <th className="right">Кол-во</th>
                <th className="right">Сумма</th>
              </tr>
            </thead>
            <tbody>
              {order.items.map((it, i) => (
                <tr key={it.id ?? i}>
                  <td style={{ fontWeight: 600 }}>{it.product_name}</td>
                  <td style={{ color: "var(--muted)" }}>{it.product_sku}</td>
                  <td className="right">{fmtMoney2(Number(it.unit_price))}</td>
                  <td className="right">{it.quantity}</td>
                  <td className="right" style={{ fontWeight: 700 }}>
                    {fmtMoney2(Number(it.subtotal ?? 0))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {order.comment && (
            <div className="meta-item">
              <div className="meta-item__label">Комментарий</div>
              <div className="meta-item__value" style={{ fontWeight: 400 }}>
                {order.comment}
              </div>
            </div>
          )}
        </>
      )}
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Форма создания / редактирования заказа
// ---------------------------------------------------------------------------
interface ItemDraft {
  product: string; // id товара как строка для select
  quantity: string;
}

export function OrderFormModal({
  order,
  onClose,
}: {
  /** null — создание, иначе редактирование */
  order: Order | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const productsQ = useQuery({ queryKey: ["products"], queryFn: api.products });
  const products: Product[] = productsQ.data ?? [];

  const [form, setForm] = useState({
    customer_name: order?.customer_name ?? "",
    customer_email: order?.customer_email ?? "",
    status: (order?.status ?? "new") as OrderStatus,
    comment: order?.comment ?? "",
  });
  const [items, setItems] = useState<ItemDraft[]>(
    order && order.items.length > 0
      ? order.items.map((it) => ({ product: String(it.product), quantity: String(it.quantity) }))
      : [{ product: "", quantity: "1" }],
  );
  const [errors, setErrors] = useState<Record<string, string>>({});

  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const total = items.reduce((sum, it) => {
    const p = byId.get(Number(it.product));
    const q = Number(it.quantity) || 0;
    return p ? sum + Number(p.price) * q : sum;
  }, 0);

  const setItem = (idx: number, patch: Partial<ItemDraft>) =>
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));

  const mutation = useMutation({
    mutationFn: async () => {
      const payload = {
        ...form,
        items: items
          .filter((it) => it.product)
          .map((it) => ({ product: Number(it.product), quantity: Number(it.quantity) || 1 })),
      };
      return order ? api.updateOrder(order.id, payload) : api.createOrder(payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries();
      onClose();
    },
    onError: (err) => setErrors(fieldErrors(err)),
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const local: Record<string, string> = {};
    if (!form.customer_name.trim()) local.customer_name = "Укажите имя покупателя.";
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.customer_email)) local.customer_email = "Некорректный email.";
    const validItems = items.filter((it) => it.product && Number(it.quantity) >= 1);
    if (validItems.length === 0) local.items = "Добавьте хотя бы одну позицию с товаром.";
    if (items.some((it) => it.product && (Number(it.quantity) < 1 || !Number.isFinite(Number(it.quantity)))))
      local.items = "Количество должно быть целым числом ≥ 1.";
    setErrors(local);
    if (Object.keys(local).length > 0) return;
    setItems(validItems);
    mutation.mutate();
  };

  return (
    <Modal
      title={order ? `Редактирование ${order.number}` : "Новый заказ"}
      onClose={onClose}
      wide
      footer={
        <>
          <button className="btn" onClick={onClose} type="button">
            Отмена
          </button>
          <button className="btn btn--primary" onClick={submit} disabled={mutation.isPending}>
            {mutation.isPending && <span className="spinner" style={{ width: 15, height: 15 }} />}
            {order ? "Сохранить" : "Создать заказ"}
          </button>
        </>
      }
    >
      <form onSubmit={submit} noValidate style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        {errors.detail && <div className="form-error">{errors.detail}</div>}
        {errors.items && <div className="form-error">{errors.items}</div>}

        <div className="form-grid">
          <label className="field">
            <span className="field__label">Покупатель *</span>
            <input
              className={`input${errors.customer_name ? " is-invalid" : ""}`}
              value={form.customer_name}
              onChange={(e) => setForm({ ...form, customer_name: e.target.value })}
              placeholder="Иван Петров"
            />
            {errors.customer_name && <span className="field__error">{errors.customer_name}</span>}
          </label>
          <label className="field">
            <span className="field__label">Email *</span>
            <input
              className={`input${errors.customer_email ? " is-invalid" : ""}`}
              value={form.customer_email}
              onChange={(e) => setForm({ ...form, customer_email: e.target.value })}
              placeholder="ivan@mail.ru"
            />
            {errors.customer_email && <span className="field__error">{errors.customer_email}</span>}
          </label>
          <label className="field">
            <span className="field__label">Статус</span>
            <select
              className="select"
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value as OrderStatus })}
            >
              {ORDER_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {STATUS_LABELS[st]}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span className="field__label">Комментарий</span>
            <input
              className="input"
              value={form.comment}
              onChange={(e) => setForm({ ...form, comment: e.target.value })}
              placeholder="Необязательно"
            />
          </label>
        </div>

        <div className="field">
          <span className="field__label">Позиции заказа</span>
          <div className="items-editor">
            {items.map((it, idx) => {
              const p = byId.get(Number(it.product));
              const sub = p ? Number(p.price) * (Number(it.quantity) || 0) : 0;
              return (
                <div className="items-editor__row" key={idx}>
                  <select
                    className="select"
                    value={it.product}
                    onChange={(e) => setItem(idx, { product: e.target.value })}
                  >
                    <option value="">— выберите товар —</option>
                    {products.map((pr) => (
                      <option key={pr.id} value={pr.id}>
                        {pr.name} ({pr.sku}) · {fmtMoney(Number(pr.price))}
                      </option>
                    ))}
                  </select>
                  <input
                    className="input num"
                    type="number"
                    min={1}
                    value={it.quantity}
                    onChange={(e) => setItem(idx, { quantity: e.target.value })}
                    aria-label="Количество"
                  />
                  <span className="subtotal num">{fmtMoney2(sub)}</span>
                  <button
                    type="button"
                    className="btn btn--ghost btn--icon"
                    onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                    disabled={items.length === 1}
                    aria-label="Удалить позицию"
                  >
                    <IconTrash size={15} />
                  </button>
                </div>
              );
            })}
            <button
              type="button"
              className="btn btn--sm"
              style={{ alignSelf: "flex-start" }}
              onClick={() => setItems((prev) => [...prev, { product: "", quantity: "1" }])}
            >
              <IconPlus size={14} /> Добавить позицию
            </button>
          </div>
        </div>

        <div className="items-editor__total">
          <span>Итого по заказу</span>
          <span className="sum num">{fmtMoney2(total)}</span>
        </div>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Подтверждение удаления
// ---------------------------------------------------------------------------
export function DeleteConfirmModal({ order, onClose }: { order: Order; onClose: () => void }) {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: () => api.deleteOrder(order.id),
    onSuccess: () => {
      queryClient.invalidateQueries();
      onClose();
    },
  });

  return (
    <Modal
      title="Удалить заказ?"
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Отмена
          </button>
          <button className="btn btn--danger" onClick={() => mutation.mutate()} disabled={mutation.isPending}>
            {mutation.isPending ? <span className="spinner" style={{ width: 15, height: 15 }} /> : <IconTrash size={15} />}
            Удалить {order.number}
          </button>
        </>
      }
    >
      <p style={{ margin: 0, color: "var(--text-dim)" }}>
        Заказ <b className="num">{order.number}</b> от {fmtDate(order.created_at)} на сумму{" "}
        <b className="num">{fmtMoney(Number(order.total))}</b> будет удалён безвозвратно.
      </p>
      {mutation.isError && <div className="form-error">{fieldErrors(mutation.error).detail}</div>}
    </Modal>
  );
}

/** Хук: сброс локального скролла при открытии модалки (используется внутри Modal). */
export function useLockBodyScroll(active: boolean) {
  useEffect(() => {
    if (!active) return;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, [active]);
}
