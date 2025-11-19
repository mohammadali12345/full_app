// Centralized error handling utility
import { Alert } from 'react-native';
import { getUserFriendlyErrorMessage, isNetworkError } from './network';
import { logger } from './logger';

export interface ErrorHandlerOptions {
    showAlert?: boolean;
    alertTitle?: string;
    onError?: (error: unknown) => void;
    fallbackMessage?: string;
}

/**
 * Centralized error handler that provides consistent error handling across the app
 */
export function handleError(
    error: unknown,
    options: ErrorHandlerOptions = {}
): string {
    const {
        showAlert = true,
        alertTitle = 'Error',
        onError,
        fallbackMessage = 'An unexpected error occurred. Please try again.',
    } = options;

    // Log error for debugging
    logger.error('Error handled:', error);

    // Get user-friendly error message
    let userMessage: string;

    if (isNetworkError(error)) {
        userMessage = 'Unable to connect to the server. Please check your internet connection and try again.';
    } else {
        userMessage = getUserFriendlyErrorMessage(error) || fallbackMessage;
    }

    // Call custom error handler if provided
    if (onError) {
        onError(error);
    }

    // Show alert if requested
    if (showAlert) {
        Alert.alert(alertTitle, userMessage);
    }

    return userMessage;
}

/**
 * Handle authentication errors specifically
 */
export function handleAuthError(error: unknown, onNavigateToLogin?: () => void): void {
    const errorMessage = error instanceof Error ? error.message : '';

    if (errorMessage.includes('401') || errorMessage.includes('unauthorized') || errorMessage.includes('auth')) {
        Alert.alert(
            'Sign In Required',
            'Please sign in to continue.',
            [
                {
                    text: 'Cancel',
                    style: 'cancel',
                },
                {
                    text: 'Sign In',
                    onPress: onNavigateToLogin || (() => { }),
                },
            ]
        );
    } else {
        handleError(error, { alertTitle: 'Authentication Error' });
    }
}

/**
 * Handle network errors with retry option
 */
export function handleNetworkError(
    error: unknown,
    onRetry?: () => void
): void {
    if (isNetworkError(error)) {
        Alert.alert(
            'Connection Error',
            'Unable to connect to the server. Please check your internet connection.',
            onRetry
                ? [
                    {
                        text: 'Cancel',
                        style: 'cancel',
                    },
                    {
                        text: 'Retry',
                        onPress: onRetry,
                    },
                ]
                : undefined
        );
    } else {
        handleError(error);
    }
}


