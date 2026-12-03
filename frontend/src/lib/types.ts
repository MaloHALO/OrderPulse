// Типы данных API OrderPulse

export type Role = "admin" | "user";

export interface User {
  id: number;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  role: Role;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export type OrderStatus =
  | "new"
  | "processing"
  | "paid"
  | "shipped"
  | "completed"
  | "cancelled";

export const ORDER_STATUSES: OrderStatus[] = [
  "new",
  "processing",
  "paid",
  "shipped",
  "completed",
  "cancelled",
];

export interface Category {
  id: number;
  name: string;
  slug: string;
  products_count: number;
}

export interface Product {
  id: number;
  name: string;
  sku: string;
  price: string;
  category: number;
  category_name: string;
}

export interface OrderItem {
  id?: number;
  product: number;
  product_name?: string;
  product_sku?: string;
  quantity: number;
  unit_price?: string;
  subtotal?: string;
}

export interface Order {
  id: number;
  number: string;
  customer_name: string;
  customer_email: string;
  status: OrderStatus;
  status_label: string;
  total: string;
  created_at: string;
  comment?: string;
  items: OrderItem[];
  items_count: number;
}

export interface OrderListRow {
  id: number;
  number: string;
  customer_name: string;
  customer_email: string;
  status: OrderStatus;
  status_label: string;
  total: string;
  created_at: string;
  items_count: number;
  top_product: string | null;
}

export interface Paginated<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

// --- статистика ---

export interface Kpi {
  orders: number;
  revenue: number;
  avg_check: number;
  cancelled: number;
  cancel_rate: number;
}

export interface Summary {
  period: { from: string; to: string };
  current: Kpi;
  previous: Kpi;
  deltas: {
    revenue: number | null;
    orders: number | null;
    avg_check: number | null;
    cancel_rate: number | null;
  };
  spark: { labels: string[]; revenue: number[]; orders: number[] };
}

export type Interval = "day" | "week" | "month";

export interface TimelinePoint {
  period: string;
  revenue: number;
  orders: number;
  avg_check: number;
}

export interface TimelineResponse {
  interval: Interval;
  data: TimelinePoint[];
}

export interface StatusSlice {
  status: OrderStatus;
  label: string;
  count: number;
  revenue: number;
}

export interface CategorySlice {
  category_id: number;
  category: string;
  revenue: number;
  orders: number;
  quantity: number;
}

export interface TopProduct {
  id: number;
  name: string;
  sku: string;
  category: string;
  revenue: number;
  quantity: number;
  orders: number;
}

export interface HourlyResponse {
  matrix: number[][]; // [день недели 1-7 (пн..вс)][час 0-23]
  max: number;
}

export interface StatsFilters {
  date_from: string;
  date_to: string;
  status?: string;
  category?: number | "all";
}
