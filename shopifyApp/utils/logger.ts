// Production-safe logging utility
// Only logs in development, uses Sentry in production

import { captureMessage } from './sentry';

const isDev = __DEV__;

export const logger = {
    log: (...args: any[]) => {
        if (isDev) {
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
        if (isDev) {
            console.info(...args);
        }
    },

    debug: (...args: any[]) => {
        if (isDev) {
            console.debug(...args);
        }
    },
};



