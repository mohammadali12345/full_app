import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    TextInput,
    TouchableOpacity,
    ScrollView,
    Image,
    FlatList,
    Alert,
    StyleSheet,
    type ImageSourcePropType,
} from 'react-native';
import { FontAwesome } from '@expo/vector-icons';
import { useRouter, useFocusEffect, usePathname } from 'expo-router';
import { decideQuickAdd } from '@/utils/variantPricing';
import { useCart } from '@/context/CartContext';
import { useWishlist } from '@/context/WishlistContext';
import { getRecentlyViewed, clearRecentlyViewed } from '@/hooks/useRecentlyViewed';
import { fetchProductById, searchProducts, fetchCategories as fetchCategoriesApi } from '@/api/shopify';
import { useAuth } from '@/hooks/useAuth';
import { logger } from '@/utils/logger';
import { SEARCH_CATEGORY_TILE_BY_LABEL } from '@/constants/searchCategoryTiles';
import { HeaderBackButton } from '@/components/HeaderBackButton';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { APP_SCREEN_BACKGROUND } from '@/constants/appTheme';
import { ProductPriceDisplay } from '@/components/ProductPriceDisplay';
import { enrichListingProductFromApi, formatMoney } from '@/utils/money';

const HOME_PAD = 20;
const HOME_BG = APP_SCREEN_BACKGROUND;
const HOME_TEXT = '#111827';
const HOME_MUTED = '#6B7280';
// Product interface
type VariantSummary = {
    id: string;
    price?: { amount?: string; currencyCode?: string } | string;
    compareAtPrice?: { amount?: string; currencyCode?: string } | null;
    availableForSale?: boolean;
};

interface Product {
    id: string;
    title: string;
    price: string;
    compareAtPrice?: string | null;
    priceAmount?: string;
    compareAtPriceAmount?: string | null;
    currencyCode?: string;
    image: string;
    description?: string;
    availableForSale?: boolean;
    variantId?: string;
    variants?: VariantSummary[];
}

// Collection interface
interface Collection {
    id: string;
    title: string;
    handle: string;
    description?: string;
    image?: string;
    displayTitle?: string;
    tileSource?: ImageSourcePropType;
}

const mapVariants = (variants: any): VariantSummary[] => {
    if (!variants) return [];
    if (Array.isArray(variants)) {
        return variants
            .map((variant) =>
                variant
                    ? {
                        id: variant.id,
                        price: variant.price,
                        compareAtPrice: variant.compareAtPrice,
                        availableForSale: variant.availableForSale,
                    }
                    : null
            )
            .filter(Boolean) as VariantSummary[];
    }
    if (Array.isArray(variants.edges)) {
        return variants.edges
            .map((edge: any) =>
                edge?.node
                    ? {
                        id: edge.node.id,
                        price: edge.node.price,
                        compareAtPrice: edge.node.compareAtPrice,
                        availableForSale: edge.node.availableForSale,
                    }
                    : null
            )
            .filter(Boolean) as VariantSummary[];
    }
    return [];
};

const resolveImageUrl = (item: any) => {
    if (item.images?.edges?.length) {
        return item.images.edges[0]?.node?.url;
    }
    if (Array.isArray(item.images) && item.images.length) {
        return item.images[0]?.url;
    }
    if (item.imageUrl) return item.imageUrl;
    if (item.image) return item.image;
    return 'https://via.placeholder.com/300';
};

function toSearchProduct(item: any): Product {
    const pricing = enrichListingProductFromApi(item);
    const variants = mapVariants(item.variants);
    return {
        id: item.id,
        title: item.title,
        price: pricing.price,
        compareAtPrice: pricing.compareAtPrice,
        priceAmount:
            pricing.priceAmount != null ? String(pricing.priceAmount) : undefined,
        compareAtPriceAmount:
            pricing.compareAtPriceAmount != null
                ? String(pricing.compareAtPriceAmount)
                : undefined,
        currencyCode: pricing.currencyCode,
        image: resolveImageUrl(item),
        description: item.description,
        availableForSale:
            variants[0]?.availableForSale ?? item.availableForSale ?? true,
        variantId: variants[0]?.id ?? item.variantId,
        variants,
    };
}

export default function SearchScreen() {
    const router = useRouter();
    const pathname = usePathname();
    const insets = useSafeAreaInsets();
    const { addToCart } = useCart();
    const { addToWishlist, isInWishlist } = useWishlist();
    const { user, loading: authLoading } = useAuth();
    const [searchQuery, setSearchQuery] = useState('');
    const [recentSearches, setRecentSearches] = useState([
        'Lipstick', 'Foundation', 'Perfume', 'Skincare'
    ]);
    const [searchResults, setSearchResults] = useState<Product[]>([]);
    const [recentlyViewed, setRecentlyViewed] = useState<Product[]>([]);
    const [categories, setCategories] = useState<Collection[]>([]);
    const [isSearching, setIsSearching] = useState(false);
    const [loading, setLoading] = useState(false);

    // Load initial data
    useEffect(() => {
        if (authLoading) return;
        loadCategories();
        loadRecentlyViewed();
    }, [authLoading, user]);

    // Refresh recently viewed when component comes into focus
    useFocusEffect(
        React.useCallback(() => {
            loadRecentlyViewed();
        }, [])
    );


    const loadCategories = async () => {
        try {
            if (authLoading) return;
            const data = await fetchCategoriesApi(3, 250); // Fetch all collections to find our specific ones

            const collectionsData = Array.isArray(data)
                ? data
                : data?.collections?.edges?.map((edge: any) => edge.node) ?? [];

            // Define the 4 categories we want to show
            const targetCategories = [
                { displayName: 'Featured Products', handles: ['featured', 'featured-products', 'featured-products'] },
                { displayName: 'Serums', handles: ['serums'] },
                { displayName: 'Sun Care', handles: ['sun-care', 'sun-care', 'suncare'] },
                { displayName: 'Skincare Sets', handles: ['skincare-sets-1'] }
            ];

            // Filter and find the target categories
            const filteredCategories = targetCategories
                .map(({ displayName, handles }) => {
                    // Find by handle first
                    let found = collectionsData.find((collection: any) => {
                        const handle = (collection.handle || '').toLowerCase().trim();
                        return handles.some(h => handle === h.toLowerCase().trim());
                    });

                    // If not found by handle, try by title
                    if (!found) {
                        found = collectionsData.find((collection: any) => {
                            const title = (collection.title || '').toLowerCase();
                            const displayLower = displayName.toLowerCase();
                            return title.includes(displayLower) || displayLower.includes(title.replace(/[^a-z0-9]/g, ''));
                        });
                    }

                    if (found) {
                        return {
                            ...found,
                            displayTitle: displayName,
                            tileSource: SEARCH_CATEGORY_TILE_BY_LABEL[displayName],
                        };
                    }
                    return null;
                })
                .filter(Boolean)
                .slice(0, 4);

            setCategories(filteredCategories);
        } catch (error) {
            logger.error('Error loading categories:', error);
        }
    };

    const loadRecentlyViewed = async () => {
        try {
            // Load real recently viewed data from AsyncStorage
            const recentlyViewedData = await getRecentlyViewed();

            // Transform the data to match the Product interface
            const products = recentlyViewedData.map((item: any) => toSearchProduct(item));

            setRecentlyViewed(products);
        } catch (error) {
            logger.error('Error loading recently viewed:', error);
            // Fallback to empty array if there's an error
            setRecentlyViewed([]);
        }
    };

    const handleSearch = async (query: string) => {
        setSearchQuery(query);
        if (authLoading) return;
        if (query.length > 0) {
            setIsSearching(true);
            setLoading(true);
            try {
                const results = await searchProducts(query);
                const rawProducts = Array.isArray(results)
                    ? results
                    : results?.products ?? [];
                const products: Product[] = rawProducts.map((item: any) => toSearchProduct(item));
                setSearchResults(products);
            } catch (error) {
                logger.error('Error searching products:', error);
                setSearchResults([]);
            } finally {
                setLoading(false);
            }
        } else {
            setIsSearching(false);
            setSearchResults([]);
        }
    };

    const handleAddToCart = async (product: Product) => {
        try {
            const decision = decideQuickAdd(product as any);
            if (decision.action === 'sold_out') {
                Alert.alert('Sold out', 'This product is currently sold out.');
                return;
            }
            if (decision.action === 'choose') {
                router.push({ pathname: '/(tabs)/product-details', params: { id: product.id, from: 'search', returnTo: pathname } } as any);
                return;
            }

            let variantId = decision.variantId || product.variantId;
            let price = product.price;
            let imageUrl = product.image;

            if (!variantId) {
                // Fallback: fetch full product details to obtain variant
                try {
                    const res = await fetchProductById(product.id);
                    const fetched =
                        res?.data?.product ?? res?.product ?? null;
                    const fetchedNodes = (fetched?.variants?.edges ?? []).map((e: any) => e?.node).filter(Boolean);
                    const fetchedVariant =
                        fetchedNodes.find((n: any) => n?.availableForSale !== false) ?? null;
                    if (fetchedVariant?.id) {
                        variantId = fetchedVariant.id;
                        price = formatMoney(
                            fetchedVariant.price?.amount,
                            fetchedVariant.price?.currencyCode ?? 'USD'
                        );
                        imageUrl =
                            fetched?.images?.edges?.[0]?.node?.url || imageUrl;
                    }
                } catch (fetchErr) {
                    logger.error('Failed to fetch product for variant', fetchErr);
                }
            }

            if (!variantId) {
                Alert.alert('Error', 'Product variant information is missing. Cannot add to cart.');
                return;
            }

            addToCart({
                id: product.id,
                title: product.title,
                price,
                imageUrl,
                quantity: 1,
                variantId
            });
            Alert.alert('Success', 'Item added to cart');
        } catch (error) {
            logger.error('Error adding to cart:', error);
            Alert.alert('Error', 'Failed to add item to cart');
        }
    };

    const handleWishlist = async (product: Product) => {
        try {
            if (isInWishlist(product.id)) {
                Alert.alert('Already in Wishlist', 'This product is already in your wishlist!');
                return;
            }

            await addToWishlist({
                productGid: product.id,
                title: product.title,
                price: product.price,
                imageUrl: product.image
            });
            Alert.alert('Success', 'Item added to wishlist');
        } catch (error: any) {
            logger.error('Error adding to wishlist:', error);
            if (error?.message === 'auth_required') {
                Alert.alert('Login Required', 'Please sign in to use wishlist');
                router.push('/login');
                return;
            }
            Alert.alert('Error', 'Failed to add item to wishlist');
        }
    };

    const handleClearRecentlyViewed = async () => {
        try {
            // Clear recently viewed from AsyncStorage using the proper hook
            await clearRecentlyViewed();
            setRecentlyViewed([]);
            Alert.alert('Success', 'Recently viewed cleared');
        } catch (error) {
            logger.error('Error clearing recently viewed:', error);
            Alert.alert('Error', 'Failed to clear recently viewed');
        }
    };


    return (
        <View style={[styles.screen, { backgroundColor: HOME_BG }]}>
            <View
                style={{
                    paddingTop: Math.max(insets.top, 12) + 4,
                    paddingHorizontal: HOME_PAD,
                }}
            >
                <View style={styles.backRow}>
                    <HeaderBackButton
                        iconColor={HOME_TEXT}
                        onPress={() => {
                            if (router.canGoBack()) {
                                router.back();
                            }
                        }}
                    />
                </View>
            </View>

            <View style={[styles.searchCard, { marginHorizontal: HOME_PAD }]}>
                <View style={styles.searchInner}>
                    <View style={styles.searchIconWrap}>
                        <FontAwesome name="search" size={16} color={HOME_MUTED} />
                    </View>
                    <TextInput
                        style={styles.searchInput}
                        placeholder="Search products & brands"
                        placeholderTextColor="#9CA3AF"
                        value={searchQuery}
                        onChangeText={handleSearch}
                        autoFocus
                        returnKeyType="search"
                        underlineColorAndroid="transparent"
                    />
                </View>
            </View>

            <View style={[styles.content, { paddingHorizontal: HOME_PAD, backgroundColor: HOME_BG }]}>
                {!isSearching ? (
                    <ScrollView showsVerticalScrollIndicator={false}>
                        {/* Recently Viewed */}
                        <View className="mb-6">
                            <View className="flex-row items-center justify-between mb-4">
                                <Text className="text-lg font-bold text-black">Recently viewed:</Text>
                                <TouchableOpacity onPress={handleClearRecentlyViewed}>
                                    <FontAwesome name="times-circle" size={20} color="#9CA3AF" />
                                </TouchableOpacity>
                            </View>

                            <FlatList
                                data={recentlyViewed}
                                horizontal
                                showsHorizontalScrollIndicator={false}
                                keyExtractor={(item) => item.id}
                                renderItem={({ item: product }) => (
                                    <TouchableOpacity
                                        className="mr-3"
                                        style={{ width: 152 }}
                                        onPress={() => router.push({ pathname: '/(tabs)/product-details', params: { id: product.id, from: 'search', returnTo: pathname } })}
                                    >
                                        <View className="bg-white rounded-xl shadow-sm border border-gray-100 p-3">
                                            <View
                                                className="relative mb-2"
                                                style={{
                                                    width: '100%',
                                                    aspectRatio: 1,
                                                    backgroundColor: '#f9f9f9',
                                                    borderRadius: 10,
                                                    alignItems: 'center',
                                                    justifyContent: 'center',
                                                    padding: 4,
                                                }}
                                            >
                                                <Image
                                                    source={{ uri: product.image }}
                                                    style={{ width: '100%', height: '100%', borderRadius: 7 }}
                                                    resizeMode="contain"
                                                    onError={(error) => {
                                                        logger.debug('Image load error for product:', product.id);
                                                    }}
                                                    onLoad={() => {
                                                        // Image loaded successfully
                                                    }}
                                                />
                                                <TouchableOpacity
                                                    onPress={(e) => {
                                                        e.stopPropagation();
                                                        handleWishlist(product);
                                                    }}
                                                    className="absolute top-2 left-2 w-8 h-8 bg-white rounded-full items-center justify-center shadow-sm"
                                                >
                                                    <FontAwesome
                                                        name={isInWishlist(product.id) ? "heart" : "heart-o"}
                                                        size={16}
                                                        color="#EF4444"
                                                    />
                                                </TouchableOpacity>
                                                <View className="absolute top-2 right-2">
                                                    {!product.availableForSale ? (
                                                        <View className="bg-gray-500 rounded-full px-3 py-1">
                                                            <Text className="text-white text-xs font-medium">Out of Stock</Text>
                                                        </View>
                                                    ) : (
                                                        <TouchableOpacity
                                                            onPress={(e) => {
                                                                e.stopPropagation();
                                                                handleAddToCart(product);
                                                            }}
                                                            className="w-8 h-8 bg-white rounded-full items-center justify-center shadow-sm"
                                                        >
                                                            <FontAwesome name="shopping-cart" size={16} color="#000" />
                                                        </TouchableOpacity>
                                                    )}
                                                </View>
                                            </View>

                                            <Text className="text-xs font-semibold text-black mb-1" numberOfLines={2}>
                                                {product.title}
                                            </Text>
                                            <ProductPriceDisplay
                                                size="md"
                                                price={product.price}
                                                compareAtPrice={product.compareAtPrice}
                                                priceAmount={product.priceAmount}
                                                compareAtPriceAmount={product.compareAtPriceAmount}
                                                currencyCode={product.currencyCode}
                                                variants={product.variants}
                                            />
                                        </View>
                                    </TouchableOpacity>
                                )}
                            />
                        </View>

                        {/* Suggested Searches */}
                        <View className="mb-6">
                            <View className="mb-4">
                                <Text className="text-lg font-bold text-black">Suggested</Text>
                            </View>
                            <FlatList
                                data={recentSearches}
                                horizontal
                                showsHorizontalScrollIndicator={false}
                                keyExtractor={(item, index) => index.toString()}
                                renderItem={({ item: search, index }) => (
                                    <TouchableOpacity
                                        className="bg-gray-100 rounded-full px-4 py-2 mr-3"
                                        onPress={() => handleSearch(search)}
                                    >
                                        <Text className="text-gray-700 font-medium">{search}</Text>
                                    </TouchableOpacity>
                                )}
                            />
                        </View>

                        {/* Top Categories */}
                        <View className="mb-8">
                            <View className="flex-row items-center justify-between mb-4">
                                <Text className="text-lg font-bold text-black">Top Categories</Text>
                                <TouchableOpacity>
                                    <FontAwesome name="chevron-down" size={16} color="#9CA3AF" />
                                </TouchableOpacity>
                            </View>

                            <FlatList
                                data={categories}
                                horizontal
                                showsHorizontalScrollIndicator={false}
                                keyExtractor={(item) => item.id}
                                renderItem={({ item: category }) => (
                                    <TouchableOpacity
                                        className="mr-4"
                                        onPress={() => router.push({
                                            pathname: '/collection/[handle]' as const,
                                            params: { handle: category.handle }
                                        })}
                                    >
                                        <View className="w-32 h-32 rounded-2xl overflow-hidden bg-gray-100">
                                            <Image
                                                source={
                                                    category.tileSource
                                                        ? category.tileSource
                                                        : { uri: category.image || 'https://via.placeholder.com/200' }
                                                }
                                                style={{ width: 128, height: 128 }}
                                                resizeMode="cover"
                                            />
                                            <View
                                                className="absolute inset-0 items-center justify-center px-1"
                                                style={{ backgroundColor: 'rgba(0,0,0,0.22)' }}
                                            >
                                                <Text className="text-white font-semibold text-center text-xs" numberOfLines={3}>
                                                    {category.displayTitle || category.title}
                                                </Text>
                                            </View>
                                        </View>
                                    </TouchableOpacity>
                                )}
                            />
                        </View>
                    </ScrollView>
                ) : (
                    /* Search Results */
                    <View>
                        <Text className="text-lg font-bold text-black mb-4">
                            Search Results for "{searchQuery}"
                        </Text>

                        {loading ? (
                            <View className="items-center py-12">
                                <Text className="text-lg font-medium text-gray-500">Searching...</Text>
                            </View>
                        ) : searchResults.length > 0 ? (
                            <FlatList
                                data={searchResults}
                                keyExtractor={(item) => item.id}
                                renderItem={({ item }) => (
                                    <TouchableOpacity
                                        className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 mb-4"
                                        onPress={() => router.push({ pathname: '/(tabs)/product-details', params: { id: item.id, from: 'search', returnTo: pathname } })}
                                    >
                                        <View className="flex-row">
                                            <View
                                                style={{
                                                    width: 80,
                                                    height: 80,
                                                    marginRight: 16,
                                                    backgroundColor: '#f9f9f9',
                                                    borderRadius: 12,
                                                    alignItems: 'center',
                                                    justifyContent: 'center',
                                                    padding: 4,
                                                }}
                                            >
                                                <Image
                                                    source={{ uri: item.image }}
                                                    style={{ width: 72, height: 72, borderRadius: 8 }}
                                                    resizeMode="contain"
                                                />
                                            </View>
                                            <View className="flex-1">
                                                <Text className="text-base font-medium text-black mb-1" numberOfLines={2}>
                                                    {item.title}
                                                </Text>
                                                <ProductPriceDisplay
                                                    size="md"
                                                    price={item.price}
                                                    compareAtPrice={item.compareAtPrice}
                                                    priceAmount={item.priceAmount}
                                                    compareAtPriceAmount={item.compareAtPriceAmount}
                                                    currencyCode={item.currencyCode}
                                                    variants={item.variants}
                                                    style={{ marginBottom: 8 }}
                                                />
                                                <View className="flex-row items-center">
                                                    <TouchableOpacity
                                                        onPress={(e) => {
                                                            e.stopPropagation();
                                                            handleWishlist(item);
                                                        }}
                                                        className="w-8 h-8 bg-gray-100 rounded-full items-center justify-center mr-3"
                                                    >
                                                        <FontAwesome
                                                            name={isInWishlist(item.id) ? "heart" : "heart-o"}
                                                            size={16}
                                                            color="#EF4444"
                                                        />
                                                    </TouchableOpacity>
                                                    {!item.availableForSale ? (
                                                        <View className="bg-gray-500 rounded-full px-4 py-2">
                                                            <Text className="text-white text-sm font-medium">Out of Stock</Text>
                                                        </View>
                                                    ) : (
                                                        <TouchableOpacity
                                                            onPress={(e) => {
                                                                e.stopPropagation();
                                                                handleAddToCart(item);
                                                            }}
                                                            className="bg-black rounded-full px-4 py-2 flex-row items-center"
                                                        >
                                                            <FontAwesome name="shopping-cart" size={12} color="white" />
                                                            <Text className="text-white text-sm font-medium ml-1">ADD TO CART</Text>
                                                        </TouchableOpacity>
                                                    )}
                                                </View>
                                            </View>
                                        </View>
                                    </TouchableOpacity>
                                )}
                                showsVerticalScrollIndicator={false}
                            />
                        ) : (
                            <View className="items-center py-12">
                                <FontAwesome name="search" size={48} color="#D1D5DB" />
                                <Text className="text-lg font-medium text-gray-500 mt-4">No results found</Text>
                                <Text className="text-gray-400 text-center mt-2">
                                    Try searching for something else
                                </Text>
                            </View>
                        )}
                    </View>
                )}
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    screen: {
        flex: 1,
    },
    backRow: {
        flexDirection: 'row',
        alignItems: 'center',
        minHeight: 48,
        marginBottom: 8,
    },
    /** Same as home: no box, bg = screen, no border; icon HOME_MUTED */
    searchCard: {
        marginTop: 12,
        marginBottom: 8,
        backgroundColor: HOME_BG,
        borderWidth: 0,
        borderRadius: 0,
        shadowOpacity: 0,
        shadowRadius: 0,
        shadowOffset: { width: 0, height: 0 },
        elevation: 0,
    },
    searchInner: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 10,
        paddingHorizontal: 0,
    },
    searchIconWrap: {
        width: 36,
        height: 36,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 10,
    },
    /** Matches home placeholder typography (`searchPlaceholder`) */
    searchInput: {
        flex: 1,
        fontSize: 15,
        color: HOME_TEXT,
        paddingVertical: 0,
        minHeight: 22,
        borderWidth: 0,
        backgroundColor: HOME_BG,
    },
    content: {
        flex: 1,
    },
});