import {
  View,
  Text,
  ScrollView,
  Image,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Modal,
} from 'react-native';
import { useRouter, useLocalSearchParams, usePathname } from 'expo-router';
import { useEffect, useState } from 'react';
import { fetchProductsWithFilters } from '../../api/shopify';
import { useCart } from '../../context/CartContext';
import { useWishlist } from '../../context/WishlistContext';
import { logger } from '@/utils/logger';
import { FontAwesome } from '@expo/vector-icons';
import ToastMessage from '../../components/ToastMessage';
import BackButton from '../../components/BackButtons';



type Filters = {
  priceRange: [number, number];
  category: string;
  tags: string[];
  rating: number;
};

export default function ProductListScreen() {
  const router = useRouter();
  const pathname = usePathname();
  const { section, title, returnTo } = useLocalSearchParams();
  const safeTitle = Array.isArray(title) ? title[0] : title;
  const { addToCart } = useCart();
  const { addToWishlist, removeFromWishlist, isInWishlist } = useWishlist();

  const [products, setProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [showFilters, setShowFilters] = useState(false);

  const [filters, setFilters] = useState<Filters>({
    priceRange: [0, 999],
    category: '',
    tags: [],
    rating: 0,
  });

  useEffect(() => {
    resetAndLoad();
  }, [section, filters]);

  const resetAndLoad = () => {
    setProducts([]);
    setPage(1);
    setHasMore(true);
    loadProducts(1);
  };

  const loadProducts = async (currentPage = 1) => {
    if (!section || !hasMore) return;
    setLoading(true);
    try {
      const data = await fetchProductsWithFilters(section as string, filters);
      if (data.length === 0) {
        setHasMore(false);
      } else {
        setProducts((prev) =>
          currentPage === 1 ? data : [...prev, ...data]
        );
        setPage(currentPage + 1);
      }
    } catch (e) {
      Alert.alert('Error', 'Failed to load products');
    }
    setLoading(false);
  };

  const handleWishlist = async (product: any) => {
    try {
      if (isInWishlist(product.id)) {
        await removeFromWishlist(product.id);
        Alert.alert('Success', 'Removed from Wishlist');
      } else {
        await addToWishlist({
          productGid: product.id,
          title: product.title,
          price: `$${typeof product.price === 'number'
            ? product.price.toFixed(2)
            : parseFloat(product.price?.replace('$', '') || '0').toFixed(2)}`,
          imageUrl: product.imageUrl || 'https://via.placeholder.com/150',
        });
        Alert.alert('Success', 'Added to Wishlist');
      }
    } catch (error: any) {
      logger.error('Wishlist error:', error);
      if (error?.message === 'auth_required') {
        Alert.alert('Login Required', 'Please sign in to use wishlist');
        router.push('/login');
        return;
      }
      Alert.alert('Error', 'Failed to update wishlist');
    }
  };

  return (
    <>
      <ScrollView className="flex-1 bg-white p-4">

        <View className="flex-row justify-between items-center mb-4">
          <View className="flex-row items-center">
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
              className="mr-3"
              activeOpacity={0.3}
            >
              <FontAwesome name="arrow-left" size={28} color="#000" />
            </TouchableOpacity>
            {safeTitle && <Text className="text-lg font-semibold text-gray-800">{safeTitle}</Text>}
          </View>
          <TouchableOpacity onPress={() => setShowFilters(true)}>
            <FontAwesome name="sliders" size={20} color="#333" />
          </TouchableOpacity>
        </View>

        <View className="flex-row flex-wrap justify-between">
          {products.map((item, index) => {
            const price =
              typeof item.price === 'number'
                ? item.price.toFixed(2)
                : parseFloat(item.price?.replace('$', '') || '0').toFixed(2);
            const image = item.imageUrl || 'https://via.placeholder.com/150';

            return (
              <View
                key={item.id || index}
                className="w-[48%] bg-white rounded-xl p-2 mb-4 border border-gray-200"
              >
                <TouchableOpacity
                  onPress={() =>
                    router.push({
                      pathname: '/(tabs)/product-details',
                      params: { id: item.id, from: 'product-list', returnTo: pathname },
                    })
                  }
                >
                  <View style={{ position: 'relative' }}>
                    <Image
                      source={{ uri: image }}
                      className="w-full h-32 rounded-lg mb-2"
                      resizeMode="cover"
                    />
                    {/* Heart Icon */}
                    <TouchableOpacity
                      onPress={(e) => {
                        e.stopPropagation();
                        handleWishlist(item);
                      }}
                      style={{
                        position: 'absolute',
                        top: 8,
                        right: 8,
                        backgroundColor: 'rgba(255, 255, 255, 0.9)',
                        borderRadius: 20,
                        padding: 8,
                        shadowColor: '#000',
                        shadowOpacity: 0.1,
                        shadowRadius: 4,
                        elevation: 3
                      }}
                      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    >
                      <FontAwesome
                        name={isInWishlist(item.id) ? "heart" : "heart-o"}
                        size={16}
                        color={isInWishlist(item.id) ? "#ef4444" : "#666"}
                      />
                    </TouchableOpacity>
                  </View>
                  <Text className="font-bold text-center" numberOfLines={2}>
                    {item.title}
                  </Text>
                  <Text className="text-center text-gray-600 mb-2">
                    ${price}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => {
                    // Extract the actual variant ID from the product data
                    let variantId = item.variantId;

                    // If variantId is not available, try to get it from the product's variants array
                    if (!variantId && item.variants && item.variants.length > 0) {
                      variantId = item.variants[0].id;
                    }

                    // If still no variant ID, we can't add to cart
                    if (!variantId) {
                      Alert.alert('Error', 'Product variant information is missing. Cannot add to cart.');
                      return;
                    }

                    addToCart({
                      id: item.id,
                      title: item.title,
                      price: `$${price}`,
                      imageUrl: image,
                      quantity: 1,
                      variantId: variantId // Use the actual variant ID
                    });

                    setToastVisible(false); // reset first
                    setTimeout(() => setToastVisible(true), 50); // then show
                  }}
                  className="bg-black py-2 rounded-lg"
                >
                  <Text className="text-white text-center">Add to Cart</Text>
                </TouchableOpacity>
              </View>
            );
          })}
        </View>

        {hasMore && (
          <TouchableOpacity
            onPress={() => loadProducts()}
            style={{
              backgroundColor: '#4F46E5', // indigo-600 like toast icon
              paddingVertical: 12,
              borderRadius: 12,
              marginTop: 8,
              marginBottom: 40,
            }}
          >
            <Text style={{ color: 'white', textAlign: 'center', fontWeight: '600', fontSize: 16 }}>
              {loading ? 'Loading...' : 'Load More'}
            </Text>
          </TouchableOpacity>
        )}
      </ScrollView>

      {/* Filter Modal */}
      <Modal visible={showFilters} animationType="slide" transparent={true}>
        <View style={{ flex: 1, backgroundColor: '#fff', padding: 20 }}>
          <Text style={{ fontSize: 18, fontWeight: 'bold', marginBottom: 10 }}>
            Filter Options
          </Text>

          <Text style={{ fontWeight: 'bold' }}>Price Range</Text>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            {/* $0 - $25 */}
            <TouchableOpacity
              onPress={() => setFilters({ ...filters, priceRange: [0, 25] })}
              style={{
                padding: 6,
                borderWidth: 1,
                marginTop: 6,
                backgroundColor:
                  filters.priceRange[0] === 0 && filters.priceRange[1] === 25 ? '#000' : '#fff',
              }}
            >
              <Text
                style={{
                  color:
                    filters.priceRange[0] === 0 && filters.priceRange[1] === 25 ? '#fff' : '#000',
                }}
              >
                $0 - $25
              </Text>
            </TouchableOpacity>

            {/* $25 - $100 */}
            <TouchableOpacity
              onPress={() => setFilters({ ...filters, priceRange: [25, 100] })}
              style={{
                padding: 6,
                borderWidth: 1,
                marginTop: 6,
                backgroundColor:
                  filters.priceRange[0] === 25 && filters.priceRange[1] === 100 ? '#000' : '#fff',
              }}
            >
              <Text
                style={{
                  color:
                    filters.priceRange[0] === 25 && filters.priceRange[1] === 100 ? '#fff' : '#000',
                }}
              >
                $25 - $100
              </Text>
            </TouchableOpacity>

            {/* $100+ */}
            <TouchableOpacity
              onPress={() => setFilters({ ...filters, priceRange: [100, 999] })}
              style={{
                padding: 6,
                borderWidth: 1,
                marginTop: 6,
                backgroundColor:
                  filters.priceRange[0] === 100 && filters.priceRange[1] === 999 ? '#000' : '#fff',
              }}
            >
              <Text
                style={{
                  color:
                    filters.priceRange[0] === 100 && filters.priceRange[1] === 999 ? '#fff' : '#000',
                }}
              >
                $100+
              </Text>
            </TouchableOpacity>
          </View>

          <Text style={{ marginTop: 20, fontWeight: 'bold' }}>Category</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {['Makeup', 'Skincare', 'Fragrance'].map((cat) => (
              <TouchableOpacity
                key={cat}
                onPress={() =>
                  setFilters({
                    ...filters,
                    category: filters.category === cat.toLowerCase() ? '' : cat.toLowerCase()
                  })
                }
                style={{
                  padding: 6,
                  borderWidth: 1,
                  margin: 4,
                  backgroundColor: filters.category === cat.toLowerCase() ? '#000' : '#fff',
                }}
              >
                <Text style={{ color: filters.category === cat.toLowerCase() ? '#fff' : '#000' }}>
                  {cat}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={{ marginTop: 20, fontWeight: 'bold' }}>Tags</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {['New', 'Sale', 'Organic'].map((tag) => {
              const selected = filters.tags.includes(tag.toLowerCase());
              return (
                <TouchableOpacity
                  key={tag}
                  onPress={() => {
                    const newTags = selected
                      ? filters.tags.filter((t) => t !== tag.toLowerCase())
                      : [...filters.tags, tag.toLowerCase()];
                    setFilters({ ...filters, tags: newTags });
                  }}
                  style={{
                    padding: 6,
                    borderWidth: 1,
                    margin: 4,
                    backgroundColor: selected ? '#000' : '#fff',
                  }}
                >
                  <Text style={{ color: selected ? '#fff' : '#000' }}>{tag}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={{ marginTop: 20, fontWeight: 'bold' }}>Minimum Rating</Text>
          <View style={{ flexDirection: 'row', marginTop: 6 }}>
            {[1, 2, 3, 4, 5].map((star) => (
              <TouchableOpacity
                key={star}
                onPress={() => setFilters({ ...filters, rating: star })}
                style={{ marginRight: 6 }}
              >
                <Text style={{ fontSize: 20 }}>{filters.rating >= star ? '⭐' : '☆'}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <TouchableOpacity
            onPress={() => {
              setShowFilters(false);
              resetAndLoad();
            }}
            style={{ marginTop: 30, backgroundColor: '#000', padding: 12, borderRadius: 10 }}
          >
            <Text style={{ color: '#fff', textAlign: 'center' }}>Apply Filters</Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setShowFilters(false)}
            style={{ marginTop: 10, backgroundColor: '#ccc', padding: 12, borderRadius: 10 }}
          >
            <Text style={{ textAlign: 'center' }}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </Modal>
    </>
  );
}
