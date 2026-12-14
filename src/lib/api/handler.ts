import { NextResponse } from "next/server";
import { apiFail, apiOk, type ApiErrorCode } from "@/types/api";
import { randomUUID } from "node:crypto";

export function requestId(): string {
  return randomUUID().slice(0, 8);
}

export function jsonOk<T>(
  data: T,
  init?: { status?: number; cached?: boolean; ttlSec?: number },
) {
  return NextResponse.json(
    apiOk(data, {
      requestId: requestId(),
      cached: init?.cached,
      ttlSec: init?.ttlSec,
    }),
    { status: init?.status ?? 200 },
  );
}

export function jsonError(
  code: ApiErrorCode,
  message: string,
  status = 400,
  details?: unknown,
) {
  return NextResponse.json(apiFail(code, message, details), { status });
}