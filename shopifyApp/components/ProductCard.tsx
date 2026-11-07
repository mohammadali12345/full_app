import { View, Text, Image, Pressable, TouchableOpacity, Alert } from 'react-native';
import { FontAwesome } from '@expo/vector-icons';
import { useCart } from '../context/CartContext';
import { useWishlist } from '../context/WishlistContext';
import { useAuth } from '../hooks/useAuth';
import { useRouter, usePathname } from 'expo-router';
import { useState, memo } from 'react';
import { logger } from '../utils/logger';
import { resolveVariantId } from '@/utils/variantResolver';
import { decideQuickAdd } from '@/utils/variantPricing';
import { ProductPriceDisplay } from '@/components/ProductPriceDisplay';

type ProductCardProps = {
    title: string;
    price: string;
    compareAtPrice?: string | null;
    priceAmount?: string;
    compareAtPriceAmount?: string | null;
    currencyCode?: string;
    variants?: unknown;
    imageUrl: string;
    id: string;
    variantId: string; // ✅ Required for Shopify checkout
    onAdd?: () => void;
    showWishlistButton?: boolean;
    from?: string; // Source screen for navigation tracking
};

function ProductCard({
    id,
    title,
    price,
    compareAtPrice,
    priceAmount,
    compareAtPriceAmount,
    currencyCode,
    variants,
    variantId,
    imageUrl,
    onAdd,
    showWishlistButton = true,
    from,
}: ProductCardProps) {
    const { addToCart } = useCart();
    const { addToWishlist, removeFromWishlist, isInWishlist } = useWishlist();
    const { user } = useAuth();
    const router = useRouter();
    const pathname = usePathname();
    const [wishlistLoading, setWishlistLoading] = useState(false);


    const handleAdd = async () => {
        try {
            const decision = decideQuickAdd({ id, variantId, variants });
            if (decision.action === 'sold_out') {
                Alert.alert('Sold out', 'This product is currently sold out.');
                return;
            }
            if (decision.action === 'choose') {
                router.push({ pathname: '/(tabs)/product-details', params: { id, from: from || 'home', returnTo: pathname } } as any);
                return;
            }
            const resolvedVariantId = await resolveVariantId(id, decision.variantId ?? variantId, variants as any);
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
                width: 140,
                height: 216,
                backgroundColor: '#f9f9f9',
                borderRadius: 10,
                shadowColor: '#000',
                shadowOpacity: 0.08,
                shadowRadius: 3,
                marginRight: 10,
                padding: 6,
                justifyContent: 'space-between',
                borderWidth: 1,
                borderColor: '#e8e8e8',
            }}
            accessibilityLabel={`View ${title}`}
            accessibilityRole="button"
        >
            <Image
                source={{ uri: imageUrl }}
                style={{ width: '100%', height: 96, borderRadius: 7 }}
                accessibilityLabel={`${title} product image`}
            />
            <Text
                numberOfLines={2}
                style={{ fontSize: 12, fontWeight: '600', marginTop: 6, color: '#111', lineHeight: 16 }}
                accessibilityLabel={`Product: ${title}`}
            >
                {title}
            </Text>
            <View
                style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 2 }}
            >
                <ProductPriceDisplay
                    size="sm"
                    price={price}
                    compareAtPrice={compareAtPrice}
                    priceAmount={priceAmount}
                    compareAtPriceAmount={compareAtPriceAmount}
                    currencyCode={currencyCode}
                    variants={variants}
                />
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    {showWishlistButton && (
                        <Pressable
                            onPress={handleWishlistToggle}
                            disabled={wishlistLoading}
                            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                            accessibilityLabel={isInWishlist(id) ? 'Remove from wishlist' : 'Add to wishlist'}
                            accessibilityRole="button"
                            style={{ padding: 4 }}
                        >
                            <FontAwesome
                                name={isInWishlist(id) ? "heart" : "heart-o"}
                                size={17}
                                color={isInWishlist(id) ? "#EF4444" : "#111"}
                            />
                        </Pressable>
                    )}
                    <Pressable
                        onPress={(e) => { e.stopPropagation(); handleAdd(); }}
                        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                        accessibilityLabel="Add to cart"
                        accessibilityRole="button"
                        style={{ padding: 4 }}
                    >
                        <FontAwesome name="shopping-cart" size={17} color="#111" />
                    </Pressable>
                </View>
            </View>
        </TouchableOpacity>
    );
}

export default memo(ProductCard);
