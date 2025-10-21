import React from 'react';
import { TouchableOpacity, Text, Linking, StyleSheet, Alert } from 'react-native';
import { useCart } from '../context/CartContext';

const CheckoutButton: React.FC = () => {
    const { cart } = useCart();

    // ✅ Build dynamic Shopify cart URL
    const generateCartUrl = () => {
        if (cart.length === 0) {
            return null;
        }

        const baseUrl = 'https://faceshine.me/cart';

        const cartParams = cart
            .map(item => {
                const variantId = item.variantId?.split('/').pop(); // get numeric ID
                return `${variantId}:${item.quantity}`;
            })
            .join(',');

        return `${baseUrl}/${cartParams}`;
    };

    const handleCheckout = () => {
        if (cart.length === 0) {
            Alert.alert('Cart is empty');
            return;
        }

        console.log('🛒 CART CONTENT:', JSON.stringify(cart, null, 2));

        const cartParams = cart
            .map((item) => {
                if (!item.variantId) {
                    console.error(`❌ Missing variantId for item: ${item.title}`);
                    return null;
                }
                const numericId = item.variantId.split('/').pop();
                console.log(`✅ Using variant: ${numericId} (from ${item.variantId})`);
                return `${numericId}:${item.quantity}`;
            })
            .filter(Boolean) // Remove nulls
            .join(',');

        const checkoutUrl = `https://faceshine.me/cart/${cartParams}`;

        console.log('🔗 Final checkout URL:', checkoutUrl);

        Linking.openURL(checkoutUrl).catch((err) => {
            console.error('❌ Failed to open checkout URL:', err);
            Alert.alert('Error', 'Unable to open checkout page.');
        });
    };
    return (
        <TouchableOpacity style={styles.button} onPress={handleCheckout}>
            <Text style={styles.text}>Checkout</Text>
        </TouchableOpacity>
    );
};

const styles = StyleSheet.create({
    button: {
        backgroundColor: '#44C662',
        padding: 15,
        borderRadius: 10,
        marginVertical: 12,
        alignItems: 'center',
    },
    text: {
        color: '#fff',
        fontSize: 16,
        fontWeight: '600',
    },
});

export default CheckoutButton;
