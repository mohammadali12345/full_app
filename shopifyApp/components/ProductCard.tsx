import { View, Text, Image, Pressable, TouchableOpacity, Alert } from 'react-native';
import { FontAwesome } from '@expo/vector-icons';
import { useCart } from '../context/CartContext';
import { useWishlist } from '../context/WishlistContext';
import { useAuth } from '../hooks/useAuth';
import { useRouter } from 'expo-router';
import { useState, useEffect } from 'react';

type ProductCardProps = {
    title: string;
    price: string;
    imageUrl: string;
    id: string;
    variantId: string; // ✅ Required for Shopify checkout
    onAdd?: () => void;
    showWishlistButton?: boolean;
};
export default function ProductCard({ id, title, price, variantId, imageUrl, onAdd, showWishlistButton = true }: ProductCardProps) {
    const { addToCart } = useCart();
    const { addToWishlist, removeFromWishlist, isInWishlist } = useWishlist();
    const { user } = useAuth();
    const router = useRouter();
    const [wishlistLoading, setWishlistLoading] = useState(false);


    const handleAdd = () => {
        addToCart({
            id,
            title,
            price,
            imageUrl,
            quantity: 1,
            variantId, // ✅ correct one from props
        });

        if (onAdd) {
            onAdd(); // toast or animation
        }
    };

    const handleWishlistToggle = async (e: any) => {
        e.stopPropagation();
        if (wishlistLoading) return;

        console.log('Wishlist toggle clicked for product:', id);
        console.log('Product ID is:', id);
        console.log('Product ID type:', typeof id);
        console.log('Product ID length:', id?.length);

        // No authentication check needed - users can add to wishlist as guests

        // Validate product ID
        if (!id || id.trim() === '') {
            console.error('Product ID is empty or invalid:', id);
            Alert.alert('Error', 'Product ID is missing. Cannot add to wishlist.');
            return;
        }

        setWishlistLoading(true);
        try {
            if (isInWishlist(id)) {
                console.log('Removing from wishlist...');
                await removeFromWishlist(id);
                console.log('Successfully removed from wishlist');
            } else {
                console.log('Adding to wishlist...');
                await addToWishlist({
                    productGid: id,
                    title,
                    imageUrl,
                    price,
                });
                console.log('Successfully added to wishlist');
            }
        } catch (error: any) {
            console.error('Wishlist error:', error);
            console.error('Error details:', JSON.stringify(error, null, 2));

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

    return (
        <TouchableOpacity
            onPress={() => router.push({ pathname: '/(tabs)/product-details', params: { id } })}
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
        >
            <Image source={{ uri: imageUrl }} style={{ width: '100%', height: 120, borderRadius: 8 }} />
            <Text
                numberOfLines={2}
                style={{ fontSize: 14, fontWeight: '500', marginTop: 8, color: '#111' }}
            >
                {title}
            </Text>
            <View
                style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}
            >
                <Text style={{ color: '#111', fontWeight: '600', fontSize: 14 }}>{price}</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    {showWishlistButton && (
                        <Pressable onPress={handleWishlistToggle} disabled={wishlistLoading}>
                            <FontAwesome
                                name={isInWishlist(id) ? "heart" : "heart-o"}
                                size={16}
                                color={isInWishlist(id) ? "#EF4444" : "#111"}
                            />
                        </Pressable>
                    )}
                    <Pressable onPress={(e) => { e.stopPropagation(); handleAdd(); }}>
                        <FontAwesome name="shopping-cart" size={16} color="#111" />
                    </Pressable>
                </View>
            </View>
        </TouchableOpacity>
    );
}
