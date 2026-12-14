import type { ApiResponse } from "@/types/api";

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export interface RequestOptions {
  method?: HttpMethod;
  body?: unknown;
  headers?: Record<string, string>;
  /** Skip reading JSON envelope (raw Response). */
  raw?: boolean;
  signal?: AbortSignal;
}

const DEFAULT_HEADERS: Record<string, string> = {
  Accept: "application/json",
};

/**
 * Browser-side API client. Server code should import services directly.
 * Pattern aligned with jjcode: single entry, typed envelope, explicit errors.
 */
export async function request<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const { method = "GET", body, headers, raw, signal } = options;
  const init: RequestInit = {
    method,
    headers: {
      ...DEFAULT_HEADERS,
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...headers,
    },
    signal,
  };
  if (body !== undefined) {
    init.body = JSON.stringify(body);
  }

  const res = await fetch(path, init);
  if (raw) {
    if (!res.ok) throw new HttpError(res.status, await res.text());
    return (await res.json()) as T;
  }

  if (res.status === 401 && !path.startsWith("/api/auth/")) {
    window.location.replace("/login");
    throw new HttpError(401, "登录已过期，请重新登录");
  }
  let payload: ApiResponse<T>;
  try { payload = await res.json() as ApiResponse<T>; }
  catch { throw new HttpError(res.status, "服务暂时不可用，请稍后重试"); }
  if (!res.ok || !payload.ok) {
    const message =
      payload.ok === false
        ? payload.error.message
        : `HTTP ${res.status}`;
    throw new HttpError(res.status, message);
  }
  return payload.data;
}

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = "HttpError";
  }
}

export const api = {
  get: <T>(path: string, signal?: AbortSignal) =>
    request<T>(path, { signal }),
  post: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: "POST", body }),
  put: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: "PUT", body }),
  patch: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: "PATCH", body }),
  delete: <T>(path: string) => request<T>(path, { method: "DELETE" }),
};