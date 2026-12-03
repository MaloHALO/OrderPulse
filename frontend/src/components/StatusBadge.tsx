import type { OrderStatus } from "../lib/types";
import { STATUS_LABELS } from "../charts/engine";

/** Цветной бейдж статуса заказа. */
export function StatusBadge({ status }: { status: OrderStatus }) {
  return <span className={`badge badge--${status}`}>{STATUS_LABELS[status] ?? status}</span>;
}
