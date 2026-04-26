// Network status hook for offline detection
// Uses a simple fetch-based approach that works without additional packages
import { useState, useEffect, useRef } from 'react';

export interface NetworkStatus {
    isConnected: boolean;
    isInternetReachable: boolean | null;
}

export function useNetworkStatus(): NetworkStatus {
    const [networkStatus, setNetworkStatus] = useState<NetworkStatus>({
        isConnected: true,
        isInternetReachable: true,
    });

    const lastCheckRef = useRef<number>(0);

    useEffect(() => {
        let isMounted = true;
        let timeoutId: NodeJS.Timeout | null = null;

        const checkNetworkStatus = async () => {
            // Throttle checks to avoid too frequent requests
            const now = Date.now();
            if (now - lastCheckRef.current < 5000) {
                return;
            }
            lastCheckRef.current = now;

            try {
                // Try to fetch a small resource to check connectivity
                // Using a lightweight endpoint or a small image
                const controller = new AbortController();
                const timeout = setTimeout(() => controller.abort(), 3000);

                const response = await fetch('https://www.google.com/favicon.ico', {
                    method: 'HEAD',
                    mode: 'no-cors',
                    signal: controller.signal,
                    cache: 'no-cache',
                });

                clearTimeout(timeout);

                if (isMounted) {
                    setNetworkStatus({
                        isConnected: true,
                        isInternetReachable: true,
                    });
                }
            } catch (error) {
                // Network error - likely offline
                if (isMounted) {
                    setNetworkStatus({
                        isConnected: false,
                        isInternetReachable: false,
                    });
                }
            }
        };

        // Check immediately
        checkNetworkStatus();

        // Set up interval to check network status periodically
        const interval = setInterval(checkNetworkStatus, 15000); // Check every 15 seconds

        return () => {
            isMounted = false;
            clearInterval(interval);
            if (timeoutId) {
                clearTimeout(timeoutId);
            }
        };
    }, []);

    return networkStatus;
}

