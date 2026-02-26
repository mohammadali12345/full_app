import React, { useState } from 'react';
import {
    View,
    Text,
    ScrollView,
    Image,
    TouchableOpacity,
    Linking,
    Alert,
    Modal,
    ActivityIndicator,
} from 'react-native';
import { FontAwesome } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useCart } from '../../context/CartContext';
import { createShopifyCheckout } from '../../api/shopify';
import { useAuth } from '../../hooks/useAuth';
import { isValidShopifyGID } from '../../utils/shopify';
import { EmptyCart } from '../../components/EmptyStates';
import { WebView } from 'react-native-webview';
import { logger } from '@/utils/logger';

export default function CartScreen() {
    const router = useRouter();
    const { cart, updateQuantity, removeFromCart } = useCart();
    const { user } = useAuth();
    const [checkoutLoading, setCheckoutLoading] = useState(false);
    const [checkoutUrl, setCheckoutUrl] = useState<string | null>(null);
    const [webviewLoading, setWebviewLoading] = useState(false);

    const totalPrice = cart.reduce(
        (total, item) =>
            total + parseFloat(item.price.replace('$', '')) * item.quantity,
        0
    );

    const handleCheckout = async () => {
        if (cart.length === 0) {
            Alert.alert('Cart is empty', 'Add some items to your cart first');
            return;
        }

        setCheckoutLoading(true);
        try {
            // Filter out items with invalid variant IDs
            const validCartItems = cart.filter(item => {
                // Check if variantId exists and is a valid Shopify GID
                if (!item.variantId || item.variantId === '0' || item.variantId === 'null' || item.variantId === 'undefined') {
                    logger.warn(`Invalid variant ID for ${item.title}: ${item.variantId}`);
                    return false;
                }

                const isValid = isValidShopifyGID(item.variantId);
                if (!isValid) {
                    logger.warn(`Invalid variant ID format for ${item.title}: ${item.variantId}`);
                }
                return isValid;
            });

            if (validCartItems.length === 0) {
                Alert.alert(
                    'Cannot Checkout',
                    'Some items in your cart have invalid product information. Please remove them and try again.',
                    [{ text: 'OK' }]
                );
                setCheckoutLoading(false);
                return;
            }

            // Warn if some items were filtered out
            if (validCartItems.length < cart.length) {
                const removedCount = cart.length - validCartItems.length;
                Alert.alert(
                    'Some Items Removed',
                    `${removedCount} item(s) could not be checked out due to missing product information. Only valid items will be processed.`,
                    [{ text: 'Continue', onPress: () => { } }]
                );
            }

            const lineItems = validCartItems
                .map(item => {
                    // Double-check variant ID is valid before sending
                    if (!item.variantId ||
                        item.variantId === '0' ||
                        item.variantId === 'null' ||
                        item.variantId === 'undefined' ||
                        !isValidShopifyGID(item.variantId)) {
                        logger.error(`[Checkout] Invalid variant ID in validCartItems: ${item.variantId} for ${item.title}`);
                        return null;
                    }
                    return {
                        variantId: item.variantId,
                        quantity: item.quantity
                    };
                })
                .filter(Boolean) as Array<{ variantId: string; quantity: number }>;

            if (lineItems.length === 0) {
                Alert.alert('Error', 'No valid items to checkout. Please check your cart.');
                setCheckoutLoading(false);
                return;
            }

            // Pass user email if logged in, so webhook can match order to user even if different email used in checkout
            const userEmail = user?.email || null;
            const url = await createShopifyCheckout(lineItems, userEmail);
            setCheckoutUrl(url);
        } catch (err: any) {
            logger.error('Checkout error:', err);

            // Check for specific error types
            const errorMessage = err?.message || String(err);
            const isPermissionError = errorMessage.includes('permission') ||
                errorMessage.includes('unauthenticated_write_checkouts') ||
                errorMessage.includes('Access denied');

            if (isPermissionError) {
                Alert.alert(
                    'Checkout Configuration Error',
                    'Checkout is not properly configured. Please contact support.',
                    [{ text: 'OK' }]
                );
            } else {
                Alert.alert(
                    'Checkout unavailable',
                    err?.message || 'We could not launch the in-app checkout. Would you like to continue in your browser?',
                    [
                        {
                            text: 'Cancel',
                            style: 'cancel',
                        },
                        {
                            text: 'Open Browser',
                            onPress: () => {
                                if (cart.length) {
                                    const fallbackUrl = 'https://faceshine.me/cart';
                                    Linking.openURL(fallbackUrl).catch(() =>
                                        Alert.alert('Error', 'Unable to open browser.')
                                    );
                                }
                            },
                        },
                    ]
                );
            }
        } finally {
            setCheckoutLoading(false);
        }
    };

    const handleWebviewNavigation = (navState: any) => {
        const currentUrl = navState?.url ?? '';
        if (!currentUrl) return;

        // Handle successful checkout completion
        if (currentUrl.includes('/checkout/thank_you') ||
            currentUrl.includes('/thank_you') ||
            currentUrl.includes('order_confirmation')) {
            setCheckoutUrl(null);
            // Clear cart after successful checkout
            cart.forEach(item => removeFromCart(item.id));
            Alert.alert(
                'Order Placed! 🎉',
                'Thank you for your purchase. Your order has been confirmed.',
                [
                    {
                        text: 'View Orders',
                        onPress: () => router.push('/(tabs)/two'), // Navigate to profile/orders
                    },
                    {
                        text: 'Continue Shopping',
                        style: 'cancel',
                        onPress: () => router.push('/(tabs)/'),
                    }
                ]
            );
        }
    };

    const renderCheckoutModal = () => (
        <Modal
            visible={!!checkoutUrl}
            animationType="slide"
            onRequestClose={() => {
                Alert.alert(
                    'Cancel Checkout?',
                    'Are you sure you want to close checkout? Your cart will be saved.',
                    [
                        { text: 'Continue Shopping', style: 'cancel', onPress: () => setCheckoutUrl(null) },
                        { text: 'Stay in Checkout', style: 'default' }
                    ]
                );
            }}
            presentationStyle="fullScreen"
        >
            <View style={{ flex: 1, backgroundColor: '#fff' }}>
                <View
                    style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        paddingTop: 50,
                        paddingHorizontal: 16,
                        paddingBottom: 12,
                        backgroundColor: '#fff',
                        borderBottomWidth: 1,
                        borderBottomColor: '#eee',
                        shadowColor: '#000',
                        shadowOffset: { width: 0, height: 2 },
                        shadowOpacity: 0.1,
                        shadowRadius: 4,
                        elevation: 3,
                    }}
                >
                    <TouchableOpacity
                        onPress={() => {
                            Alert.alert(
                                'Cancel Checkout?',
                                'Your cart will be saved. You can continue later.',
                                [
                                    { text: 'Stay', style: 'cancel' },
                                    { text: 'Cancel', style: 'destructive', onPress: () => setCheckoutUrl(null) }
                                ]
                            );
                        }}
                        style={{ padding: 8 }}
                    >
                        <FontAwesome name="arrow-left" size={28} color="#000" />
                    </TouchableOpacity>
                    <Text style={{ flex: 1, textAlign: 'center', fontSize: 18, fontWeight: '600', color: '#000' }}>
                        Secure Checkout
                    </Text>
                    <View style={{ width: 28 }} />
                </View>

                {checkoutUrl ? (
                    <WebView
                        source={{ uri: checkoutUrl }}
                        onLoadStart={() => setWebviewLoading(true)}
                        onLoadEnd={() => setWebviewLoading(false)}
                        onNavigationStateChange={handleWebviewNavigation}
                        startInLoadingState
                        style={{ flex: 1, backgroundColor: '#fff' }}
                        renderLoading={() => (
                            <View style={{
                                flex: 1,
                                justifyContent: 'center',
                                alignItems: 'center',
                                backgroundColor: '#fff'
                            }}>
                                <ActivityIndicator size="large" color="#000" />
                                <Text style={{ marginTop: 12, color: '#666', fontSize: 14 }}>
                                    Loading secure checkout...
                                </Text>
                            </View>
                        )}
                        showsVerticalScrollIndicator={false}
                        showsHorizontalScrollIndicator={false}
                        onError={event => {
                            logger.error('WebView error', event.nativeEvent);
                            Alert.alert(
                                'Connection issue',
                                'We could not keep the checkout open in the app. Opening in your browser.',
                                [
                                    {
                                        text: 'OK',
                                        onPress: () => {
                                            setCheckoutUrl(null);
                                            const fallback = event.nativeEvent?.url || checkoutUrl;
                                            if (fallback) {
                                                Linking.openURL(fallback).catch(() =>
                                                    Alert.alert('Error', 'Unable to open browser.')
                                                );
                                            }
                                        },
                                    },
                                ]
                            );
                        }}
                    />
                ) : null}

                {webviewLoading ? (
                    <View
                        style={{
                            position: 'absolute',
                            top: 90,
                            left: 0,
                            right: 0,
                            paddingVertical: 8,
                            backgroundColor: '#fff',
                            alignItems: 'center',
                        }}
                    >
                        <ActivityIndicator size="small" color="#000" />
                    </View>
                ) : null}
            </View>
        </Modal>
    );

    return (
        <View className="flex-1 bg-white">
            {/* Header */}
            <View className="flex-row items-center justify-between px-4 pt-12 pb-4">
                <TouchableOpacity
                    onPress={() => {
                        // Use requestAnimationFrame for instant response
                        requestAnimationFrame(() => {
                            if (router.canGoBack()) {
                                router.back();
                            } else {
                                router.push('/(tabs)/');
                            }
                        });
                    }}
                    activeOpacity={0.3}
                >
                    <FontAwesome name="arrow-left" size={28} color="#000" />
                </TouchableOpacity>
                <Text className="text-xl font-bold text-black">Cart Items</Text>
                <TouchableOpacity
                    onPress={() => {
                        // Use requestAnimationFrame for instant response
                        requestAnimationFrame(() => {
                            if (router.canGoBack()) {
                                router.back();
                            } else {
                                router.push('/(tabs)/');
                            }
                        });
                    }}
                    activeOpacity={0.3}
                >
                    <FontAwesome name="times" size={28} color="#000" />
                </TouchableOpacity>
            </View>

            <ScrollView
                className="flex-1 px-4"
                contentContainerStyle={{ paddingBottom: 200 }}
                showsVerticalScrollIndicator={true}
            >
                {/* Cart Items */}
                {cart.length === 0 ? (
                    <EmptyCart onShop={() => router.push('/(tabs)/categories')} />
                ) : (
                    cart.map((item) => (
                        <View key={item.id} className="bg-white rounded-2xl p-4 mb-4 shadow-sm border border-gray-100">
                            {/* Remove button - positioned absolutely */}
                            <TouchableOpacity
                                onPress={() => removeFromCart(item.id)}
                                className="absolute top-3 right-3 w-8 h-8 bg-gray-100 rounded-full items-center justify-center z-10"
                                accessibilityLabel={`Remove ${item.title} from cart`}
                                accessibilityRole="button"
                            >
                                <FontAwesome name="times" size={14} color="#6B7280" />
                            </TouchableOpacity>
                            {/* Product Header with Image */}
                            <View className="flex-row items-start mb-3">
                                {/* Product Image */}
                                <Image
                                    source={{ uri: item.imageUrl || 'https://via.placeholder.com/150' }}
                                    className="w-20 h-20 rounded-xl mr-4"
                                    resizeMode="cover"
                                    accessibilityLabel={`${item.title} product image`}
                                />

                                {/* Product Info */}
                                <View className="flex-1 pr-8">
                                    <Text className="text-lg font-semibold text-black mb-2" numberOfLines={2}>
                                        {item.title}
                                    </Text>

                                    {/* Price per item */}
                                    <Text className="text-base font-medium text-gray-600">
                                        {item.price} each
                                    </Text>
                                </View>
                            </View>

                            {/* Quantity Selector and Total */}
                            <View className="flex-row items-center justify-between">
                                <View className="flex-row items-center bg-gray-100 rounded-full px-4 py-2">
                                    <TouchableOpacity
                                        onPress={() => updateQuantity(item.id, -1)}
                                        className="w-8 h-8 items-center justify-center"
                                        accessibilityLabel="Decrease quantity"
                                        accessibilityRole="button"
                                    >
                                        <Text className="text-lg font-semibold text-gray-600">-</Text>
                                    </TouchableOpacity>
                                    <Text className="mx-4 text-base font-medium" accessibilityLabel={`Quantity: ${item.quantity}`}>{item.quantity}</Text>
                                    <TouchableOpacity
                                        onPress={() => updateQuantity(item.id, 1)}
                                        className="w-8 h-8 items-center justify-center"
                                        accessibilityLabel="Increase quantity"
                                        accessibilityRole="button"
                                    >
                                        <Text className="text-lg font-semibold text-gray-600">+</Text>
                                    </TouchableOpacity>
                                </View>

                                <Text className="text-lg font-bold text-black" accessibilityLabel={`Total: $${(parseFloat(item.price.replace('$', '')) * item.quantity).toFixed(2)}`}>
                                    ${(parseFloat(item.price.replace('$', '')) * item.quantity).toFixed(2)}
                                </Text>
                            </View>
                        </View>
                    ))
                )}
            </ScrollView>

            {/* Footer: Total + Checkout */}
            {cart.length > 0 && (
                <View className="absolute bottom-0 left-0 right-0 bg-white border-t border-gray-200 px-4 py-4">
                    <View className="flex-row items-center justify-between mb-4">
                        <Text className="text-lg font-semibold text-black">Total:</Text>
                        <Text className="text-xl font-bold text-black">${totalPrice.toFixed(2)}</Text>
                    </View>

                    <TouchableOpacity
                        onPress={handleCheckout}
                        disabled={checkoutLoading}
                        className={`rounded-2xl py-4 ${checkoutLoading ? 'bg-gray-400' : 'bg-black'}`}
                        accessibilityLabel={checkoutLoading ? 'Processing checkout' : 'Proceed to checkout'}
                        accessibilityRole="button"
                        accessibilityState={{ disabled: checkoutLoading }}
                    >
                        <Text className="text-center text-white font-bold text-lg">
                            {checkoutLoading ? 'PROCESSING...' : 'PROCEED TO CHECKOUT'}
                        </Text>
                    </TouchableOpacity>

                    <Text className="text-center text-gray-500 text-sm mt-2">
                        Secure checkout powered by Shopify
                    </Text>
                </View>
            )}
            {renderCheckoutModal()}
        </View>
    );
}