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
import { LoyaltyProvider } from '@/context/LoyaltyContext';
import { useColorScheme } from '@/components/useColorScheme';
import { initSentry } from '@/utils/sentry';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import OfflineBanner from '@/components/OfflineBanner';
import { PushBootstrap } from '@/components/PushBootstrap';
import { NotificationNavigationBridge } from '@/components/NotificationNavigationBridge';
import * as Notifications from 'expo-notifications';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { APP_SCREEN_BACKGROUND } from '@/constants/appTheme';
import StartupSplash from '@/components/StartupSplash';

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

  const [showStartupSplash, setShowStartupSplash] = useState(true);

  useEffect(() => {
    if (error) throw error;
  }, [error]);

  useEffect(() => {
    if (loaded) {
      SplashScreen.hideAsync();
      const timer = setTimeout(() => setShowStartupSplash(false), 3000);
      return () => clearTimeout(timer);
    }
  }, [loaded]);

  if (!loaded) return null;

  if (showStartupSplash) return <StartupSplash />;

  return <RootLayoutNav />;
}

function RootLayoutNav() {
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
            <LoyaltyProvider>
            <PushBootstrap />
            <NotificationNavigationBridge />
            <CartProvider>
              <WishlistProvider>
                <ThemeProvider value={lightTheme}>
                  <OfflineBanner />
                  <Stack
                    initialRouteName="(tabs)"
                    screenOptions={{
                      headerShown: false,
                      contentStyle: { backgroundColor: APP_SCREEN_BACKGROUND },
                    }}
                  >
                    <Stack.Screen name="login" />
                    <Stack.Screen name="signup" />
                    <Stack.Screen name="forgot-password" />
                    <Stack.Screen name="notification-detail" />
                    <Stack.Screen name="(tabs)" />
                  </Stack>
                </ThemeProvider>
              </WishlistProvider>
            </CartProvider>
            </LoyaltyProvider>
          </AuthProvider>
        </ErrorBoundary>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
