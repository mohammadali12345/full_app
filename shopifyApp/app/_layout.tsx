/** NativeWind v4: load Tailwind once at root so every screen’s `className` is consistent (not only after visiting Profile). */
import "../global.css";
import "../nativewind-interop";

import "react-native-reanimated";
import 'react-native-gesture-handler';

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
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { APP_SCREEN_BACKGROUND } from '@/constants/appTheme';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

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

      // Register for push notifications on app start (works for guests too)
      (async () => {
        try {
          const push = await enablePushRegistration();
          if (push) {
            logger.log('[App] Push notifications registered');
          }
        } catch (error) {
          logger.error('[App] Push notification registration failed:', error);
        }
      })();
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
      background: APP_SCREEN_BACKGROUND,
      card: APP_SCREEN_BACKGROUND,
      text: '#111111',
      border: '#E5E7EB',
      primary: '#111111',
    },
  };

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: APP_SCREEN_BACKGROUND }}>
      <SafeAreaProvider style={{ flex: 1, backgroundColor: APP_SCREEN_BACKGROUND }}>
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
                      contentStyle: { backgroundColor: APP_SCREEN_BACKGROUND },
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
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
