/** Uniform API envelope — mirrors jjcode service return shapes for the admin UI. */

export type ApiErrorCode =
  | "VALIDATION_ERROR"
  | "NOT_FOUND"
  | "UPSTREAM_ERROR"
  | "INTERNAL_ERROR"
  | "RATE_LIMITED";

export interface ApiMeta {
  requestId: string;
  cached?: boolean;
  ttlSec?: number;
}

export interface ApiSuccess<T> {
  ok: true;
  data: T;
  meta?: ApiMeta;
}

export interface ApiFailure {
  ok: false;
  error: {
    code: ApiErrorCode;
    message: string;
    details?: unknown;
  };
  meta?: ApiMeta;
}

export type ApiResponse<T> = ApiSuccess<T> | ApiFailure;

export function apiOk<T>(data: T, meta?: ApiMeta): ApiSuccess<T> {
  return { ok: true, data, meta };
}

export function apiFail(
  code: ApiErrorCode,
  message: string,
  details?: unknown,
): ApiFailure {
  return { ok: false, error: { code, message, details } };
}