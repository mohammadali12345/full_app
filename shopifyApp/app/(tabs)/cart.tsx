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
    StyleSheet,
    Platform,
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
import { HeaderBackButton } from '@/components/HeaderBackButton';
import { APP_SCREEN_BACKGROUND } from '@/constants/appTheme';
import { formatMoney, formatMoneyFromString, parseMoneyAmount } from '@/utils/money';

const THUMB = 80;
const PAD = 16;

const cs = StyleSheet.create({
    root: { flex: 1, backgroundColor: APP_SCREEN_BACKGROUND },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: PAD,
        paddingTop: 48,
        paddingBottom: 16,
    },
    headerTitle: { fontSize: 20, fontWeight: '800', color: '#111' },
    scroll: { flex: 1, paddingHorizontal: PAD },
    card: {
        backgroundColor: '#fff',
        borderRadius: 16,
        padding: PAD,
        marginBottom: 16,
        borderWidth: 1,
        borderColor: '#F3F4F6',
        position: 'relative',
        ...Platform.select({
            ios: {
                shadowColor: '#000',
                shadowOffset: { width: 0, height: 1 },
                shadowOpacity: 0.06,
                shadowRadius: 4,
            },
            android: { elevation: 2 },
        }),
    },
    removeBtn: {
        position: 'absolute',
        top: 12,
        right: 12,
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: '#F3F4F6',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 10,
    },
    row: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 14, paddingRight: 36 },
    info: { flex: 1, minWidth: 0 },
    title: { fontSize: 17, fontWeight: '700', color: '#111', marginBottom: 8 },
    priceEach: { fontSize: 16, fontWeight: '600', color: '#4B5563' },
    qtyRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    qtyBox: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#F3F4F6',
        borderRadius: 999,
        paddingHorizontal: 16,
        paddingVertical: 8,
    },
    qtyBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
    qtyBtnText: { fontSize: 20, fontWeight: '700', color: '#4B5563' },
    qtyVal: { marginHorizontal: 16, fontSize: 16, fontWeight: '600', color: '#111' },
    lineTotal: { fontSize: 18, fontWeight: '800', color: '#111' },
    footer: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        backgroundColor: '#fff',
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: '#E5E7EB',
        paddingHorizontal: PAD,
        paddingTop: 14,
        paddingBottom: 28,
    },
    totalRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
    totalLabel: { fontSize: 17, fontWeight: '700', color: '#111' },
    totalAmt: { fontSize: 22, fontWeight: '800', color: '#111' },
    checkout: {
        backgroundColor: '#111',
        borderRadius: 16,
        paddingVertical: 16,
        alignItems: 'center',
    },
    checkoutDisabled: { backgroundColor: '#9CA3AF' },
    checkoutText: { color: '#fff', fontWeight: '800', fontSize: 17 },
    secureNote: { textAlign: 'center', color: '#9CA3AF', fontSize: 13, marginTop: 10 },
});

export default function CartScreen() {
    const router = useRouter();
    const { cart, updateQuantity, removeFromCart, clearCart } = useCart();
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
            clearCart();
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
                        onPress: () => router.push('/'),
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
                    <HeaderBackButton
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
                    />
                    <Text style={{ flex: 1, textAlign: 'center', fontSize: 18, fontWeight: '600', color: '#000' }}>
                        Secure Checkout
                    </Text>
                    <View style={{ width: 44 }} />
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
        <View style={cs.root}>
            <View style={cs.header}>
                <HeaderBackButton
                    onPress={() => {
                        if (router.canGoBack()) {
                            router.back();
                        }
                    }}
                />
                <Text style={cs.headerTitle}>Cart Items</Text>
                <View style={{ minWidth: 64, minHeight: 64 }} />
            </View>

            <ScrollView
                style={cs.scroll}
                contentContainerStyle={{ paddingBottom: 200 }}
                showsVerticalScrollIndicator
            >
                {cart.length === 0 ? (
                    <EmptyCart onShop={() => router.push('/(tabs)/categories')} />
                ) : (
                    cart.map((item) => (
                        <View key={item.variantId} style={cs.card}>
                            <TouchableOpacity
                                onPress={() => removeFromCart(item.variantId)}
                                style={cs.removeBtn}
                                accessibilityLabel={`Remove ${item.title} from cart`}
                                accessibilityRole="button"
                            >
                                <FontAwesome name="times" size={14} color="#6B7280" />
                            </TouchableOpacity>
                            <View style={cs.row}>
                                <Image
                                    source={{ uri: item.imageUrl || 'https://via.placeholder.com/150' }}
                                    style={{
                                        width: THUMB,
                                        height: THUMB,
                                        borderRadius: 12,
                                        marginRight: 16,
                                    }}
                                    resizeMode="cover"
                                    accessibilityLabel={`${item.title} product image`}
                                />
                                <View style={cs.info}>
                                    <Text style={cs.title} numberOfLines={2}>
                                        {item.title}
                                    </Text>
                                    <Text style={cs.priceEach}>
                                        {formatMoneyFromString(item.price)} each
                                    </Text>
                                </View>
                            </View>

                            <View style={cs.qtyRow}>
                                <View style={cs.qtyBox}>
                                    <TouchableOpacity
                                        onPress={() => updateQuantity(item.variantId, -1)}
                                        style={cs.qtyBtn}
                                        accessibilityLabel="Decrease quantity"
                                        accessibilityRole="button"
                                    >
                                        <Text style={cs.qtyBtnText}>-</Text>
                                    </TouchableOpacity>
                                    <Text style={cs.qtyVal} accessibilityLabel={`Quantity: ${item.quantity}`}>
                                        {item.quantity}
                                    </Text>
                                    <TouchableOpacity
                                        onPress={() => updateQuantity(item.variantId, 1)}
                                        style={cs.qtyBtn}
                                        accessibilityLabel="Increase quantity"
                                        accessibilityRole="button"
                                    >
                                        <Text style={cs.qtyBtnText}>+</Text>
                                    </TouchableOpacity>
                                </View>

                                <Text
                                    style={cs.lineTotal}
                                    accessibilityLabel={`Line total: ${formatMoney(parseMoneyAmount(item.price) * item.quantity)}`}
                                >
                                    {formatMoney(parseMoneyAmount(item.price) * item.quantity)}
                                </Text>
                            </View>
                        </View>
                    ))
                )}
            </ScrollView>

            {cart.length > 0 && (
                <View style={cs.footer}>
                    <View style={cs.totalRow}>
                        <Text style={cs.totalLabel}>Total:</Text>
                        <Text style={cs.totalAmt}>{formatMoney(totalPrice)}</Text>
                    </View>

                    <TouchableOpacity
                        onPress={handleCheckout}
                        disabled={checkoutLoading}
                        style={[cs.checkout, checkoutLoading && cs.checkoutDisabled]}
                        accessibilityLabel={checkoutLoading ? 'Processing checkout' : 'Proceed to checkout'}
                        accessibilityRole="button"
                        accessibilityState={{ disabled: checkoutLoading }}
                    >
                        <Text style={cs.checkoutText}>
                            {checkoutLoading ? 'PROCESSING...' : 'PROCEED TO CHECKOUT'}
                        </Text>
                    </TouchableOpacity>

                    <Text style={cs.secureNote}>
                        Secure checkout powered by Shopify
                    </Text>
                </View>
            )}
            {renderCheckoutModal()}
        </View>
    );
}