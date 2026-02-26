// import 'nativewind/tailwind.css';

// import 'react-native-gesture-handler';
// import 'react-native-reanimated'; // must be first

import FontAwesome from '@expo/vector-icons/FontAwesome';
import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { CartProvider } from './../context/CartContext';
import { WishlistProvider } from './../context/WishlistContext';
import { AuthProvider } from '@/context/AuthContext';
import { useColorScheme } from '@/components/useColorScheme';
import { initSentry } from '@/utils/sentry';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import OfflineBanner from '@/components/OfflineBanner';
import { enablePushRegistration } from '@/hooks/usePushNotifications';
import { logger } from '@/utils/logger';
import * as Notifications from 'expo-notifications';

SplashScreen.preventAutoHideAsync();

// Initialize Sentry for crash reporting
if (!__DEV__) {
  initSentry();
}

export default function RootLayout() {
  const [loaded, error] = useFonts({
    SpaceMono: require('../assets/fonts/SpaceMono-Regular.ttf'),
    ...FontAwesome.font,
  });

  const [showWelcome, setShowWelcome] = useState(true); // Manage Welcome screen

  useEffect(() => {
    if (error) throw error;
  }, [error]);

  useEffect(() => {
    if (loaded) {
      SplashScreen.hideAsync();
      setTimeout(() => setShowWelcome(false), 3000); // Wait 3 sec then move to tabs

      // Configure notification handler
      Notifications.setNotificationHandler({
        handleNotification: async () => ({
          shouldShowAlert: true,
          shouldPlaySound: true,
          shouldSetBadge: true,
        }),
      });

      // Set up notification listeners
      const notificationReceivedListener = Notifications.addNotificationReceivedListener(notification => {
        logger.log('[App] Notification received:', notification);
      });

      const notificationResponseListener = Notifications.addNotificationResponseReceivedListener(response => {
        logger.log('[App] Notification tapped:', response);
        // Handle notification tap - navigate to relevant screen if needed
      });

      // Register for push notifications on app start (works for guests too)
      (async () => {
        try {
          await enablePushRegistration();
          logger.log('[App] Push notifications registered');
        } catch (error) {
          // Silently fail - user might deny permissions or be on web/Expo Go
          logger.error('[App] Push notification registration failed:', error);
        }
      })();

      // Cleanup listeners
      return () => {
        Notifications.removeNotificationSubscription(notificationReceivedListener);
        Notifications.removeNotificationSubscription(notificationResponseListener);
      };
    }
  }, [loaded]);

  if (!loaded) return null;

  return <RootLayoutNav showWelcome={showWelcome} />;
}

function RootLayoutNav({ showWelcome }: { showWelcome: boolean }) {
  const lightTheme = {
    ...DefaultTheme,
    colors: {
      ...DefaultTheme.colors,
      background: '#ffffff',
      card: '#ffffff',
      text: '#111111',
      border: '#E5E7EB',
      primary: '#111111',
    },
  };

  return (
    <ErrorBoundary>
      <AuthProvider>
        <CartProvider>
          <WishlistProvider>
            <ThemeProvider value={lightTheme}>
              <OfflineBanner />
              <Stack
                initialRouteName={showWelcome ? 'welcome' : '(tabs)'}
                screenOptions={{
                  headerShown: false,
                  contentStyle: { backgroundColor: '#ffffff' },
                }}
              >
                <Stack.Screen name="welcome" />
                <Stack.Screen name="login" />
                <Stack.Screen name="signup" />
                <Stack.Screen name="(tabs)" />
              </Stack>
            </ThemeProvider>
          </WishlistProvider>
        </CartProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
