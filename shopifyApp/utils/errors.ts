import { ApiError } from "@/types/api";

export function toApiError(e: unknown): ApiError {
  if (typeof e === "object" && e && "status" in e && "message" in e) {
    return e as ApiError;
  }
  const errorMessage = e instanceof Error ? e.message :
    (typeof e === 'object' && e !== null && 'message' in e && typeof e.message === 'string')
      ? e.message : "Unknown error";
  return { status: 0, message: errorMessage };
}
