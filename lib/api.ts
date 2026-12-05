import type { ApiError } from "./types";

/** JSON error in the shape every route uses: `{ error }`. */
export function apiError(status: 400 | 401 | 403 | 404 | 409 | 410 | 429 | 500 | 502 | 503, error: string) {
  return Response.json({ error } satisfies ApiError, { status });
}
