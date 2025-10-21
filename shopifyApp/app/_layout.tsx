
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


SplashScreen.preventAutoHideAsync();

export {
  ErrorBoundary,
} from 'expo-router';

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
    <AuthProvider>
      <CartProvider>
        <WishlistProvider>
          <ThemeProvider value={lightTheme}>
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
  );
}



