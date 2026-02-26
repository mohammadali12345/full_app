import { ScrollView, View, Text, TouchableOpacity, Image, FlatList, Alert, Modal, TextInput } from 'react-native';
import Slider from '@react-native-community/slider';
import { useState, useEffect, useCallback } from 'react';
import { FontAwesome } from '@expo/vector-icons';
import { useRouter, useLocalSearchParams, usePathname } from 'expo-router';
import { useCart } from '@/context/CartContext';
import { useWishlist } from '@/context/WishlistContext';
import ToastMessage from '../../components/ToastMessage';
import { fetchProductsByHandle } from '@/api/shopify';
import { logger } from '@/utils/logger';
import { resolveVariantId } from '@/utils/variantResolver';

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
    const { handle, returnTo } = useLocalSearchParams<{ handle: string; returnTo?: string }>();
    const [products, setProducts] = useState<Product[]>([]);
    const [filteredProducts, setFilteredProducts] = useState<Product[]>([]);
    const [loading, setLoading] = useState(true);
    const [collectionTitle, setCollectionTitle] = useState('');
    const [toastVisible, setToastVisible] = useState(false);
    const [toastMessage, setToastMessage] = useState('');
    const [showFilters, setShowFilters] = useState(false);
    const [selectedFilter, setSelectedFilter] = useState('Type');
    const [searchQuery, setSearchQuery] = useState('');
    const [searchSuggestions, setSearchSuggestions] = useState<string[]>([]);
    const [showSuggestions, setShowSuggestions] = useState(false);
    const [selectedTypes, setSelectedTypes] = useState<string[]>([]);
    const [selectedBrands, setSelectedBrands] = useState<string[]>([]);
    const [priceRange, setPriceRange] = useState([0, 1000]);
    const [maxPrice, setMaxPrice] = useState(1000);
    const [sortBy, setSortBy] = useState('featured');
    const { cart, addToCart } = useCart();
    const { addToWishlist, isInWishlist } = useWishlist();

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

    const renderProduct = ({ item }: { item: Product }) => (
        <TouchableOpacity
            className="w-1/2 p-2"
            onPress={() => router.push({ pathname: '/(tabs)/product-details', params: { id: item.id, from: 'collection', returnTo: pathname } })}
        >
            <View className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4">
                <View className="relative mb-3">
                    <Image
                        source={{ uri: item.image }}
                        className="w-full h-40 rounded-xl"
                        resizeMode="cover"
                    />
                    {/* Out of Stock Label */}
                    {!item.availableForSale && (
                        <View className="absolute top-2 left-1/2 transform -translate-x-1/2 bg-black rounded-full px-3 py-1">
                            <Text className="text-white text-xs font-bold">Out of Stock</Text>
                        </View>
                    )}
                    {/* Heart Icon */}
                    <TouchableOpacity
                        onPress={(e) => {
                            e.stopPropagation();
                            handleWishlist(item);
                        }}
                        className="absolute top-2 left-2 w-8 h-8 bg-white rounded-full items-center justify-center shadow-sm"
                    >
                        <FontAwesome
                            name={isInWishlist(item.id) ? "heart" : "heart-o"}
                            size={16}
                            color="#EF4444"
                        />
                    </TouchableOpacity>
                    {/* Cart Icon */}
                    <TouchableOpacity
                        onPress={(e) => {
                            e.stopPropagation();
                            handleAddToCart(item);
                        }}
                        className="absolute top-2 right-2 w-8 h-8 bg-white rounded-full items-center justify-center shadow-sm"
                    >
                        <FontAwesome name="shopping-cart" size={16} color="#000" />
                    </TouchableOpacity>
                </View>
                <Text className="text-sm font-medium text-black mb-1" numberOfLines={2}>
                    {item.title}
                </Text>
                <Text className="text-lg font-bold text-black">{item.price}</Text>
            </View>
        </TouchableOpacity>
    );

    if (loading) {
        return (
            <View className="flex-1 justify-center items-center bg-white">
                <Text className="text-gray-500">Loading products...</Text>
            </View>
        );
    }

    return (
        <View className="flex-1 bg-white">
            <ToastMessage visible={toastVisible} message={toastMessage} />

            {/* Header */}
            <View className="flex-row items-center justify-between px-4 pt-12 pb-4">
                <TouchableOpacity
                    onPress={() => {
                        // Use requestAnimationFrame for instant response
                        requestAnimationFrame(() => {
                            if (router.canGoBack()) {
                                router.back();
                            } else {
                                const returnToParam = Array.isArray(returnTo) ? returnTo[0] : returnTo;
                                if (returnToParam && returnToParam !== pathname && returnToParam.startsWith('/')) {
                                    router.push(returnToParam as any);
                                } else {
                                    router.push('/(tabs)/');
                                }
                            }
                        });
                    }}
                    activeOpacity={0.3}
                >
                    <FontAwesome name="arrow-left" size={28} color="#000" />
                </TouchableOpacity>
                <Text className="text-lg font-bold text-black">{collectionTitle}</Text>
                <TouchableOpacity onPress={() => setShowFilters(true)}>
                    <FontAwesome name="sliders" size={20} color="#000" />
                </TouchableOpacity>
            </View>

            {/* Products Grid */}
            <FlatList
                data={filteredProducts}
                renderItem={renderProduct}
                keyExtractor={(item) => item.id}
                numColumns={2}
                contentContainerStyle={{ padding: 16 }}
                showsVerticalScrollIndicator={false}
            />

            {/* Filter Modal */}
            <Modal
                visible={showFilters}
                animationType="slide"
                transparent={true}
                onRequestClose={() => setShowFilters(false)}
            >
                <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' }}>
                    <View style={{
                        position: 'absolute',
                        bottom: 0,
                        left: 0,
                        right: 0,
                        backgroundColor: 'white',
                        borderTopLeftRadius: 20,
                        borderTopRightRadius: 20,
                        height: '80%',
                    }}>
                        {/* Header */}
                        <View style={{
                            flexDirection: 'row',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            padding: 20,
                            borderBottomWidth: 1,
                            borderBottomColor: '#E5E7EB'
                        }}>
                            <Text style={{ fontSize: 18, fontWeight: 'bold', color: '#000' }}>
                                Filter and Sort
                            </Text>
                            <TouchableOpacity onPress={() => setShowFilters(false)}>
                                <FontAwesome name="times" size={20} color="#000" />
                            </TouchableOpacity>
                        </View>

                        {/* Search Bar */}
                        <View style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            backgroundColor: '#F9FAFB',
                            margin: 20,
                            paddingHorizontal: 15,
                            paddingVertical: 12,
                            borderRadius: 8
                        }}>
                            <FontAwesome name="search" size={16} color="#9CA3AF" />
                            <TextInput
                                style={{ marginLeft: 10, flex: 1, fontSize: 16 }}
                                placeholder="Search by title"
                                placeholderTextColor="#9CA3AF"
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
                            />
                        </View>

                        {/* Search Suggestions */}
                        {showSuggestions && searchSuggestions.length > 0 && (
                            <View style={{
                                backgroundColor: 'white',
                                marginHorizontal: 20,
                                marginBottom: 10,
                                borderRadius: 8,
                                borderWidth: 1,
                                borderColor: '#E5E7EB',
                                maxHeight: 200,
                                zIndex: 1000
                            }}>
                                {searchSuggestions.map((suggestion, index) => (
                                    <TouchableOpacity
                                        key={index}
                                        onPress={() => {
                                            setSearchQuery(suggestion);
                                            setShowSuggestions(false);
                                        }}
                                        style={{
                                            padding: 12,
                                            borderBottomWidth: index < searchSuggestions.length - 1 ? 1 : 0,
                                            borderBottomColor: '#F3F4F6'
                                        }}
                                    >
                                        <Text style={{ fontSize: 14, color: '#000' }}>{suggestion}</Text>
                                    </TouchableOpacity>
                                ))}
                            </View>
                        )}

                        <View style={{ flex: 1, flexDirection: 'row' }}>
                            {/* Left Side - Filter Categories */}
                            <View style={{
                                width: 120,
                                borderRightWidth: 1,
                                borderRightColor: '#E5E7EB'
                            }}>
                                {['Brand', 'Price', 'Sort'].map((filter) => (
                                    <TouchableOpacity
                                        key={filter}
                                        onPress={() => setSelectedFilter(filter)}
                                        style={{
                                            padding: 15,
                                            borderBottomWidth: 1,
                                            borderBottomColor: '#F3F4F6',
                                            backgroundColor: selectedFilter === filter ? '#F9FAFB' : 'white',
                                            borderLeftWidth: selectedFilter === filter ? 3 : 0,
                                            borderLeftColor: selectedFilter === filter ? '#000' : 'transparent'
                                        }}
                                    >
                                        <Text style={{
                                            fontSize: 14,
                                            color: selectedFilter === filter ? '#000' : '#6B7280',
                                            fontWeight: selectedFilter === filter ? '600' : '400'
                                        }}>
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

                        {/* Bottom Buttons */}
                        <View style={{
                            flexDirection: 'row',
                            padding: 20,
                            borderTopWidth: 1,
                            borderTopColor: '#E5E7EB'
                        }}>
                            <TouchableOpacity
                                onPress={() => {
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
            </Modal>
        </View>
    );
}
