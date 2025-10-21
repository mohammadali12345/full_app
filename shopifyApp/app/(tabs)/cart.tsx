import React, { useState } from 'react';
import {
    View,
    Text,
    ScrollView,
    Image,
    TouchableOpacity,
    Linking,
    Alert,
} from 'react-native';
import { FontAwesome } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useCart } from '../../context/CartContext';
import { createShopifyCheckout } from '../../api/shopify';
import { useAuth } from '../../hooks/useAuth';
import { isValidShopifyGID, extractNumericId } from '../../utils/shopify';

export default function CartScreen() {
    const router = useRouter();
    const { cart, updateQuantity, removeFromCart } = useCart();
    const { user } = useAuth();
    const [checkoutLoading, setCheckoutLoading] = useState(false);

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

        // Show user info if logged in, but allow guest checkout
        if (user) {
            console.log('👤 User logged in:', user.name || user.email);
        } else {
            console.log('👤 Guest checkout');
        }

        setCheckoutLoading(true);
        try {
            console.log('🛒 Starting checkout with cart:', JSON.stringify(cart, null, 2));

            // Filter out items with invalid variant IDs
            const validCartItems = cart.filter(item => {
                const isValid = isValidShopifyGID(item.variantId);
                if (!isValid) {
                    console.warn(`⚠️ Invalid variant ID for ${item.title}: ${item.variantId}`);
                }
                return isValid;
            });

            if (validCartItems.length === 0) {
                Alert.alert('Error', 'No valid items in cart for checkout');
                return;
            }

            // Method 1: Try using Shopify Storefront API to create checkout
            try {
                const lineItems = validCartItems.map(item => ({
                    variantId: item.variantId,
                    quantity: item.quantity
                }));

                console.log('📦 Line items for checkout:', JSON.stringify(lineItems, null, 2));

                const checkoutUrl = await createShopifyCheckout(lineItems);
                console.log('✅ Shopify checkout URL:', checkoutUrl);

                await Linking.openURL(checkoutUrl);
                return;
            } catch (shopifyError) {
                console.log('⚠️ Shopify API failed, trying direct cart URL method:', shopifyError);
            }

            // Method 2: Try different cart add approaches
            console.log('🔄 Trying to add items to cart...');

            let itemsAdded = false;

            // Try Method 2a: Using cart/add with GET request
            try {
                console.log('🔄 Trying GET method for cart add...');
                for (const item of cart) {
                    if (!item.variantId) continue;
                    const numericId = item.variantId.split('/').pop();
                    console.log(`✅ Adding item: ${item.title} (variant: ${numericId}, qty: ${item.quantity})`);

                    const addUrl = `https://faceshine.me/cart/add?id=${numericId}&quantity=${item.quantity}`;
                    console.log(`🔗 Cart add URL: ${addUrl}`);

                    // Try GET request to add item
                    const addResponse = await fetch(addUrl, {
                        method: 'GET',
                    });

                    console.log(`📊 Add response status: ${addResponse.status}`);

                    if (addResponse.ok) {
                        console.log(`✅ Added ${item.title} to cart (GET method)`);
                        itemsAdded = true;
                    } else {
                        console.log(`⚠️ Failed to add ${item.title} to cart (GET method)`);
                    }
                }
            } catch (error) {
                console.log('⚠️ GET cart add failed:', error);
            }

            // Try Method 2b: Using cart/add.js with POST and FormData
            if (!itemsAdded) {
                try {
                    console.log('🔄 Trying POST method for cart add...');
                    for (const item of cart) {
                        if (!item.variantId) continue;
                        const numericId = item.variantId.split('/').pop();

                        const addUrl = `https://faceshine.me/cart/add.js`;
                        const formData = new FormData();
                        formData.append('id', numericId);
                        formData.append('quantity', item.quantity.toString());

                        const addResponse = await fetch(addUrl, {
                            method: 'POST',
                            body: formData,
                        });

                        console.log(`📊 Add response status: ${addResponse.status}`);

                        if (addResponse.ok) {
                            console.log(`✅ Added ${item.title} to cart (POST method)`);
                            itemsAdded = true;
                        } else {
                            console.log(`⚠️ Failed to add ${item.title} to cart (POST method)`);
                        }
                    }
                } catch (error) {
                    console.log('⚠️ POST cart add failed:', error);
                }
            }

            // Only go to checkout if items were successfully added
            if (itemsAdded) {
                console.log('✅ Items added to cart, going to checkout');
                await Linking.openURL('https://faceshine.me/checkout');
                return;
            } else {
                console.log('❌ Failed to add items to cart, opening store homepage');
                await Linking.openURL('https://faceshine.me');
                return;
            }


            // Method 3: Direct checkout page
            try {
                const directCheckoutUrl = 'https://faceshine.me/checkout';
                console.log('🔗 Trying direct checkout:', directCheckoutUrl);
                await Linking.openURL(directCheckoutUrl);
                console.log('✅ Successfully opened direct checkout');
                return;
            } catch (error) {
                console.log('⚠️ Direct checkout failed:', error);
            }

            // Method 4: Cart page as fallback
            try {
                const cartPageUrl = 'https://faceshine.me/cart';
                console.log('🔗 Trying cart page:', cartPageUrl);
                await Linking.openURL(cartPageUrl);
                console.log('✅ Successfully opened cart page');
                return;
            } catch (error) {
                console.log('⚠️ Cart page failed:', error);
            }

            // Method 5: Store homepage as final fallback
            console.log('🔄 All checkout methods failed, opening store homepage');
            await Linking.openURL('https://faceshine.me');

        } catch (err) {
            console.error('❌ Checkout error:', err);
            Alert.alert('Error', 'Failed to open checkout. Please try again.');
        } finally {
            setCheckoutLoading(false);
        }
    };

    return (
        <View className="flex-1 bg-white">
            {/* Header */}
            <View className="flex-row items-center justify-between px-4 pt-12 pb-4">
                <TouchableOpacity onPress={() => router.back()}>
                    <FontAwesome name="arrow-left" size={20} color="#000" />
                </TouchableOpacity>
                <Text className="text-xl font-bold text-black">Cart Items</Text>
                <TouchableOpacity onPress={() => router.back()}>
                    <FontAwesome name="times" size={20} color="#000" />
                </TouchableOpacity>
            </View>

            <ScrollView className="flex-1 px-4 mb-24">
                {/* Cart Items */}
                {cart.length === 0 ? (
                    <View className="items-center py-20">
                        <FontAwesome name="shopping-cart" size={64} color="#D1D5DB" />
                        <Text className="text-xl font-semibold text-gray-500 mt-4 mb-2">
                            Your cart is empty
                        </Text>
                        <Text className="text-gray-400 text-center mb-6">
                            Start shopping to add items to your cart
                        </Text>
                        <TouchableOpacity
                            onPress={() => router.push('/(tabs)/categories')}
                            className="bg-black px-6 py-3 rounded-full"
                        >
                            <Text className="text-white font-semibold">Start Shopping</Text>
                        </TouchableOpacity>
                    </View>
                ) : (
                    cart.map((item) => (
                        <View key={item.id} className="bg-white rounded-2xl p-4 mb-4 shadow-sm border border-gray-100">
                            {/* Remove button - positioned absolutely */}
                            <TouchableOpacity
                                onPress={() => removeFromCart(item.id)}
                                className="absolute top-3 right-3 w-8 h-8 bg-gray-100 rounded-full items-center justify-center z-10"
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
                                    >
                                        <Text className="text-lg font-semibold text-gray-600">-</Text>
                                    </TouchableOpacity>
                                    <Text className="mx-4 text-base font-medium">{item.quantity}</Text>
                                    <TouchableOpacity
                                        onPress={() => updateQuantity(item.id, 1)}
                                        className="w-8 h-8 items-center justify-center"
                                    >
                                        <Text className="text-lg font-semibold text-gray-600">+</Text>
                                    </TouchableOpacity>
                                </View>

                                <Text className="text-lg font-bold text-black">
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
                    >
                        <Text className="text-center text-white font-bold text-lg">
                            {checkoutLoading ? 'PROCESSING...' : 'PROCEED TO CHECKOUT'}
                        </Text>
                    </TouchableOpacity>

                    <Text className="text-center text-gray-500 text-sm mt-2">
                        You'll be redirected to Shopify to complete your order
                    </Text>
                </View>
            )}
        </View>
    );
}