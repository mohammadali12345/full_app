// Network error handling with retry logic

export interface RetryOptions {
    maxRetries?: number;
    retryDelay?: number;
    onRetry?: (attempt: number) => void;
    /** When false, never retry. Default: derived from error via isRetryableError. */
    shouldRetry?: (error: unknown, attempt: number) => boolean;
}

/** HTTP 4xx that must never be retried (client/auth/rate-limit semantics). */
export function isNonRetryableHttpStatus(status: number): boolean {
    return status >= 400 && status < 500;
}

/** True only for transient failures safe to retry (typically idempotent GETs). */
export function isRetryableError(error: unknown): boolean {
    if (error instanceof TypeError) {
        return true;
    }
    if (error instanceof Error) {
        const m = error.message.toLowerCase();
        if (m.includes('network') || m.includes('fetch') || m.includes('timeout')) {
            return true;
        }
    }
    if (typeof error === 'object' && error !== null && 'status' in error) {
        const status = (error as { status: number }).status;
        if (status === 0) return true;
        if (isNonRetryableHttpStatus(status)) return false;
        if (status >= 500 && status <= 599) return true;
    }
    return false;
}

export async function fetchWithRetry<T>(
    fetchFn: () => Promise<T>,
    options: RetryOptions = {}
): Promise<T> {
    const { maxRetries = 0, retryDelay = 1000, onRetry, shouldRetry } = options;

    let lastError: Error | unknown;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
            return await fetchFn();
        } catch (error) {
            lastError = error;

            const canRetry = shouldRetry
                ? shouldRetry(error, attempt)
                : isRetryableError(error);

            if (!canRetry || attempt >= maxRetries) {
                throw lastError;
            }

            if (onRetry) {
                onRetry(attempt + 1);
            }
            await new Promise((resolve) => setTimeout(resolve, retryDelay * (attempt + 1)));
        }
    }

    throw lastError;
}

export function isNetworkError(error: unknown): boolean {
    if (error instanceof TypeError && error.message.includes('fetch')) {
        return true;
    }
    if (typeof error === 'object' && error !== null) {
        const err = error as { status?: number; message?: string };
        return err.status === 0 || err.message?.includes('Network') || false;
    }
    return false;
}

function formatRetryAfterMinutes(retryAfterSec: number): string {
    const minutes = Math.max(1, Math.ceil(retryAfterSec / 60));
    return minutes === 1 ? '1 minute' : `${minutes} minutes`;
}

export function getUserFriendlyErrorMessage(error: unknown): string {
    if (isNetworkError(error)) {
        return 'Unable to connect to the server. Please check your internet connection and try again.';
    }

    if (typeof error === 'object' && error !== null && 'status' in error) {
        const err = error as { status?: number; message?: string; retryAfter?: number };
        if (err.status === 429) {
            if (typeof err.retryAfter === 'number' && err.retryAfter > 0) {
                return `Too many attempts. Please try again in ${formatRetryAfterMinutes(err.retryAfter)}.`;
            }
            return err.message || 'Too many attempts. Please wait and try again.';
        }
        if (err.status === 409) {
            return 'This email is already registered. Please try logging in instead.';
        }
        if (err.status === 403) {
            return err.message || 'This action is not allowed for your account.';
        }
        if (err.status === 401) {
            const m = (err.message || '').toLowerCase();
            if (
                m.includes('invalid token') ||
                m.includes('invalid session') ||
                m.includes('auth required') ||
                m.includes('unauthorized') ||
                m.includes('expired')
            ) {
                return 'Your session expired. Please sign in again.';
            }
            return err.message || 'Invalid credentials. Please check your email and password.';
        }
        if (err.status === 400) {
            return 'Invalid information provided. Please check your details.';
        }
        if (err.status === 422) {
            return err.message || 'Invalid information provided. Please check your details.';
        }
        if (err.status === 404) {
            return 'The requested item was not found.';
        }
        if (err.status === 500) {
            return 'Server error. Please try again later.';
        }
        if (err.message) {
            return err.message;
        }
    }

    if (error instanceof Error) {
        const message = error.message.toLowerCase();
        if (message.includes('timeout')) {
            return 'Request timed out. Please try again.';
        }
        if (message.includes('401') || message.includes('unauthorized')) {
            return 'Please sign in to continue.';
        }
        if (message.includes('409') || message.includes('already exists') || message.includes('duplicate')) {
            return 'This email is already registered. Please try logging in instead.';
        }
        if (message.includes('404')) {
            return 'The requested item was not found.';
        }
        if (message.includes('500')) {
            return 'Server error. Please try again later.';
        }
        return error.message;
    }

    return 'An unexpected error occurred. Please try again.';
}
