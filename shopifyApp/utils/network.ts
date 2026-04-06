// Network error handling with retry logic
import { Alert } from 'react-native';

export interface RetryOptions {
    maxRetries?: number;
    retryDelay?: number;
    onRetry?: (attempt: number) => void;
}

export async function fetchWithRetry<T>(
    fetchFn: () => Promise<T>,
    options: RetryOptions = {}
): Promise<T> {
    const { maxRetries = 3, retryDelay = 1000, onRetry } = options;

    let lastError: Error | unknown;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
            return await fetchFn();
        } catch (error) {
            lastError = error;

            const status =
                typeof error === 'object' && error !== null && 'status' in error
                    ? (error as { status: number }).status
                    : undefined;
            if (status === 401 || status === 403) {
                throw lastError;
            }

            if (attempt < maxRetries) {
                if (onRetry) {
                    onRetry(attempt + 1);
                }
                await new Promise(resolve => setTimeout(resolve, retryDelay * (attempt + 1)));
            }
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

export function getUserFriendlyErrorMessage(error: unknown): string {
    if (isNetworkError(error)) {
        return 'Unable to connect to the server. Please check your internet connection and try again.';
    }

    // Check for error object with status property
    if (typeof error === 'object' && error !== null && 'status' in error) {
        const err = error as { status?: number; message?: string };
        if (err.status === 409) {
            return 'This email is already registered. Please try logging in instead.';
        }
        if (err.status === 401) {
            const m = (err.message || '').toLowerCase();
            // JWT / session failures from protected routes (wishlist, etc.) — not a login form mistake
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
















