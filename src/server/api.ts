import { NextResponse } from "next/server";
import { ZodError, type ZodType } from "zod";

import { DatabaseNotConfiguredError } from "@/server/db/client";

/** A structured, safe-to-return API error. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function jsonOk<T>(data: T, init?: ResponseInit): NextResponse {
  return NextResponse.json(data, {
    ...init,
    headers: { "Cache-Control": "no-store", ...(init?.headers ?? {}) },
  });
}

export function jsonError(
  status: number,
  message: string,
  details?: unknown,
): NextResponse {
  return NextResponse.json(
    { error: message, ...(details !== undefined ? { details } : {}) },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

/**
 * Defense-in-depth CSRF guard for cookie-authenticated, state-changing requests.
 *
 * When a browser sends an `Origin` header it must match this server's host.
 * Same-origin fetches and non-browser clients (no `Origin`, e.g. curl or
 * server-to-server calls) are unaffected — this only blocks a state-changing
 * request initiated by a different origin.
 */
export function isSameOrigin(request: Request): boolean {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return true;

  const origin = request.headers.get("origin");
  if (!origin) return true;

  const requestHost =
    request.headers.get("x-forwarded-host") ??
    request.headers.get("host") ??
    new URL(request.url).host;
  try {
    return new URL(origin).host === requestHost;
  } catch {
    return false;
  }
}

/** Never leak internal error detail or secrets to the client. */
function safeMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return "Unexpected error";
}

/**
 * Wrap a route handler: converts known error types to correct status codes,
 * maps a missing database to 503 (with an honest "Not configured" message) and
 * hides everything else behind a 500. Errors are logged to stderr only.
 */
export function route<Args extends unknown[]>(
  handler: (request: Request, ...args: Args) => Promise<NextResponse> | NextResponse,
) {
  return async (request: Request, ...args: Args): Promise<NextResponse> => {
    try {
      if (!isSameOrigin(request)) {
        return jsonError(403, "Cross-origin request blocked");
      }
      return await handler(request, ...args);
    } catch (error) {
      if (error instanceof ZodError) {
        return jsonError(400, "Invalid request body", error.issues);
      }
      if (error instanceof DatabaseNotConfiguredError) {
        return jsonError(503, error.message);
      }
      if (error instanceof ApiError) {
        return jsonError(error.status, error.message, error.details);
      }
       
      console.error(`[api] ${request.method} ${new URL(request.url).pathname} — ${safeMessage(error)}`);
      return jsonError(500, "Internal server error");
    }
  };
}

/** Parse and validate a JSON request body, throwing a 400 via ZodError. */
export async function parseBody<T>(request: Request, schema: ZodType<T>): Promise<T> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    throw new ApiError(400, "Invalid JSON body");
  }
  return schema.parse(raw);
}

/** Build pagination params from a URL with sane, bounded defaults. */
export function pagination(url: URL, defaults = { limit: 50, maxLimit: 200 }): { limit: number; offset: number } {
  const limit = Math.min(
    Math.max(1, Number.parseInt(url.searchParams.get("limit") ?? "", 10) || defaults.limit),
    defaults.maxLimit,
  );
  const offset = Math.max(0, Number.parseInt(url.searchParams.get("offset") ?? "", 10) || 0);
  return { limit, offset };
}
