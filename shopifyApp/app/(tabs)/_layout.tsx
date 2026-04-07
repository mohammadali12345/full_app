// app/(tabs)/_layout.tsx

// import 'react-native-gesture-handler';
// import 'react-native-reanimated';

import React from 'react';
import FontAwesome from '@expo/vector-icons/FontAwesome';
import { Link, Tabs } from 'expo-router';
import { Pressable, View, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Colors from '@/constants/Colors';
import { useClientOnlyValue } from '@/components/useClientOnlyValue';
import { useWishlist } from '@/context/WishlistContext';
import { useCart } from '@/context/CartContext';
import { APP_SCREEN_BACKGROUND } from '@/constants/appTheme';

// ❌ Remove this on native; it only affects web CSS
// import "../../global.css";

// Simple icon wrapper
function TabBarIcon({
  name,
  color,
}: {
  name: React.ComponentProps<typeof FontAwesome>['name'];
  color: string;
}) {
  return <FontAwesome size={26} style={{ marginBottom: 0 }} name={name} color={color} />;
}

export default function TabLayout() {
  const { wishlist } = useWishlist();
  const { cart } = useCart();
  const insets = useSafeAreaInsets();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneContainerStyle: { backgroundColor: APP_SCREEN_BACKGROUND },
        tabBarActiveTintColor: '#000000',
        tabBarInactiveTintColor: '#9CA3AF',
        tabBarStyle: {
          backgroundColor: APP_SCREEN_BACKGROUND,
          borderTopColor: '#E5E7EB',
          borderTopWidth: 1,
          height: 64 + insets.bottom,
          paddingBottom: Math.max(insets.bottom, 10),
          paddingTop: 8,
        },
        tabBarLabelStyle: {
          fontSize: 12,
          fontWeight: '500',
        },
      }}
    >
      {/* Home */}
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ color }) => <TabBarIcon name="home" color={color} />,
        }}
      />

      {/* Categories */}
      <Tabs.Screen
        name="categories"
        options={{
          title: 'Categories',
          tabBarIcon: ({ color }) => <TabBarIcon name="th-list" color={color} />,
        }}
      />

      {/* Wishlist */}
      <Tabs.Screen
        name="wishlist"
        options={{
          title: 'Wishlist',
          tabBarIcon: ({ color }) => (
            <View style={{ position: 'relative' }}>
              <TabBarIcon name="heart" color={color} />
              {wishlist.length > 0 && (
                <View style={{
                  position: 'absolute',
                  top: -8,
                  right: -8,
                  backgroundColor: '#EF4444',
                  borderRadius: 10,
                  minWidth: 20,
                  height: 20,
                  justifyContent: 'center',
                  alignItems: 'center',
                }}>
                  <Text style={{ color: 'white', fontSize: 12, fontWeight: 'bold' }}>
                    {wishlist.length}
                  </Text>
                </View>
              )}
            </View>
          ),
        }}
      />

      {/* Cart */}
      <Tabs.Screen
        name="cart"
        options={{
          title: 'Cart',
          tabBarIcon: ({ color }) => (
            <View style={{ position: 'relative' }}>
              <TabBarIcon name="shopping-cart" color={color} />
              {cart.length > 0 && (
                <View style={{
                  position: 'absolute',
                  top: -8,
                  right: -8,
                  backgroundColor: '#EF4444',
                  borderRadius: 10,
                  minWidth: 20,
                  height: 20,
                  justifyContent: 'center',
                  alignItems: 'center',
                }}>
                  <Text style={{ color: 'white', fontSize: 12, fontWeight: 'bold' }}>
                    {cart.length}
                  </Text>
                </View>
              )}
            </View>
          ),
        }}
      />

      {/* Account */}
      <Tabs.Screen
        name="two"
        options={{
          title: 'Account',
          tabBarIcon: ({ color }) => <TabBarIcon name="user" color={color} />,
        }}
      />

      {/* Hidden tabs - these won't show in bottom navigation */}
      <Tabs.Screen
        name="order-details"
        options={{
          href: null, // This hides the tab
        }}
      />
      <Tabs.Screen
        name="orders"
        options={{
          href: null, // This hides the tab
        }}
      />
      <Tabs.Screen
        name="payment"
        options={{
          href: null, // This hides the tab
        }}
      />
      <Tabs.Screen
        name="product-details"
        options={{
          href: null, // This hides the tab
        }}
      />
      <Tabs.Screen
        name="product-list"
        options={{
          href: null, // This hides the tab
        }}
      />
      <Tabs.Screen
        name="rewards"
        options={{
          href: null, // This hides the tab
        }}
      />
    </Tabs>
  );
}
