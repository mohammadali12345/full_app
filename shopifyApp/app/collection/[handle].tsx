import {
    ScrollView,
    View,
    Text,
    TouchableOpacity,
    Image,
    FlatList,
    Alert,
    Modal,
    TextInput,
    Pressable,
    StyleSheet,
    Keyboard,
    Platform,
    Dimensions,
} from 'react-native';
import Slider from '@react-native-community/slider';
import { useState, useEffect, useCallback, useMemo } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FontAwesome, Ionicons } from '@expo/vector-icons';
import { useRouter, useLocalSearchParams, usePathname } from 'expo-router';
import { useCart } from '@/context/CartContext';
import { useWishlist } from '@/context/WishlistContext';
import ToastMessage from '../../components/ToastMessage';
import { HeaderBackButton } from '@/components/HeaderBackButton';
import { fetchProductsByHandle } from '@/api/shopify';
import { logger } from '@/utils/logger';
import { resolveVariantId } from '@/utils/variantResolver';
import { APP_SCREEN_BACKGROUND } from '@/constants/appTheme';

const COL_TEXT = '#111827';
const COL_MUTED = '#6B7280';
/** Large tap target — padding + z-index so list doesn’t eat touches */
const HEADER_ICON_BTN = 64;
const HEADER_TAP_PAD = 12;

const collectionStyles = StyleSheet.create({
    headerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 8,
        paddingBottom: 12,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: '#E5E7EB',
        backgroundColor: APP_SCREEN_BACKGROUND,
        zIndex: 20,
        elevation: 20,
    },
    headerSide: {
        minWidth: HEADER_ICON_BTN + HEADER_TAP_PAD * 2,
        minHeight: HEADER_ICON_BTN + HEADER_TAP_PAD * 2,
        justifyContent: 'center',
        alignItems: 'center',
    },
    headerTapPad: {
        padding: HEADER_TAP_PAD,
        margin: -HEADER_TAP_PAD,
        justifyContent: 'center',
        alignItems: 'center',
    },
    headerTitle: {
        flex: 1,
        fontSize: 17,
        fontWeight: '700',
        color: COL_TEXT,
        textAlign: 'center',
    },
    headerIconBtn: {
        width: HEADER_ICON_BTN,
        height: HEADER_ICON_BTN,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: 'transparent',
    },
    headerIconBtnActive: {
        backgroundColor: 'transparent',
    },
    filterBadge: {
        position: 'absolute',
        top: 10,
        right: 10,
        width: 8,
        height: 8,
        borderRadius: 4,
        backgroundColor: COL_TEXT,
        borderWidth: 2,
        borderColor: APP_SCREEN_BACKGROUND,
    },
    modalRoot: {
        flex: 1,
        justifyContent: 'flex-end',
    },
    modalBackdrop: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: 'rgba(17, 24, 39, 0.45)',
    },
    modalSheet: {
        backgroundColor: '#FFFFFF',
        borderTopLeftRadius: 22,
        borderTopRightRadius: 22,
        overflow: 'hidden',
        flexDirection: 'column',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: -4 },
        shadowOpacity: 0.1,
        shadowRadius: 16,
        elevation: 24,
    },
    modalBodyScroll: {
        flex: 1,
        minHeight: 0,
    },
    modalFilterRow: {
        flexDirection: 'row',
        minHeight: 280,
    },
    modalHandle: {
        alignSelf: 'center',
        width: 40,
        height: 4,
        borderRadius: 2,
        backgroundColor: '#D1D5DB',
        marginTop: 10,
        marginBottom: 8,
    },
    navIconWrap: {
        width: 32,
        height: 32,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 8,
    },
    modalCloseBtn: {
        width: 56,
        height: 56,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'transparent',
    },
    searchRow: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: APP_SCREEN_BACKGROUND,
        marginHorizontal: 16,
        marginBottom: 12,
        paddingHorizontal: 12,
        paddingVertical: 12,
        borderRadius: 14,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: 'rgba(17, 24, 39, 0.08)',
    },
    searchIconBox: {
        width: 36,
        height: 36,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 8,
    },
    filterNavRow: {
        minHeight: 58,
    },
    gridCard: {
        backgroundColor: '#fff',
        borderRadius: 12,
        padding: 10,
        borderWidth: 1,
        borderColor: '#F3F4F6',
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
    gridOos: {
        position: 'absolute',
        top: 8,
        left: 8,
        right: 8,
        backgroundColor: '#111',
        paddingVertical: 4,
        borderRadius: 999,
        alignItems: 'center',
    },
    gridOosText: { color: '#fff', fontSize: 11, fontWeight: '800' },
    gridIconBtn: {
        position: 'absolute',
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: '#fff',
        alignItems: 'center',
        justifyContent: 'center',
        ...Platform.select({
            ios: {
                shadowColor: '#000',
                shadowOffset: { width: 0, height: 1 },
                shadowOpacity: 0.12,
                shadowRadius: 2,
            },
            android: { elevation: 4 },
        }),
    },
    gridTitle: {
        fontSize: 13,
        fontWeight: '600',
        color: COL_TEXT,
        marginBottom: 4,
        maxWidth: '100%',
        lineHeight: 17,
    },
    gridPrice: { fontSize: 16, fontWeight: '800', color: COL_TEXT },
});

// Product interface
interface Product {
    id: string;
    title: string;
    price: string;
    image: string;
    category: string;
    isNew: boolean;
    availableForSale?: boolean;
    variantId?: string;
    variants?: Array<{
        id: string;
        title: string;
        price: {
            amount: string;
            currencyCode: string;
        };
        availableForSale: boolean;
    }>;
}

export default function CollectionScreen() {
    const router = useRouter();
    const pathname = usePathname();
    const insets = useSafeAreaInsets();
    const { handle } = useLocalSearchParams<{ handle: string }>();
    const [products, setProducts] = useState<Product[]>([]);
    const [filteredProducts, setFilteredProducts] = useState<Product[]>([]);
    const [loading, setLoading] = useState(true);
    const [collectionTitle, setCollectionTitle] = useState('');
    const [toastVisible, setToastVisible] = useState(false);
    const [toastMessage, setToastMessage] = useState('');
    const [showFilters, setShowFilters] = useState(false);
    const [selectedFilter, setSelectedFilter] = useState('Brand');
    const [searchQuery, setSearchQuery] = useState('');
    const [searchSuggestions, setSearchSuggestions] = useState<string[]>([]);
    const [showSuggestions, setShowSuggestions] = useState(false);
    const [selectedTypes, setSelectedTypes] = useState<string[]>([]);
    const [selectedBrands, setSelectedBrands] = useState<string[]>([]);
    const [priceRange, setPriceRange] = useState([0, 1000]);
    const [maxPrice, setMaxPrice] = useState(1000);
    const [sortBy, setSortBy] = useState('featured');
    /** Pixel max height when keyboard is open — sheet stays fully above keyboard. */
    const [filterSheetMaxPx, setFilterSheetMaxPx] = useState<number | null>(null);
    const { cart, addToCart } = useCart();
    const { addToWishlist, isInWishlist } = useWishlist();

    useEffect(() => {
        if (!showFilters) {
            setFilterSheetMaxPx(null);
            return;
        }
        const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
        const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
        const showSub = Keyboard.addListener(showEvent, (e) => {
            const topGap = Math.max(insets.top, 12) + 8;
            const winH = Dimensions.get('window').height;
            // Space above keyboard (avoid marginBottom + tall % height — that pushed the sheet off-screen).
            const usable = winH - e.endCoordinates.height - topGap - insets.bottom;
            setFilterSheetMaxPx(Math.max(280, Math.floor(usable)));
        });
        const hideSub = Keyboard.addListener(hideEvent, () => setFilterSheetMaxPx(null));
        return () => {
            showSub.remove();
            hideSub.remove();
        };
    }, [showFilters, insets.top]);

    const collectionFiltersActive = useMemo(() => {
        return (
            selectedBrands.length > 0 ||
            sortBy !== 'featured' ||
            searchQuery.trim().length > 0 ||
            priceRange[0] > 0 ||
            (maxPrice > 0 && priceRange[1] < maxPrice)
        );
    }, [selectedBrands, sortBy, searchQuery, priceRange, maxPrice]);

    const headerPadTop = Math.max(insets.top + 8, 44);

    // Get unique brands from products
    const getUniqueBrands = () => {
        const brandMap = new Map();
        const knownBrands = [
            'L\'Oréal', 'Maybelline', 'Revlon', 'Covergirl', 'NYX', 'MAC', 'Urban Decay',
            'Clinique', 'Estée Lauder', 'Lancôme', 'Chanel', 'Dior', 'Yves Saint Laurent',
            'Tom Ford', 'NARS', 'Benefit', 'Too Faced', 'Tarte', 'BareMinerals'
        ];

        products.forEach(product => {
            const title = product.title.toLowerCase();

            knownBrands.forEach(brand => {
                const brandLower = brand.toLowerCase();
                if (title.includes(brandLower)) {
                    brandMap.set(brand, (brandMap.get(brand) || 0) + 1);
                }
            });
        });

        // If no brands detected, return some default brands for testing
        if (brandMap.size === 0) {
            return ['L\'Oréal', 'Maybelline', 'Revlon', 'NYX', 'MAC', 'Urban Decay'];
        }

        // Return brands sorted by frequency (most common first)
        return Array.from(brandMap.entries())
            .sort((a, b) => b[1] - a[1])
            .map(([brand]) => brand);
    };

    // Generate search suggestions based on product titles
    const generateSearchSuggestions = (query: string) => {
        if (query.length < 1) {
            setSearchSuggestions([]);
            setShowSuggestions(false);
            return;
        }

        const suggestions = new Set<string>();
        const queryLower = query.toLowerCase();

        products.forEach(product => {
            const title = product.title.toLowerCase();
            const words = title.split(' ');

            words.forEach(word => {
                if (word.startsWith(queryLower) && word.length > queryLower.length) {
                    suggestions.add(word.charAt(0).toUpperCase() + word.slice(1));
                }
            });
        });

        // Also add common cosmetic terms that start with the query
        const commonTerms = [
            'eyeshadow', 'eyeliner', 'mascara', 'lipstick', 'foundation', 'concealer',
            'blush', 'bronzer', 'highlighter', 'primer', 'setting spray', 'perfume',
            'fragrance', 'cologne', 'moisturizer', 'cleanser', 'serum', 'sunscreen'
        ];

        commonTerms.forEach(term => {
            if (term.startsWith(queryLower)) {
                suggestions.add(term.charAt(0).toUpperCase() + term.slice(1));
            }
        });

        const suggestionArray = Array.from(suggestions).slice(0, 5); // Limit to 5 suggestions
        setSearchSuggestions(suggestionArray);
        setShowSuggestions(suggestionArray.length > 0);
    };

    // Filter products based on current filters
    const applyFilters = useCallback(() => {
        let filtered = [...products];

        // Search by title
        if (searchQuery.trim()) {
            filtered = filtered.filter(product =>
                product.title.toLowerCase().includes(searchQuery.toLowerCase())
            );
        }


        // Filter by selected brands
        if (selectedBrands.length > 0) {
            filtered = filtered.filter(product => {
                const title = product.title.toLowerCase();
                return selectedBrands.some(brand => {
                    const brandLower = brand.toLowerCase();
                    // Simple brand matching - check if brand name appears in title
                    return title.includes(brandLower);
                });
            });
        }

        // Filter by price range
        filtered = filtered.filter(product => {
            const price = parseFloat(product.price.replace('$', ''));
            return price >= priceRange[0] && price <= priceRange[1];
        });

        // Sort products
        filtered.sort((a, b) => {
            const priceA = parseFloat(a.price.replace('$', ''));
            const priceB = parseFloat(b.price.replace('$', ''));

            switch (sortBy) {
                case 'price:_low_to_high':
                    return priceA - priceB;
                case 'price:_high_to_low':
                    return priceB - priceA;
                case 'newest':
                    return b.isNew ? 1 : -1;
                case 'best_selling':
                    // You can implement best selling logic based on your data
                    return 0;
                case 'featured':
                default:
                    return 0;
            }
        });

        setFilteredProducts(filtered);
    }, [products, searchQuery, selectedBrands, priceRange, sortBy]);

    // Calculate actual price range from products
    const calculatePriceRange = useCallback(() => {
        if (products.length === 0) return;

        const prices = products.map(product => parseFloat(product.price.replace('$', '')));
        const minPrice = Math.min(...prices);
        const maxPrice = Math.max(...prices);

        setMaxPrice(Math.ceil(maxPrice / 10) * 10); // Round up to nearest 10
        setPriceRange([minPrice, Math.ceil(maxPrice / 10) * 10]);
    }, [products]);

    useEffect(() => {
        if (handle) {
            fetchCollectionProducts();
        }
    }, [handle]);

    // Calculate price range when products load
    useEffect(() => {
        if (products.length > 0) {
            calculatePriceRange();
        }
    }, [products]);

    // Initialize filtered products when products load
    useEffect(() => {
        if (products.length > 0) {
            setFilteredProducts(products);
        }
    }, [products]);

    const fetchCollectionProducts = async () => {
        try {
            setLoading(true);
            const normalizedHandle = Array.isArray(handle) ? handle[0] : handle;
            if (!normalizedHandle) return;

            const data = await fetchProductsByHandle(normalizedHandle);
            const productsData = Array.isArray(data) ? data : data?.products ?? [];
            const transformedProducts = productsData.map((product: any) => ({
                id: product.id,
                title: product.title,
                price: product.price,
                image: product.image,
                category: product.category,
                isNew: false,
                availableForSale: product.availableForSale,
                variantId: product.variantId,
                variants: product.variants
            }));
            setProducts(transformedProducts);
            setCollectionTitle(transformedProducts[0]?.category || 'Collection');
        } catch (error) {
            logger.error('Error fetching collection products:', error);
        } finally {
            setLoading(false);
        }
    };

    const triggerToast = (message: string) => {
        setToastMessage(message);
        setToastVisible(false);
        setTimeout(() => setToastVisible(true), 50);
    };

    const handleAddToCart = async (product: Product) => {
        try {
            if (!product.availableForSale) {
                Alert.alert('Out of Stock', 'This product is currently out of stock.');
                return;
            }

            const variantId = await resolveVariantId(
                product.id,
                product.variantId,
                product.variants
            );

            if (!variantId) {
                logger.error('[Collection] Unable to resolve variant ID', product);
                Alert.alert('Error', 'Product variant information is missing. Cannot add to cart.');
                return;
            }

            const cartItem = {
                id: product.id,
                title: product.title,
                price: product.price,
                imageUrl: product.image,
                quantity: 1,
                variantId,
            };

            addToCart(cartItem);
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

            const wishlistItem = {
                productGid: product.id,
                title: product.title,
                price: product.price,
                imageUrl: product.image,
                availableForSale: product.availableForSale
            };

            addToWishlist(wishlistItem);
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

    const isInCart = (productId: string) => {
        return cart.some(item => item.id === productId);
    };

    const SCROLL_GRID_PAD = 20;
    const COL_GUTTER = 16;
    const gridColWidth = useMemo(() => {
        const w = Dimensions.get('window').width;
        const inner = w - SCROLL_GRID_PAD * 2;
        return Math.max(128, Math.floor((inner - COL_GUTTER) / 2));
    }, []);

    /** Image width inside padded card (`gridCard` horizontal padding × 2). */
    const innerImg = Math.max(96, gridColWidth - 20);

    const renderProduct = ({ item }: { item: Product }) => (
        <TouchableOpacity
            style={{ width: gridColWidth }}
            activeOpacity={0.88}
            onPress={() => {
                const collectionHandle = Array.isArray(handle) ? handle[0] : handle;
                router.push({
                    pathname: '/(tabs)/product-details',
                    params: {
                        id: item.id,
                        from: 'collection',
                        returnTo: pathname,
                        ...(collectionHandle ? { collectionHandle } : {}),
                    },
                });
            }}
        >
            <View style={collectionStyles.gridCard}>
                <View style={{ width: innerImg, alignSelf: 'center', position: 'relative', marginBottom: 8 }}>
                    <Image
                        source={{ uri: item.image }}
                        style={{ width: innerImg, height: 108, borderRadius: 10 }}
                        resizeMode="cover"
                    />
                    {!item.availableForSale && (
                        <View style={collectionStyles.gridOos}>
                            <Text style={collectionStyles.gridOosText}>Out of Stock</Text>
                        </View>
                    )}
                    <TouchableOpacity
                        onPress={(e) => {
                            e.stopPropagation();
                            handleWishlist(item);
                        }}
                        style={[collectionStyles.gridIconBtn, { top: 8, left: 8 }]}
                    >
                        <FontAwesome
                            name={isInWishlist(item.id) ? "heart" : "heart-o"}
                            size={16}
                            color="#EF4444"
                        />
                    </TouchableOpacity>
                    <TouchableOpacity
                        onPress={(e) => {
                            e.stopPropagation();
                            handleAddToCart(item);
                        }}
                        style={[collectionStyles.gridIconBtn, { top: 8, right: 8 }]}
                    >
                        <FontAwesome name="shopping-cart" size={16} color="#000" />
                    </TouchableOpacity>
                </View>
                <Text style={collectionStyles.gridTitle} numberOfLines={2}>
                    {item.title}
                </Text>
                <Text style={collectionStyles.gridPrice}>{item.price}</Text>
            </View>
        </TouchableOpacity>
    );

    if (loading) {
        return (
            <View className="flex-1 justify-center items-center" style={{ backgroundColor: APP_SCREEN_BACKGROUND }}>
                <Text className="text-gray-500">Loading products...</Text>
            </View>
        );
    }

    return (
        <View className="flex-1" style={{ backgroundColor: APP_SCREEN_BACKGROUND }}>
            <ToastMessage visible={toastVisible} message={toastMessage} />

            {/* Header — same icon treatment as product list */}
            <View style={[collectionStyles.headerRow, { paddingTop: headerPadTop }]}>
                <View style={collectionStyles.headerSide}>
                    <HeaderBackButton
                        iconColor={COL_TEXT}
                        style={collectionStyles.headerTapPad}
                        onPress={() => {
                            if (router.canGoBack()) {
                                router.back();
                            }
                        }}
                    />
                </View>
                <Text style={collectionStyles.headerTitle} numberOfLines={1}>
                    {collectionTitle}
                </Text>
                <View style={collectionStyles.headerSide}>
                    <Pressable
                        onPress={() => setShowFilters(true)}
                        android_ripple={{ color: 'rgba(0,0,0,0.1)', borderless: true, radius: 52 }}
                        style={({ pressed }) => [
                            collectionStyles.headerTapPad,
                            { opacity: pressed ? 0.88 : 1 },
                        ]}
                        hitSlop={{ top: 28, bottom: 28, left: 28, right: 28 }}
                        accessibilityRole="button"
                        accessibilityLabel="Open filters"
                    >
                        <View
                            style={[
                                collectionStyles.headerIconBtn,
                                collectionFiltersActive && collectionStyles.headerIconBtnActive,
                            ]}
                        >
                            <Ionicons name="funnel-outline" size={30} color={COL_TEXT} />
                            {collectionFiltersActive ? (
                                <View style={collectionStyles.filterBadge} pointerEvents="none" />
                            ) : null}
                        </View>
                    </Pressable>
                </View>
            </View>

            {/* Products Grid */}
            <FlatList
                data={filteredProducts}
                renderItem={renderProduct}
                keyExtractor={(item) => item.id}
                numColumns={2}
                columnWrapperStyle={{
                    justifyContent: 'space-between',
                    marginBottom: 20,
                    paddingHorizontal: 0,
                }}
                contentContainerStyle={{
                    paddingHorizontal: SCROLL_GRID_PAD,
                    paddingTop: 8,
                    paddingBottom: 32,
                }}
                showsVerticalScrollIndicator={false}
            />

            {/* Filter Modal */}
            <Modal
                visible={showFilters}
                animationType="slide"
                transparent
                onRequestClose={() => {
                    Keyboard.dismiss();
                    setShowFilters(false);
                }}
            >
                <View style={collectionStyles.modalRoot}>
                    <Pressable
                        style={collectionStyles.modalBackdrop}
                        onPress={() => {
                            Keyboard.dismiss();
                            setShowFilters(false);
                        }}
                    />
                    <View style={{ width: '100%' }}>
                        <View
                            style={[
                                collectionStyles.modalSheet,
                                filterSheetMaxPx != null
                                    ? {
                                          height: filterSheetMaxPx,
                                          maxHeight: filterSheetMaxPx,
                                      }
                                    : {
                                          height: '82%',
                                          maxHeight: '88%',
                                      },
                            ]}
                        >
                            <View style={collectionStyles.modalHandle} />
                            <View
                                style={{
                                    flexDirection: 'row',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    paddingHorizontal: 20,
                                    paddingBottom: 14,
                                    borderBottomWidth: StyleSheet.hairlineWidth,
                                    borderBottomColor: '#E5E7EB',
                                }}
                            >
                                <Text style={{ fontSize: 20, fontWeight: '800', color: COL_TEXT, letterSpacing: -0.3 }}>
                                    Filters
                                </Text>
                                <Pressable
                                    onPress={() => {
                                        Keyboard.dismiss();
                                        setShowFilters(false);
                                    }}
                                    hitSlop={{ top: 24, bottom: 24, left: 24, right: 24 }}
                                    android_ripple={{ color: 'rgba(0,0,0,0.1)', borderless: true, radius: 36 }}
                                    style={({ pressed }) => [
                                        collectionStyles.modalCloseBtn,
                                        { opacity: pressed ? 0.75 : 1 },
                                    ]}
                                    accessibilityRole="button"
                                    accessibilityLabel="Close"
                                >
                                    <Ionicons name="close" size={30} color={COL_TEXT} />
                                </Pressable>
                            </View>

                            <ScrollView
                                style={collectionStyles.modalBodyScroll}
                                contentContainerStyle={{ paddingBottom: 12 }}
                                keyboardShouldPersistTaps="handled"
                                nestedScrollEnabled
                                showsVerticalScrollIndicator={false}
                                keyboardDismissMode="on-drag"
                            >
                                <View style={collectionStyles.searchRow}>
                                    <View style={collectionStyles.searchIconBox}>
                                        <Ionicons name="search" size={20} color={COL_MUTED} />
                                    </View>
                                    <TextInput
                                        style={{ flex: 1, fontSize: 16, color: COL_TEXT, paddingVertical: 0 }}
                                        placeholder="Search by title"
                                        placeholderTextColor="#9CA3AF"
                                        underlineColorAndroid="transparent"
                                        value={searchQuery}
                                        onChangeText={(text) => {
                                            setSearchQuery(text);
                                            generateSearchSuggestions(text);
                                        }}
                                        onFocus={() => {
                                            if (searchQuery.length > 0) {
                                                generateSearchSuggestions(searchQuery);
                                            }
                                        }}
                                        onBlur={() => {
                                            setTimeout(() => setShowSuggestions(false), 200);
                                        }}
                                        returnKeyType="search"
                                    />
                                </View>

                                {showSuggestions && searchSuggestions.length > 0 && (
                                    <View
                                        style={{
                                            backgroundColor: 'white',
                                            marginHorizontal: 20,
                                            marginBottom: 10,
                                            borderRadius: 8,
                                            borderWidth: 1,
                                            borderColor: '#E5E7EB',
                                            maxHeight: 200,
                                            zIndex: 1000,
                                        }}
                                    >
                                        {searchSuggestions.map((suggestion, index) => (
                                            <TouchableOpacity
                                                key={index}
                                                onPress={() => {
                                                    setSearchQuery(suggestion);
                                                    setShowSuggestions(false);
                                                }}
                                                style={{
                                                    padding: 12,
                                                    borderBottomWidth:
                                                        index < searchSuggestions.length - 1 ? 1 : 0,
                                                    borderBottomColor: '#F3F4F6',
                                                }}
                                            >
                                                <Text style={{ fontSize: 14, color: '#000' }}>{suggestion}</Text>
                                            </TouchableOpacity>
                                        ))}
                                    </View>
                                )}

                                <View style={collectionStyles.modalFilterRow}>
                            {/* Left Side - Filter Categories */}
                            <View style={{
                                width: 148,
                                borderRightWidth: StyleSheet.hairlineWidth,
                                borderRightColor: '#E5E7EB',
                            }}>
                                {(
                                    [
                                        { id: 'Brand' as const, icon: 'tags' as const },
                                        { id: 'Price' as const, icon: 'money' as const },
                                        { id: 'Sort' as const, icon: 'sort' as const },
                                    ] as const
                                ).map(({ id: filter, icon }) => (
                                    <TouchableOpacity
                                        key={filter}
                                        onPress={() => setSelectedFilter(filter)}
                                        activeOpacity={0.75}
                                        hitSlop={{ top: 10, bottom: 10, left: 4, right: 8 }}
                                        style={[
                                            collectionStyles.filterNavRow,
                                            {
                                                flexDirection: 'row',
                                                alignItems: 'center',
                                                paddingHorizontal: 12,
                                                borderBottomWidth: 1,
                                                borderBottomColor: '#F3F4F6',
                                                backgroundColor: selectedFilter === filter ? APP_SCREEN_BACKGROUND : '#FFFFFF',
                                                borderLeftWidth: selectedFilter === filter ? 3 : 0,
                                                borderLeftColor: selectedFilter === filter ? COL_TEXT : 'transparent',
                                            },
                                        ]}
                                    >
                                        <View style={collectionStyles.navIconWrap}>
                                            <FontAwesome
                                                name={icon}
                                                size={16}
                                                color={selectedFilter === filter ? COL_TEXT : COL_MUTED}
                                            />
                                        </View>
                                        <Text
                                            style={{
                                                fontSize: 14,
                                                color: selectedFilter === filter ? COL_TEXT : COL_MUTED,
                                                fontWeight: selectedFilter === filter ? '700' : '500',
                                            }}
                                        >
                                            {filter}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </View>

                            {/* Right Side - Filter Options */}
                            <View style={{ flex: 1, padding: 20 }}>
                                {selectedFilter === 'Brand' && (
                                    <View>
                                        {getUniqueBrands().map((brand) => (
                                            <TouchableOpacity
                                                key={brand}
                                                onPress={() => {
                                                    if (selectedBrands.includes(brand)) {
                                                        setSelectedBrands(selectedBrands.filter(b => b !== brand));
                                                    } else {
                                                        setSelectedBrands([...selectedBrands, brand]);
                                                    }
                                                }}
                                                style={{
                                                    flexDirection: 'row',
                                                    justifyContent: 'space-between',
                                                    alignItems: 'center',
                                                    paddingVertical: 12,
                                                    borderBottomWidth: 1,
                                                    borderBottomColor: '#F3F4F6'
                                                }}
                                            >
                                                <Text style={{ fontSize: 16, color: '#000' }}>{brand}</Text>
                                                <View style={{
                                                    width: 20,
                                                    height: 20,
                                                    borderWidth: 2,
                                                    borderColor: selectedBrands.includes(brand) ? '#000' : '#D1D5DB',
                                                    backgroundColor: selectedBrands.includes(brand) ? '#000' : 'transparent',
                                                    borderRadius: 4,
                                                    justifyContent: 'center',
                                                    alignItems: 'center'
                                                }}>
                                                    {selectedBrands.includes(brand) && (
                                                        <FontAwesome name="check" size={12} color="white" />
                                                    )}
                                                </View>
                                            </TouchableOpacity>
                                        ))}
                                    </View>
                                )}

                                {selectedFilter === 'Price' && (
                                    <View>
                                        <Text style={{ fontSize: 16, color: '#000', marginBottom: 20 }}>
                                            Price Range: ${priceRange[0]} - ${priceRange[1]}
                                        </Text>

                                        {/* Dual Range Slider */}
                                        <View style={{ marginBottom: 20 }}>
                                            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 }}>
                                                <Text style={{ fontSize: 14, color: '#6B7280' }}>Min: ${priceRange[0]}</Text>
                                                <Text style={{ fontSize: 14, color: '#6B7280' }}>Max: ${priceRange[1]}</Text>
                                            </View>

                                            {/* Min Price Slider */}
                                            <View style={{ marginBottom: 10 }}>
                                                <Text style={{ fontSize: 12, color: '#6B7280', marginBottom: 5 }}>Minimum: ${priceRange[0]}</Text>
                                                <Slider
                                                    style={{ width: '100%', height: 40 }}
                                                    minimumValue={0}
                                                    maximumValue={maxPrice}
                                                    step={10}
                                                    value={priceRange[0]}
                                                    onValueChange={(value) => {
                                                        if (value <= priceRange[1]) {
                                                            setPriceRange([value, priceRange[1]]);
                                                        }
                                                    }}
                                                    minimumTrackTintColor="#000"
                                                    maximumTrackTintColor="#D1D5DB"
                                                    thumbStyle={{ backgroundColor: '#000' }}
                                                />
                                            </View>

                                            {/* Max Price Slider */}
                                            <View>
                                                <Text style={{ fontSize: 12, color: '#6B7280', marginBottom: 5 }}>Maximum: ${priceRange[1]}</Text>
                                                <Slider
                                                    style={{ width: '100%', height: 40 }}
                                                    minimumValue={0}
                                                    maximumValue={maxPrice}
                                                    step={10}
                                                    value={priceRange[1]}
                                                    onValueChange={(value) => {
                                                        if (value >= priceRange[0]) {
                                                            setPriceRange([priceRange[0], value]);
                                                        }
                                                    }}
                                                    minimumTrackTintColor="#000"
                                                    maximumTrackTintColor="#D1D5DB"
                                                    thumbStyle={{ backgroundColor: '#000' }}
                                                />
                                            </View>
                                        </View>
                                    </View>
                                )}

                                {selectedFilter === 'Sort' && (
                                    <View>
                                        {['Featured', 'Price: Low to High', 'Price: High to Low', 'Newest'].map((sort) => (
                                            <TouchableOpacity
                                                key={sort}
                                                onPress={() => {
                                                    let sortValue = 'featured';
                                                    if (sort === 'Price: Low to High') sortValue = 'price:_low_to_high';
                                                    else if (sort === 'Price: High to Low') sortValue = 'price:_high_to_low';
                                                    else if (sort === 'Newest') sortValue = 'newest';
                                                    setSortBy(sortValue);
                                                }}
                                                style={{
                                                    flexDirection: 'row',
                                                    justifyContent: 'space-between',
                                                    alignItems: 'center',
                                                    paddingVertical: 12,
                                                    borderBottomWidth: 1,
                                                    borderBottomColor: '#F3F4F6'
                                                }}
                                            >
                                                <Text style={{ fontSize: 16, color: '#000' }}>{sort}</Text>
                                                <View style={{
                                                    width: 20,
                                                    height: 20,
                                                    borderRadius: 10,
                                                    borderWidth: 2,
                                                    borderColor: (() => {
                                                        let sortValue = 'featured';
                                                        if (sort === 'Price: Low to High') sortValue = 'price:_low_to_high';
                                                        else if (sort === 'Price: High to Low') sortValue = 'price:_high_to_low';
                                                        else if (sort === 'Newest') sortValue = 'newest';
                                                        return sortBy === sortValue ? '#000' : '#D1D5DB';
                                                    })(),
                                                    backgroundColor: (() => {
                                                        let sortValue = 'featured';
                                                        if (sort === 'Price: Low to High') sortValue = 'price:_low_to_high';
                                                        else if (sort === 'Price: High to Low') sortValue = 'price:_high_to_low';
                                                        else if (sort === 'Newest') sortValue = 'newest';
                                                        return sortBy === sortValue ? '#000' : 'transparent';
                                                    })(),
                                                    justifyContent: 'center',
                                                    alignItems: 'center'
                                                }}>
                                                    {(() => {
                                                        let sortValue = 'featured';
                                                        if (sort === 'Price: Low to High') sortValue = 'price:_low_to_high';
                                                        else if (sort === 'Price: High to Low') sortValue = 'price:_high_to_low';
                                                        else if (sort === 'Newest') sortValue = 'newest';
                                                        return sortBy === sortValue;
                                                    })() && (
                                                            <View style={{
                                                                width: 8,
                                                                height: 8,
                                                                borderRadius: 4,
                                                                backgroundColor: 'white'
                                                            }} />
                                                        )}
                                                </View>
                                            </TouchableOpacity>
                                        ))}
                                    </View>
                                )}
                            </View>
                        </View>
                            </ScrollView>

                        {/* Bottom Buttons — outside scroll so it stays visible above keyboard */}
                        <View
                            style={{
                                flexDirection: 'row',
                                paddingHorizontal: 20,
                                paddingTop: 16,
                                paddingBottom: Math.max(insets.bottom, 16),
                                borderTopWidth: 1,
                                borderTopColor: '#E5E7EB',
                                backgroundColor: '#FFFFFF',
                            }}
                        >
                            <TouchableOpacity
                                onPress={() => {
                                    Keyboard.dismiss();
                                    setSelectedBrands([]);
                                    setPriceRange([0, 1000]);
                                    setSortBy('featured');
                                    setSearchQuery('');
                                }}
                                style={{
                                    flex: 1,
                                    backgroundColor: '#F3F4F6',
                                    paddingVertical: 15,
                                    borderRadius: 8,
                                    marginRight: 10
                                }}
                            >
                                <Text style={{
                                    textAlign: 'center',
                                    fontSize: 16,
                                    fontWeight: '600',
                                    color: '#000'
                                }}>
                                    RESET
                                </Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                onPress={() => {
                                    Keyboard.dismiss();
                                    applyFilters();
                                    setShowFilters(false);
                                }}
                                style={{
                                    flex: 1,
                                    backgroundColor: '#000',
                                    paddingVertical: 15,
                                    borderRadius: 8,
                                    marginLeft: 10
                                }}
                            >
                                <Text style={{
                                    textAlign: 'center',
                                    fontSize: 16,
                                    fontWeight: '600',
                                    color: 'white'
                                }}>
                                    APPLY FILTERS
                                </Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                    </View>
                </View>
            </Modal>
        </View>
    );
}
