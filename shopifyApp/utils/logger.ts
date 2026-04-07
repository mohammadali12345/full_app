// Production-safe logging utility
// Only logs in development, uses Sentry in production

import { captureMessage } from './sentry';

const isDev = __DEV__;
const verboseDev = isDev && process.env.EXPO_PUBLIC_DEBUG_LOGS === '1';

export const logger = {
    log: (...args: any[]) => {
        if (verboseDev) {
            console.log(...args);
        }
    },

    error: (...args: any[]) => {
        // Always log errors
        console.error(...args);
        // Also send to Sentry in production
        if (!isDev && args.length > 0) {
            const message = args.map(arg =>
                typeof arg === 'string' ? arg : JSON.stringify(arg)
            ).join(' ');
            captureMessage(message, 'error');
        }
    },

    warn: (...args: any[]) => {
        if (isDev) {
            console.warn(...args);
        } else {
            // Send warnings to Sentry in production
            const message = args.map(arg =>
                typeof arg === 'string' ? arg : JSON.stringify(arg)
            ).join(' ');
            captureMessage(message, 'warning');
        }
    },

    info: (...args: any[]) => {
        if (verboseDev) {
            console.info(...args);
        }
    },

    debug: (...args: any[]) => {
        if (verboseDev) {
            console.debug(...args);
        }
    },
};



