import { View, Text, ScrollView, Image, TouchableOpacity, ActivityIndicator, Dimensions } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { fetchProductById, fetchProducts } from '../../api/shopify';
import { useCart } from '../../context/CartContext';
import { useWishlist } from '../../context/WishlistContext';
import { addRecentlyViewed } from '../../hooks/useRecentlyViewed';
import ToastMessage from '../../components/ToastMessage';
import { FontAwesome } from '@expo/vector-icons';

export default function ProductDetailsScreen() {
    const router = useRouter();
    const { id } = useLocalSearchParams();
    const { addToCart } = useCart();
    const { addToWishlist, removeFromWishlist, isInWishlist } = useWishlist();

    const [product, setProduct] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [related, setRelated] = useState<any[]>([]);
    const [quantity, setQuantity] = useState(1);
    const [showFullDesc, setShowFullDesc] = useState(false);
    const [toastVisible, setToastVisible] = useState(false);
    const [toastMessage, setToastMessage] = useState('');
    const [selectedVariant, setSelectedVariant] = useState(0);

    // Toast notification function
    const triggerToast = (message: string) => {
        setToastMessage(message);
        setToastVisible(false);
        setTimeout(() => setToastVisible(true), 50);
    };

    // console.log('Product Type:', product.productType);
    // console.log('Tags:', product.tags);






    useEffect(() => {
        if (id) {
            fetchProductById(id as string)
                .then((res) => {
                    const fetchedProduct = res.data.product;
                    setProduct(fetchedProduct);

                    const img = fetchedProduct.images?.edges?.[0]?.node?.url || 'https://via.placeholder.com/300';
                    const prc = fetchedProduct.variants?.edges?.[0]?.node?.price?.amount || '0.00';

                    addRecentlyViewed({
                        id: fetchedProduct.id,
                        title: fetchedProduct.title,
                        imageUrl: img,
                        price: prc,
                    });
                })
                .catch((error) => console.error('Error fetching product:', error))
                .finally(() => setLoading(false));
        }
    }, [id]);

    useEffect(() => {
        if (product) {
            fetchProducts()
                .then((res) => {
                    const all = res.data?.products?.edges?.map((edge: any) => edge.node) || [];

                    const keyword = product.title.split(' ')[0]?.toLowerCase(); // first word of title

                    const filtered = all.filter((item: any) =>
                        item.id !== product.id &&
                        item.title.toLowerCase().includes(keyword)
                    );

                    // Fallback: If none match, just show random
                    const finalList = filtered.length > 0
                        ? filtered.slice(0, 5)
                        : all.filter((item: any) => item.id !== product.id).slice(0, 5);

                    setRelated(finalList);
                })
                .catch((err) => console.log('Related products error:', err));
        }
    }, [product]);
    if (loading) {
        return (
            <View className="flex-1 justify-center items-center">
                <ActivityIndicator size="large" color="#000" />
            </View>
        );
    }

    if (!product) {
        return (
            <View className="flex-1 justify-center items-center">
                <Text>No Product Found</Text>
            </View>
        );
    }

    const image = product.images?.edges?.[0]?.node?.url || 'https://via.placeholder.com/300';
    const price = parseFloat(product.variants?.edges?.[0]?.node?.price?.amount || '0.00');
    const currency = product.variants?.edges?.[0]?.node?.price?.currencyCode || 'USD';
    const variantId = product.variants?.edges?.[0]?.node?.id || product.id || 'fallback-id';

    const screenHeight = Dimensions.get('window').height;
    const variants = product.variants?.edges || [];
    const productTags = product.tags || [];

    // Create variant options from tags and variants
    const variantOptions = [
        ...productTags.slice(0, 3).map((tag: string) => ({ name: tag, type: 'tag' })),
        ...variants.slice(0, 2).map((variant: any) => ({ name: variant.node.title, type: 'variant' }))
    ];

    return (
        <View style={{ flex: 1, backgroundColor: '#f5f5f5' }}>
            {/* Toast stays fixed on top */}
            <ToastMessage visible={toastVisible} message={toastMessage} />

            {/* Main Content Card */}
            <View style={{
                flex: 1,
                backgroundColor: 'white',
                borderTopLeftRadius: 20,
                borderTopRightRadius: 20,
                marginTop: 50,
                paddingTop: 20
            }}>
                <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false}>
                    {/* Header with close button */}
                    <View style={{
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        paddingHorizontal: 20,
                        marginBottom: 20
                    }}>
                        <TouchableOpacity onPress={async () => {
                            try {
                                if (isInWishlist(product.id)) {
                                    await removeFromWishlist(product.id);
                                    triggerToast('Removed from Wishlist');
                                } else {
                                    await addToWishlist({
                                        productGid: product.id,
                                        title: product.title,
                                        price: `$${price.toFixed(2)}`,
                                        imageUrl: image,
                                    });
                                    triggerToast('Added to Wishlist');
                                }
                            } catch (error: any) {
                                if (error?.message === 'auth_required') {
                                    triggerToast('Please sign in to use wishlist');
                                    router.push('/login');
                                    return;
                                }
                                console.error('Wishlist error:', error);
                                triggerToast('Failed to update wishlist');
                            }
                        }}>
                            <FontAwesome
                                name={isInWishlist(product.id) ? "heart" : "heart-o"}
                                size={20}
                                color={isInWishlist(product.id) ? "#ef4444" : "#666"}
                            />
                        </TouchableOpacity>
                        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                            <TouchableOpacity style={{ marginRight: 15 }}>
                                <FontAwesome name="share" size={18} color="#666" />
                            </TouchableOpacity>
                            <TouchableOpacity onPress={() => router.back()}>
                                <FontAwesome name="times" size={20} color="#666" />
                            </TouchableOpacity>
                        </View>
                    </View>

                    {/* Product Images */}
                    <View style={{ alignItems: 'center', marginBottom: 20 }}>
                        <Image
                            source={{ uri: image }}
                            style={{
                                width: 200,
                                height: 200,
                                borderRadius: 15,
                                backgroundColor: '#f9f9f9'
                            }}
                            resizeMode="contain"
                        />
                    </View>

                    {/* Product Title */}
                    <View style={{ paddingHorizontal: 20, marginBottom: 15 }}>
                        <Text style={{
                            fontSize: 20,
                            fontWeight: 'bold',
                            color: '#000',
                            marginBottom: 5
                        }}>
                            {product.title}
                        </Text>
                        <Text style={{ fontSize: 14, color: '#666', marginBottom: 8 }}>
                            Brand: {product.vendor || 'Unknown'}
                        </Text>

                        {/* Price */}
                        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                            <Text style={{
                                fontSize: 18,
                                fontWeight: 'bold',
                                color: '#000',
                                marginRight: 8
                            }}>
                                ${price.toFixed(2)}
                            </Text>
                            {price > 10 && (
                                <>
                                    <Text style={{
                                        fontSize: 14,
                                        color: '#999',
                                        textDecorationLine: 'line-through',
                                        marginRight: 8
                                    }}>
                                        ${(price * 1.2).toFixed(2)}
                                    </Text>
                                    <View style={{
                                        backgroundColor: '#e8f5e8',
                                        paddingHorizontal: 8,
                                        paddingVertical: 2,
                                        borderRadius: 4
                                    }}>
                                        <Text style={{ fontSize: 12, color: '#4caf50' }}>
                                            15% OFF
                                        </Text>
                                    </View>
                                </>
                            )}
                        </View>
                    </View>

                    {/* Product Options */}
                    {variantOptions.length > 0 && (
                        <View style={{ paddingHorizontal: 20, marginBottom: 20 }}>
                            <Text style={{
                                fontSize: 16,
                                fontWeight: 'bold',
                                color: '#000',
                                marginBottom: 10
                            }}>
                                {variantOptions[0].type === 'tag' ? 'Options:' : 'Variants:'}
                            </Text>
                            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                                {variantOptions.map((option, index) => (
                                    <TouchableOpacity
                                        key={index}
                                        onPress={() => setSelectedVariant(index)}
                                        style={{
                                            backgroundColor: selectedVariant === index ? '#000' : '#f0f0f0',
                                            paddingHorizontal: 16,
                                            paddingVertical: 8,
                                            borderRadius: 20,
                                            marginRight: 10,
                                            marginBottom: 8
                                        }}
                                    >
                                        <Text style={{
                                            color: selectedVariant === index ? '#fff' : '#000',
                                            fontSize: 14,
                                            fontWeight: '500'
                                        }}>
                                            {option.name}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </View>
                        </View>
                    )}

                    {/* Description Section */}
                    <View style={{ paddingHorizontal: 20, marginBottom: 20 }}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                            <Text style={{ fontSize: 16, fontWeight: 'bold', color: '#000' }}>
                                Description
                            </Text>
                            <TouchableOpacity onPress={() => setShowFullDesc(!showFullDesc)}>
                                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                    <Text style={{ fontSize: 14, color: '#666', marginRight: 5 }}>
                                        Dive into Details
                                    </Text>
                                    <FontAwesome
                                        name={showFullDesc ? "chevron-up" : "chevron-down"}
                                        size={12}
                                        color="#666"
                                    />
                                </View>
                            </TouchableOpacity>
                        </View>

                        <Text style={{
                            fontSize: 14,
                            color: '#666',
                            lineHeight: 20,
                            marginBottom: 15
                        }}>
                            {showFullDesc ? product.description : (product.description?.slice(0, 100) + '...')}
                        </Text>
                    </View>

                    {/* Our Picks for You Section */}
                    {related.length > 0 && (
                        <View style={{ paddingHorizontal: 20, marginBottom: 30 }}>
                            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 15 }}>
                                <View>
                                    <Text style={{ fontSize: 12, color: '#666', textTransform: 'uppercase', letterSpacing: 1 }}>
                                        START SHOPPING
                                    </Text>
                                    <Text style={{ fontSize: 18, fontWeight: 'bold', color: '#000' }}>
                                        Our Picks for You
                                    </Text>
                                </View>
                                <TouchableOpacity style={{ flexDirection: 'row', alignItems: 'center' }}>
                                    <Text style={{ fontSize: 14, color: '#666', marginRight: 5 }}>VIEW ALL</Text>
                                    <FontAwesome name="chevron-right" size={12} color="#666" />
                                </TouchableOpacity>
                            </View>

                            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                                {related.slice(0, 4).map((item, index) => {
                                    const img = item.images?.edges?.[0]?.node?.url || 'https://via.placeholder.com/150';
                                    const itemPrice = item.variants?.edges?.[0]?.node?.price?.amount || '0.00';
                                    return (
                                        <TouchableOpacity
                                            key={index}
                                            onPress={() => router.push({ pathname: '/(tabs)/product-details', params: { id: item.id } })}
                                            style={{
                                                width: 140,
                                                marginRight: 15,
                                                backgroundColor: '#f9f9f9',
                                                borderRadius: 12,
                                                padding: 12
                                            }}
                                        >
                                            <View style={{ position: 'relative', marginBottom: 8 }}>
                                                <Image
                                                    source={{ uri: img }}
                                                    style={{
                                                        width: '100%',
                                                        height: 100,
                                                        borderRadius: 8,
                                                        backgroundColor: '#fff'
                                                    }}
                                                    resizeMode="contain"
                                                />
                                                <TouchableOpacity
                                                    onPress={async () => {
                                                        try {
                                                            if (isInWishlist(item.id)) {
                                                                await removeFromWishlist(item.id);
                                                                triggerToast('Removed from Wishlist');
                                                            } else {
                                                                await addToWishlist({
                                                                    productGid: item.id,
                                                                    title: item.title,
                                                                    price: `$${parseFloat(itemPrice).toFixed(2)}`,
                                                                    imageUrl: img,
                                                                });
                                                                triggerToast('Added to Wishlist');
                                                            }
                                                        } catch (error: any) {
                                                            if (error?.message === 'auth_required') {
                                                                triggerToast('Please sign in to use wishlist');
                                                                router.push('/login');
                                                                return;
                                                            }
                                                            console.error('Wishlist error:', error);
                                                            triggerToast('Failed to update wishlist');
                                                        }
                                                    }}
                                                    style={{
                                                        position: 'absolute',
                                                        top: 5,
                                                        left: 5,
                                                        backgroundColor: 'white',
                                                        borderRadius: 15,
                                                        width: 30,
                                                        height: 30,
                                                        justifyContent: 'center',
                                                        alignItems: 'center'
                                                    }}
                                                >
                                                    <FontAwesome
                                                        name={isInWishlist(item.id) ? "heart" : "heart-o"}
                                                        size={14}
                                                        color="#ef4444"
                                                    />
                                                </TouchableOpacity>
                                                <TouchableOpacity
                                                    onPress={() => {
                                                        addToCart({
                                                            id: item.id,
                                                            title: item.title,
                                                            price: `$${parseFloat(itemPrice).toFixed(2)}`,
                                                            imageUrl: img,
                                                            quantity: 1,
                                                            variantId: item.variants?.edges?.[0]?.node?.id || item.variantId || item.id,
                                                        });
                                                        triggerToast('Added to Cart Successfully');
                                                    }}
                                                    style={{
                                                        position: 'absolute',
                                                        top: 5,
                                                        right: 5,
                                                        backgroundColor: 'white',
                                                        borderRadius: 15,
                                                        width: 30,
                                                        height: 30,
                                                        justifyContent: 'center',
                                                        alignItems: 'center'
                                                    }}
                                                >
                                                    <FontAwesome name="shopping-cart" size={14} color="#000" />
                                                </TouchableOpacity>
                                            </View>
                                            <Text style={{
                                                fontSize: 12,
                                                fontWeight: '600',
                                                color: '#000',
                                                marginBottom: 4
                                            }} numberOfLines={2}>
                                                {item.title}
                                            </Text>
                                            <Text style={{ fontSize: 14, fontWeight: 'bold', color: '#000' }}>
                                                ${parseFloat(itemPrice).toFixed(2)}
                                            </Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </ScrollView>
                        </View>
                    )}
                </ScrollView>
            </View>

            {/* Bottom Action Bar */}
            <View style={{
                flexDirection: 'row',
                paddingHorizontal: 20,
                paddingVertical: 15,
                backgroundColor: 'white',
                borderTopWidth: 1,
                borderTopColor: '#f0f0f0'
            }}>
                <TouchableOpacity
                    onPress={() => router.back()}
                    style={{
                        flex: 1,
                        backgroundColor: '#f0f0f0',
                        paddingVertical: 15,
                        borderRadius: 8,
                        marginRight: 10,
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'center'
                    }}
                >
                    <FontAwesome name="chevron-left" size={16} color="#666" style={{ marginRight: 5 }} />
                    <Text style={{ fontSize: 16, color: '#666', fontWeight: '500' }}>BACK</Text>
                </TouchableOpacity>

                <TouchableOpacity
                    onPress={() => {
                        addToCart({
                            id: product.id,
                            title: product.title,
                            price: `$${price.toFixed(2)}`,
                            imageUrl: image,
                            quantity: quantity,
                            variantId: variantId,
                        });
                        triggerToast('Added to Cart Successfully');
                    }}
                    style={{
                        flex: 2,
                        backgroundColor: '#000',
                        paddingVertical: 15,
                        borderRadius: 8,
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'center'
                    }}
                >
                    <FontAwesome name="shopping-cart" size={16} color="#fff" style={{ marginRight: 8 }} />
                    <Text style={{ fontSize: 16, color: '#fff', fontWeight: '600' }}>ADD TO CART</Text>
                </TouchableOpacity>
            </View>
        </View>
    );

}
