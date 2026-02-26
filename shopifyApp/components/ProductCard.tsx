import { View, Text, Image, Pressable, TouchableOpacity, Alert } from 'react-native';
import { FontAwesome } from '@expo/vector-icons';
import { useCart } from '../context/CartContext';
import { useWishlist } from '../context/WishlistContext';
import { useAuth } from '../hooks/useAuth';
import { useRouter, usePathname } from 'expo-router';
import { useState, memo } from 'react';
import { logger } from '../utils/logger';
import { resolveVariantId } from '@/utils/variantResolver';

type ProductCardProps = {
    title: string;
    price: string;
    imageUrl: string;
    id: string;
    variantId: string; // ✅ Required for Shopify checkout
    onAdd?: () => void;
    showWishlistButton?: boolean;
    from?: string; // Source screen for navigation tracking
};

function ProductCard({ id, title, price, variantId, imageUrl, onAdd, showWishlistButton = true, from }: ProductCardProps) {
    const { addToCart } = useCart();
    const { addToWishlist, removeFromWishlist, isInWishlist } = useWishlist();
    const { user } = useAuth();
    const router = useRouter();
    const pathname = usePathname();
    const [wishlistLoading, setWishlistLoading] = useState(false);


    const handleAdd = async () => {
        try {
            const resolvedVariantId = await resolveVariantId(id, variantId);
            if (!resolvedVariantId) {
                logger.error('[ProductCard] Unable to resolve variant ID', { id, title, variantId });
                Alert.alert('Product Error', 'This product is missing required information. Please try again later.');
                return;
            }

            addToCart({
                id,
                title,
                price,
                imageUrl,
                quantity: 1,
                variantId: resolvedVariantId,
            });

            if (onAdd) {
                onAdd(); // toast or animation
            }
        } catch (error) {
            logger.error('[ProductCard] Failed to add to cart', error);
            Alert.alert('Error', 'Failed to add item to cart');
        }
    };

    const handleWishlistToggle = async (e: any) => {
        e.stopPropagation();
        if (wishlistLoading) return;

        // No authentication check needed - users can add to wishlist as guests

        // Validate product ID
        if (!id || id.trim() === '') {
            logger.error('Product ID is empty or invalid:', id);
            Alert.alert('Error', 'Product ID is missing. Cannot add to wishlist.');
            return;
        }

        setWishlistLoading(true);
        try {
            if (isInWishlist(id)) {
                await removeFromWishlist(id);
            } else {
                await addToWishlist({
                    productGid: id,
                    title,
                    imageUrl,
                    price,
                });
            }
        } catch (error: any) {
            logger.error('Wishlist error:', error);

            if (error?.message === 'auth_required' || error?.status === 401) {
                Alert.alert(
                    'Sign In Required',
                    'Please sign in to use wishlist',
                    [
                        {
                            text: 'Cancel',
                            style: 'cancel'
                        },
                        {
                            text: 'Sign In',
                            onPress: () => router.push('/login')
                        }
                    ]
                );
            } else if (error?.status === 400) {
                Alert.alert('Invalid Request', error?.details?.error || 'Bad request');
            } else if (error?.status === 500) {
                Alert.alert('Server Error', 'Something went wrong on the server. Please try again.');
            } else {
                Alert.alert('Error', `Failed to update wishlist: ${error?.message || 'Unknown error'}`);
            }
        } finally {
            setWishlistLoading(false);
        }
    };

    const handlePress = () => {
        // Use requestAnimationFrame to make navigation feel instant
        requestAnimationFrame(() => {
            router.push({ pathname: '/(tabs)/product-details', params: { id, from: from || 'home', returnTo: pathname } });
        });
    };

    return (
        <TouchableOpacity
            onPress={handlePress}
            activeOpacity={0.7}
            style={{
                width: 160,
                height: 250,
                backgroundColor: '#f9f9f9', // light gray card
                borderRadius: 12,
                shadowColor: '#000',
                shadowOpacity: 0.1,
                shadowRadius: 4,
                marginRight: 12,
                padding: 8,
                justifyContent: 'space-between',
                borderWidth: 1,
                borderColor: '#e5e5e5',
            }}
            accessibilityLabel={`View ${title}`}
            accessibilityRole="button"
        >
            <Image
                source={{ uri: imageUrl }}
                style={{ width: '100%', height: 120, borderRadius: 8 }}
                accessibilityLabel={`${title} product image`}
            />
            <Text
                numberOfLines={2}
                style={{ fontSize: 14, fontWeight: '500', marginTop: 8, color: '#111' }}
                accessibilityLabel={`Product: ${title}`}
            >
                {title}
            </Text>
            <View
                style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}
            >
                <Text style={{ color: '#111', fontWeight: '600', fontSize: 14 }} accessibilityLabel={`Price: ${price}`}>{price}</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    {showWishlistButton && (
                        <Pressable
                            onPress={handleWishlistToggle}
                            disabled={wishlistLoading}
                            accessibilityLabel={isInWishlist(id) ? 'Remove from wishlist' : 'Add to wishlist'}
                            accessibilityRole="button"
                        >
                            <FontAwesome
                                name={isInWishlist(id) ? "heart" : "heart-o"}
                                size={16}
                                color={isInWishlist(id) ? "#EF4444" : "#111"}
                            />
                        </Pressable>
                    )}
                    <Pressable
                        onPress={(e) => { e.stopPropagation(); handleAdd(); }}
                        accessibilityLabel="Add to cart"
                        accessibilityRole="button"
                    >
                        <FontAwesome name="shopping-cart" size={16} color="#111" />
                    </Pressable>
                </View>
            </View>
        </TouchableOpacity>
    );
}

export default memo(ProductCard);
