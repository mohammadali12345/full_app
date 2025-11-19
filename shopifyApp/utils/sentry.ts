// Sentry configuration for crash reporting (optional - won't break if not installed)
import Constants from 'expo-constants';

const SENTRY_DSN = process.env.EXPO_PUBLIC_SENTRY_DSN || '';

// Try to import Sentry, but make it optional
let Sentry: any = null;
try {
    Sentry = require('@sentry/react-native');
} catch (e) {
    // Sentry not installed, that's okay
    console.log('Sentry not installed. Crash reporting disabled.');
}

export function initSentry() {
    if (!Sentry) {
        console.log('Sentry package not installed. Skipping initialization.');
        return;
    }

    if (!SENTRY_DSN) {
        console.warn('Sentry DSN not configured. Crash reporting disabled.');
        return;
    }

    try {
        Sentry.init({
            dsn: SENTRY_DSN,
            debug: __DEV__,
            environment: __DEV__ ? 'development' : 'production',
            tracesSampleRate: __DEV__ ? 1.0 : 0.1,
            enableAutoSessionTracking: true,
            sessionTrackingIntervalMillis: 30000,
            enableNative: true,
            enableNativeNagger: false,
            beforeSend(event: any, hint: any) {
                event.extra = {
                    ...event.extra,
                    appVersion: Constants.expoConfig?.version,
                    buildNumber: Constants.expoConfig?.ios?.buildNumber || Constants.expoConfig?.android?.versionCode,
                };
                return event;
            },
        });
        console.log('Sentry initialized successfully');
    } catch (error) {
        console.warn('Failed to initialize Sentry:', error);
    }
}

export function captureException(error: Error, context?: Record<string, unknown>) {
    if (!Sentry) return;
    try {
        if (context) {
            Sentry.setContext('error_context', context);
        }
        Sentry.captureException(error);
    } catch (e) {
        // Silently fail if Sentry not available
    }
}

export function captureMessage(message: string, level: string = 'info') {
    if (!Sentry) return;
    try {
        Sentry.captureMessage(message, level);
    } catch (e) {
        // Silently fail if Sentry not available
    }
}

export function setUser(user: { id?: string; email?: string; username?: string }) {
    if (!Sentry) return;
    try {
        Sentry.setUser(user);
    } catch (e) {
        // Silently fail if Sentry not available
    }
}

export function clearUser() {
    if (!Sentry) return;
    try {
        Sentry.setUser(null);
    } catch (e) {
        // Silently fail if Sentry not available
    }
}

