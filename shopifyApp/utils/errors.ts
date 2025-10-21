import { ApiError } from "@/types/api";

export function toApiError(e: unknown): ApiError {
  if (typeof e === "object" && e && "status" in e && "message" in e) {
    return e as ApiError;
  }
  return { status: 0, message: (e as any)?.message ?? "Unknown error" };
}
