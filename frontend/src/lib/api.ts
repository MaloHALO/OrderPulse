import type {
  AuthResponse,
  Category,
  Order,
  OrderListRow,
  Paginated,
  Product,
  Summary,
  TimelineResponse,
  StatusSlice,
  CategorySlice,
  TopProduct,
  HourlyResponse,
  StatsFilters,
} from "./types";

const TOKEN_KEY = "orderpulse_token";

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}
export function setToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export class ApiError extends Error {
  status: number;
  detail: Record<string, unknown>;
  constructor(status: number, detail: Record<string, unknown>, message: string) {
    super(message);
    this.status = status;
    this.detail = detail;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set("Content-Type", "application/json");
  const token = getToken();
  if (token) headers.set("Authorization", `Token ${token}`);

  const res = await fetch(`/api${path}`, { ...options, headers });

  if (res.status === 204) return undefined as T;

  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    /* пустое тело */
  }

  if (!res.ok) {
    const detail = (body ?? {}) as Record<string, unknown>;
    const message =
      (detail.detail as string) ??
      (typeof body === "string" ? body : "Ошибка запроса") ??
      `HTTP ${res.status}`;
    throw new ApiError(res.status, detail, String(message));
  }
  return body as T;
}

function qs(params: object): string {
  const search = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "" && v !== "all") search.set(k, String(v));
  }
  const s = search.toString();
  return s ? `?${s}` : "";
}

export const api = {
  // --- auth ---
  login: (username: string, password: string) =>
    request<AuthResponse>("/auth/login/", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    }),
  register: (data: {
    username: string;
    email: string;
    password: string;
    first_name?: string;
    last_name?: string;
  }) =>
    request<AuthResponse>("/auth/register/", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  me: () => request<AuthResponse["user"]>("/auth/me/"),
  logout: () => request<void>("/auth/logout/", { method: "POST" }),

  // --- справочники ---
  categories: () => request<Category[]>("/categories/"),
  products: () => request<Product[]>("/products/"),

  // --- заказы ---
  orders: (params: {
    page?: number;
    search?: string;
    status?: string;
    category?: number | "all";
    date_from?: string;
    date_to?: string;
    ordering?: string;
  }) => request<Paginated<OrderListRow>>(`/orders/${qs(params)}`),
  order: (id: number) => request<Order>(`/orders/${id}/`),
  createOrder: (data: Partial<Order>) =>
    request<Order>("/orders/", { method: "POST", body: JSON.stringify(data) }),
  updateOrder: (id: number, data: Partial<Order>) =>
    request<Order>(`/orders/${id}/`, { method: "PUT", body: JSON.stringify(data) }),
  deleteOrder: (id: number) =>
    request<void>(`/orders/${id}/`, { method: "DELETE" }),

  // --- статистика ---
  summary: (f: StatsFilters) => request<Summary>(`/stats/summary/${qs(f)}`),
  timeline: (f: StatsFilters & { interval: string }) =>
    request<TimelineResponse>(`/stats/timeline/${qs(f)}`),
  byStatus: (f: StatsFilters) => request<{ data: StatusSlice[] }>(`/stats/by-status/${qs(f)}`),
  byCategory: (f: StatsFilters) => request<{ data: CategorySlice[] }>(`/stats/by-category/${qs(f)}`),
  topProducts: (f: StatsFilters & { limit?: number }) =>
    request<{ data: TopProduct[] }>(`/stats/top-products/${qs(f)}`),
  hourly: (f: StatsFilters) => request<HourlyResponse>(`/stats/hourly/${qs(f)}`),
};
