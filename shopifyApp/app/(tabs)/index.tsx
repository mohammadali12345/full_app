import { ScrollView, View, Text, TouchableOpacity, Image, Alert, ActivityIndicator } from 'react-native';
import { useState, useEffect } from 'react';
import { FontAwesome } from '@expo/vector-icons';
import { useRouter, usePathname } from 'expo-router';
import { useAuth } from '@/hooks/useAuth';
import { useCart } from '@/context/CartContext';
import { useWishlist } from '@/context/WishlistContext';
import ToastMessage from '../../components/ToastMessage';
import BannerRow from '../../components/BannerRow';
import { fetchAllCollectionProducts, fetchBanners as fetchBannersApi, fetchCategories as fetchCategoriesApi } from '@/api/shopify';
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

// Collection interface
interface Collection {
  id: string;
  title: string;
  handle: string;
  description: string;
  image: string | null;
  products: Product[];
}

export default function HomeScreen() {
  const router = useRouter();
  const pathname = usePathname();
  const [toastVisible, setToastVisible] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [products, setProducts] = useState<Product[]>([]);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [loading, setLoading] = useState(true);
  const [initialLoadComplete, setInitialLoadComplete] = useState(false);
  const { user, loading: authLoading } = useAuth();
  const { cart, addToCart } = useCart();
  const { addToWishlist, isInWishlist } = useWishlist();

  const [categories, setCategories] = useState<string[]>([]);
  const [selectedCategory, setSelectedCategory] = useState('Home');
  const [banners, setBanners] = useState<any[]>([]);
  const [bannersLoading, setBannersLoading] = useState(true);

  // Lazy loading state
  const [visibleCollectionsCount, setVisibleCollectionsCount] = useState(2); // Start with 2 collections
  const [visibleBannersCount, setVisibleBannersCount] = useState(1); // Start with 1 banner
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [productsPerCollection, setProductsPerCollection] = useState(3); // Keep at 3 - standard for mobile apps

  // Progressive loading: banners first (fast), then categories, then products
  useEffect(() => {
    if (authLoading) return;

    const loadData = async () => {
      setLoading(true);
      try {
        // Step 1: Load banners first (fastest, visual feedback)
        await fetchBanners();

        // Step 2: Load categories (needed for navigation) - load 6 collections initially for homepage
        await fetchCollections(3, 6);

        // Step 3: Load initial products (limited to 12 for faster load)
        await fetchProducts();
      } catch (error) {
        // Error logged via error boundary and Sentry
      } finally {
        setInitialLoadComplete(true);
        setLoading(false);

        // Progressive loading: Load more collections after initial render
        setTimeout(async () => {
          // Load more collections (up to 6 total)
          try {
            const currentCollections = await new Promise<Collection[]>((resolve) => {
              setCollections(current => {
                resolve(current);
                return current;
              });
            });
            // Already loaded 6 collections initially, no need to load more
          } catch (err) {
            logger.error('Error loading more collections:', err);
          }
        }, 1000);
      }
    };

    loadData();
  }, [authLoading, user]);

  // Handle scroll to load more content
  const handleScroll = (event: any) => {
    const { layoutMeasurement, contentOffset, contentSize } = event.nativeEvent;
    const paddingToBottom = 1000; // Load more when 1000px from bottom

    // Check if user scrolled near bottom
    if (layoutMeasurement.height + contentOffset.y >= contentSize.height - paddingToBottom) {
      loadMoreContent();
    }
  };

  // Load more collections and banners as user scrolls
  const loadMoreContent = async () => {
    if (isLoadingMore || !initialLoadComplete) return;

    setIsLoadingMore(true);

    // Simulate a small delay for smooth UX
    await new Promise(resolve => setTimeout(resolve, 300));

    // Load more collections (2 at a time)
    if (visibleCollectionsCount < collections.length) {
      setVisibleCollectionsCount(prev => Math.min(prev + 2, collections.length));
    }

    // Load more banners (1 at a time)
    if (visibleBannersCount < banners.length && visibleBannersCount < 3) {
      setVisibleBannersCount(prev => Math.min(prev + 1, Math.min(banners.length, 3)));
    }

    setIsLoadingMore(false);
  };

  const fetchProducts = async () => {
    try {
      // Request only 12 products initially for faster loading
      const data = await fetchAllCollectionProducts(12, undefined);

      let productsArray;
      if (Array.isArray(data)) {
        productsArray = data;
      } else if (data?.products && Array.isArray(data.products)) {
        productsArray = data.products;
      } else if (data?.value && Array.isArray(data.value)) {
        productsArray = data.value;
      } else {
        logger.error('Invalid API response structure:', data);
        if (initialLoadComplete) {
          setProducts(mockProducts);
        }
        return;
      }

      // Use all products returned (already limited to 20 from backend)
      const limitedProducts = productsArray;

      const transformedProducts = limitedProducts.map((product: any) => {
        let imageUrl = product.image;
        if (!imageUrl || imageUrl === 'undefined' || imageUrl === 'null') {
          imageUrl = 'https://via.placeholder.com/300x300?text=No+Image';
        }

        return {
          id: product.id,
          title: product.title,
          price: product.price,
          image: imageUrl,
          category: product.category || 'Featured',
          isNew: false,
          variantId: product.variantId,
          availableForSale: product.availableForSale,
          variants: product.variants
        };
      });

      setProducts(transformedProducts);
    } catch (error) {
      logger.error('Error fetching products:', error);
      if (initialLoadComplete) {
        setProducts(mockProducts);
      }
    }
  };

  const fetchCollections = async (productsCount: number = 3, collectionsLimit: number = 6) => {
    try {
      // Request with query params - fetch ALL collections to find our specific ones
      const data = await fetchCategoriesApi(productsCount, 250); // Fetch up to 250 to get all collections
      logger.log(`[fetchCollections] Received data:`, { productsCount, collectionsLimit, dataLength: Array.isArray(data) ? data.length : 'not array' });

      const collectionsData = Array.isArray(data)
        ? data
        : data?.collections?.edges?.map((edge: any) => edge.node) ?? [];

      logger.log(`[fetchCollections] Processed collections:`, collectionsData.length);
      // Log ALL collections with their handles to find the exact ones
      const allCollectionInfo = collectionsData.map((c: any) => `${c.title} (handle: ${c.handle})`).join('\n');
      console.log(`[fetchCollections] ===== ALL COLLECTIONS FROM STORE =====`);
      console.log(allCollectionInfo);
      console.log(`[fetchCollections] ======================================`);

      // Define the 6 collections you want to show on homepage (in order)
      // Use collection handles (URL slugs) for reliable matching
      const targetCollections = [
        { displayName: 'New Arrivals', handles: ['new-arrivals'] },
        { displayName: 'Celimax', handles: ['celimax'] },
        { displayName: 'Eqqualberry', handles: ['eqqualberry', 'eqqual-berry'] },
        { displayName: 'Skin1004', handles: ['skin1004'] }, // From image: collections/skin1004
        { displayName: 'K-Secret', handles: ['k-secret', 'ksecret'] },
        { displayName: 'Medicube', handles: ['medicube'] }
      ];

      // Filter and order collections by handle (most reliable)
      const filteredCollections = targetCollections
        .map(({ displayName, handles }) => {
          // Find collection by handle (exact match)
          const found = collectionsData.find((collection: any) => {
            const collectionHandle = (collection.handle || '').toLowerCase().trim();
            return handles.some(handle => collectionHandle === handle.toLowerCase().trim());
          });

          if (found) {
            logger.log(`[fetchCollections] ✅ Found "${found.title}" (handle: ${found.handle}) → Display as "${displayName}"`);
            return {
              ...found,
              displayTitle: displayName
            };
          } else {
            // Try to find by title if handle doesn't match
            const foundByTitle = collectionsData.find((collection: any) => {
              const title = (collection.title || '').toLowerCase();
              const displayLower = displayName.toLowerCase();
              return title.includes(displayLower) || displayLower.includes(title.replace(/[^a-z0-9]/g, ''));
            });

            if (foundByTitle) {
              logger.log(`[fetchCollections] ✅ Found by title "${foundByTitle.title}" (handle: ${foundByTitle.handle}) → Display as "${displayName}"`);
              return {
                ...foundByTitle,
                displayTitle: displayName
              };
            }

            logger.log(`[fetchCollections] ❌ Not found: "${displayName}" (searched handles: ${handles.join(', ')})`);
          }
          return null;
        })
        .filter(Boolean)
        .slice(0, 6);

      logger.log(`[fetchCollections] Filtered to target collections:`, filteredCollections.length);
      logger.log(`[fetchCollections] Found collections:`, filteredCollections.map((c: any) => `${c.title} (handle: ${c.handle})`));

      // Debug: Log all available collection titles to help identify the correct names
      if (filteredCollections.length < targetCollections.length) {
        logger.log(`[fetchCollections] Available collections in store:`, collectionsData.slice(0, 20).map((c: any) => `${c.title} (handle: ${c.handle})`));
      }

      // If we didn't find enough target collections, use all available collections (up to 6)
      const collectionsToUse = filteredCollections.length > 0
        ? filteredCollections
        : collectionsData.slice(0, 6);

      logger.log(`[fetchCollections] Using ${collectionsToUse.length} collections`);

      // Transform collections data - use displayTitle if available, otherwise use original title
      const transformedCollections = collectionsToUse.map((collection: any) => ({
        id: collection.id,
        title: collection.displayTitle || collection.title, // Use target name for display
        handle: collection.handle,
        description: collection.description,
        image: collection.image?.url || null,
        products: collection.products?.edges?.map((edge: any) => {
          const imageUrl = edge.node.images?.edges?.[0]?.node?.url;
          return {
            id: edge.node.id,
            title: edge.node.title,
            price: `$${edge.node.priceRange?.minVariantPrice?.amount || '0.00'}`,
            image: imageUrl && imageUrl !== 'undefined' && imageUrl !== 'null'
              ? imageUrl
              : 'https://via.placeholder.com/300x300?text=No+Image',
            category: collection.title,
            isNew: false,
            availableForSale: edge.node.availableForSale,
            variantId: edge.node.variants?.edges?.[0]?.node?.id || null, // Will be validated when adding to cart
            variants: edge.node.variants?.edges?.map((variantEdge: any) => ({
              id: variantEdge.node.id,
              title: variantEdge.node.title || 'Default Title',
              price: {
                amount: variantEdge.node.price?.amount || "0.00",
                currencyCode: variantEdge.node.price?.currencyCode || "USD"
              },
              availableForSale: variantEdge.node.availableForSale
            })) || []
          };
        }) ?? []
      }));

      // Merge with existing collections (avoid duplicates) or replace if empty
      setCollections(current => {
        let updatedCollections;
        if (current.length === 0) {
          updatedCollections = transformedCollections;
        } else {
          const existingIds = new Set(current.map(c => c.id));
          const newCollections = transformedCollections.filter((c: any) => !existingIds.has(c.id));
          updatedCollections = [...current, ...newCollections];
        }

        // Update categories based on all collections (for horizontal scroll)
        const categoryNames = updatedCollections.map((collection: any) => collection.title);
        setCategories(['Home', ...categoryNames]);

        return updatedCollections;
      });
    } catch (error) {
      logger.error('Error fetching collections:', error);
    }
  };

  const fetchBanners = async () => {
    // Prevent multiple simultaneous calls
    if (banners.length > 0) {
      return; // Already have banners
    }

    try {
      setBannersLoading(true);

      const bannerFiles = await fetchBannersApi();

      const imageBanners = (Array.isArray(bannerFiles) ? bannerFiles : [])
        .filter((file: any) =>
          file?.content_type?.startsWith('image/') &&
          file?.url
        )
        .map((file: any, index: number) => ({
          id: file.id || `banner-${index}`,
          image: file.url, // Store image URL for BannerRow
          title: file.alt || 'Special Offer',
          subtitle: 'SHOP NOW',
          gradient: ['from-pink-100 to-purple-100', 'from-blue-100 to-green-100', 'from-purple-100 to-pink-100'][index % 3],
          action: 'SHOP NOW'
        }));

      if (imageBanners.length === 0) {
        setBanners([
          {
            id: '1',
            title: 'SHOP YVES SAINT-LAURENT & RECEIVE A GIFT ✨🤍',
            subtitle: 'SHOP NOW',
            gradient: 'from-pink-100 to-purple-100',
            action: 'SHOP NOW'
          },
          {
            id: '2',
            title: 'NEW SKINCARE COLLECTION',
            subtitle: 'DISCOVER',
            gradient: 'from-blue-100 to-green-100',
            action: 'EXPLORE'
          },
          {
            id: '3',
            title: 'PREMIUM BEAUTY ESSENTIALS',
            subtitle: 'LUXURY',
            gradient: 'from-purple-100 to-pink-100',
            action: 'SHOP LUXURY'
          }
        ]);
      } else {
        setBanners(imageBanners);
      }
    } catch (error) {
      // Silently use fallback banners for expected API failures
      // Using fallback banners (API error)
      setBanners([
        {
          id: '1',
          title: 'SHOP YVES SAINT-LAURENT & RECEIVE A GIFT ✨🤍',
          subtitle: 'SHOP NOW',
          gradient: 'from-pink-100 to-purple-100',
          action: 'SHOP NOW'
        },
        {
          id: '2',
          title: 'NEW SKINCARE COLLECTION',
          subtitle: 'DISCOVER',
          gradient: 'from-blue-100 to-green-100',
          action: 'EXPLORE'
        },
        {
          id: '3',
          title: 'PREMIUM BEAUTY ESSENTIALS',
          subtitle: 'LUXURY',
          gradient: 'from-purple-100 to-pink-100',
          action: 'SHOP LUXURY'
        }
      ]);
    } finally {
      setBannersLoading(false);
    }
  };

  // Mock products data (fallback)
  const mockProducts: Product[] = [
    {
      id: '1',
      title: 'Yves Saint Laurent Libre Flowers & Flame...',
      price: '$143.17',
      image: 'https://images.unsplash.com/photo-1541643600914-78b084683601?w=300&h=300&fit=crop',
      category: 'Featured',
      isNew: false,
      availableForSale: true,
      variantId: 'gid://shopify/ProductVariant/1',
      variants: [{
        id: 'gid://shopify/ProductVariant/1',
        title: 'Default Title',
        price: { amount: '143.17', currencyCode: 'USD' },
        availableForSale: true
      }]
    },
    {
      id: '2',
      title: 'Yves Saint-Laurent The Inks Matte',
      price: '$55.96',
      image: 'https://images.unsplash.com/photo-1583241475887-9467c4378f80?w=300&h=300&fit=crop',
      category: 'Featured',
      isNew: false,
      availableForSale: true,
      variantId: 'gid://shopify/ProductVariant/2',
      variants: [{
        id: 'gid://shopify/ProductVariant/2',
        title: 'Default Title',
        price: { amount: '55.96', currencyCode: 'USD' },
        availableForSale: true
      }]
    },
    {
      id: '3',
      title: 'Chanel No. 5 Eau de Parfum',
      price: '$125.00',
      image: 'https://images.unsplash.com/photo-1541643600914-78b084683601?w=300&h=300&fit=crop',
      category: 'New Arrivals',
      isNew: true,
      availableForSale: true,
      variantId: 'gid://shopify/ProductVariant/3',
      variants: [{
        id: 'gid://shopify/ProductVariant/3',
        title: 'Default Title',
        price: { amount: '125.00', currencyCode: 'USD' },
        availableForSale: true
      }]
    },
    {
      id: '4',
      title: 'Dior Rouge Lipstick',
      price: '$38.00',
      image: 'https://images.unsplash.com/photo-1583241475887-9467c4378f80?w=300&h=300&fit=crop',
      category: 'New Arrivals',
      isNew: true,
      availableForSale: true,
      variantId: 'gid://shopify/ProductVariant/4',
      variants: [{
        id: 'gid://shopify/ProductVariant/4',
        title: 'Default Title',
        price: { amount: '38.00', currencyCode: 'USD' },
        availableForSale: true
      }]
    },
    {
      id: '5',
      title: 'Tom Ford Black Orchid',
      price: '$95.00',
      image: 'https://images.unsplash.com/photo-1556228720-195a672e8a03?w=300&h=300&fit=crop',
      category: 'New Arrivals',
      isNew: true,
      availableForSale: true,
      variantId: 'gid://shopify/ProductVariant/5',
      variants: [{
        id: 'gid://shopify/ProductVariant/5',
        title: 'Default Title',
        price: { amount: '95.00', currencyCode: 'USD' },
        availableForSale: true
      }]
    },
    {
      id: '6',
      title: 'La Mer The Moisturizing Cream',
      price: '$350.00',
      image: 'https://images.unsplash.com/photo-1620916566398-39f1143ab7be?w=300&h=300&fit=crop',
      category: 'Skincare',
      isNew: false,
      availableForSale: true,
      variantId: 'gid://shopify/ProductVariant/6',
      variants: [{
        id: 'gid://shopify/ProductVariant/6',
        title: 'Default Title',
        price: { amount: '350.00', currencyCode: 'USD' },
        availableForSale: true
      }]
    },
    {
      id: '7',
      title: 'Estée Lauder Advanced Night Repair',
      price: '$78.00',
      image: 'https://images.unsplash.com/photo-1571019613454-1cb2f99b2d8b?w=300&h=300&fit=crop',
      category: 'Skincare',
      isNew: false,
      availableForSale: true,
      variantId: 'gid://shopify/ProductVariant/7',
      variants: [{
        id: 'gid://shopify/ProductVariant/7',
        title: 'Default Title',
        price: { amount: '78.00', currencyCode: 'USD' },
        availableForSale: true
      }]
    }
  ];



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
        logger.error(
          `[Home] Unable to resolve variant ID for product ${product.title}`,
          product
        );
        Alert.alert(
          'Product Error',
          'This product is missing required information. Please try again later or contact support.'
        );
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

  const getProductsForCategory = (category: string): Product[] => {
    if (products.length === 0) return [];

    switch (category) {
      case 'New Arrivals':
        return products.filter(p => p.category === 'New Arrivals' || p.isNew);
      case 'Skincare':
        return products.filter(p => p.category === 'Skincare');
      case 'Women':
        return products.filter(p => p.category === 'Women');
      case 'Men':
        return products.filter(p => p.category === 'Men');
      case 'Kids':
        return products.filter(p => p.category === 'Kids');
      case 'Makeup':
        return products.filter(p => p.category === 'Makeup');
      default:
        return products.filter(p => p.category === 'Featured');
    }
  };

  const isInCart = (productId: string) => {
    return cart.some(item => item.id === productId);
  };


  // Render collection section
  const renderCollection = (collection: any) => (
    <View key={collection.id} className="px-4 mb-6">
      <View className="flex-row items-center justify-between mb-4">
        <Text className="text-lg font-bold text-black">{collection.title}</Text>
        <TouchableOpacity onPress={() => router.push({
          pathname: '/collection/[handle]' as const,
          params: { handle: collection.handle }
        })}>
          <Text className="text-purple-600 font-semibold">View All</Text>
        </TouchableOpacity>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        {collection.products.slice(0, productsPerCollection).map((product: any) => (
          <TouchableOpacity
            key={product.id}
            className="mr-4 w-48"
            onPress={() => router.push({ pathname: '/(tabs)/product-details', params: { id: product.id, from: 'home', returnTo: pathname } })}
          >
            <View className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4">
              <View className="relative mb-3">
                <Image
                  source={{ uri: product.image }}
                  className="w-full h-40 rounded-xl"
                  resizeMode="cover"
                // Removed console.logs for better performance
                />
                {/* Out of Stock Label */}
                {!product.availableForSale && (
                  <View className="absolute top-2 left-1/2 transform -translate-x-1/2 bg-black rounded-full px-3 py-1">
                    <Text className="text-white text-xs font-bold">Out of Stock</Text>
                  </View>
                )}
                {/* Heart Icon */}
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
                {/* Cart Icon */}
                <TouchableOpacity
                  onPress={(e) => {
                    e.stopPropagation();
                    handleAddToCart(product);
                  }}
                  className="absolute top-2 right-2 w-8 h-8 bg-white rounded-full items-center justify-center shadow-sm"
                >
                  <FontAwesome name="shopping-cart" size={16} color="#000" />
                </TouchableOpacity>
              </View>
              <Text className="text-sm font-medium text-black mb-1" numberOfLines={2}>
                {product.title}
              </Text>
              <Text className="text-lg font-bold text-black">{product.price}</Text>
            </View>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  );

  // Render banner
  const renderBanner = (banner: any) => (
    <View key={banner.id} className="mx-4 mb-6">
      <View className={`bg-gradient-to-r ${banner.gradient} rounded-2xl p-6`}>
        <Text className="text-sm text-gray-600 mb-2">{banner.subtitle}</Text>
        <Text className="text-xl font-bold text-black mb-4">
          {banner.title}
        </Text>
        <TouchableOpacity className="bg-black rounded-full py-3 px-6 self-start">
          <Text className="text-white font-semibold">{banner.action}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  // Render loading banner
  const renderLoadingBanner = () => (
    <View className="mx-4 mb-6">
      <View className="bg-gray-100 rounded-2xl p-6">
        <View className="h-4 bg-gray-300 rounded mb-2 w-20"></View>
        <View className="h-6 bg-gray-300 rounded mb-4 w-48"></View>
        <View className="h-10 bg-gray-300 rounded-full w-24"></View>
      </View>
    </View>
  );



  // Show content progressively - don't block UI while loading
  // Only show full loading screen on very first load
  const isFirstLoad = loading && !initialLoadComplete && products.length === 0 && collections.length === 0;

  if (isFirstLoad) {
    return (
      <View className="flex-1 justify-center items-center bg-white">
        <ActivityIndicator size="large" color="#7C3AED" />
        <Text className="text-gray-500 mt-4">Loading...</Text>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-white">
      <ToastMessage visible={toastVisible} message={toastMessage} />

      <ScrollView
        className="flex-1 bg-white"
        onScroll={handleScroll}
        scrollEventThrottle={400}
      >
        {/* Header */}
        <View className="flex-row items-center justify-between px-4 pt-12 pb-4">
          <View className="flex-row items-center">
            {router.canGoBack() && (
              <TouchableOpacity onPress={() => router.back()}>
                <FontAwesome name="arrow-left" size={20} color="#000" />
              </TouchableOpacity>
            )}
          </View>
          <View className="items-center">
            <Text className="text-3xl font-bold text-black tracking-wide">basket.</Text>
          </View>
          <TouchableOpacity onPress={() => router.push('/(tabs)/cart')}>
            <FontAwesome name="shopping-bag" size={20} color="#000" />
            {cart.length > 0 && (
              <View className="absolute -top-2 -right-2 bg-red-500 rounded-full w-5 h-5 items-center justify-center">
                <Text className="text-white text-xs font-bold">{cart.length}</Text>
              </View>
            )}
          </TouchableOpacity>
        </View>

        {/* Search Bar */}
        <TouchableOpacity
          onPress={() => router.push('/search')}
          className="flex-row items-center bg-gray-50 rounded-full px-4 py-3 mx-4 mb-6"
          style={{ height: 50 }}
        >
          <FontAwesome name="search" size={18} color="#9CA3AF" style={{ marginRight: 12 }} />
          <Text className="text-gray-400 text-base">What are you looking for?</Text>
        </TouchableOpacity>

        {/* Category Navigation */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} className="px-4 mb-6">
          {categories.length > 0 ? (
            categories.map((category) => {
              const collection = collections.find(c => c.title === category);
              return (
                <TouchableOpacity
                  key={category}
                  onPress={() => {
                    if (category === 'Home') {
                      setSelectedCategory(category);
                    } else if (collection) {
                      router.push({
                        pathname: '/collection/[handle]' as const,
                        params: { handle: collection.handle }
                      });
                    }
                  }}
                  className={`mr-6 pb-2 ${selectedCategory === category ? 'border-b-2 border-black' : ''}`}
                >
                  <Text className={`text-base font-medium ${selectedCategory === category ? 'text-black' : 'text-gray-500'}`}>
                    {category}
                  </Text>
                </TouchableOpacity>
              );
            })
          ) : (
            // Loading state for categories
            ['Home', 'Loading...', 'Loading...', 'Loading...'].map((category, index) => (
              <TouchableOpacity
                key={index}
                disabled={category === 'Loading...'}
                className={`mr-6 pb-2 ${selectedCategory === category ? 'border-b-2 border-black' : ''}`}
              >
                <Text className={`text-base font-medium ${selectedCategory === category ? 'text-black' : 'text-gray-500'}`}>
                  {category}
                </Text>
              </TouchableOpacity>
            ))
          )}
        </ScrollView>

        {/* Dynamic Content: Lazy loaded - Banner → 2 Collections → Banner → 2 Collections → Banner → 2 Collections */}
        {/* First Banner - Always visible if we have banners */}
        {banners.length > 0 && visibleBannersCount >= 1 && (
          <BannerRow count={1} startIndex={0} banners={banners} />
        )}

        {/* Show collections */}
        {collections.length >= 2 && (
          <>
            {/* First 2 Collections - Always visible */}
            {collections.slice(0, Math.min(visibleCollectionsCount, 2)).map(renderCollection)}

            {/* Second Banner - Load when user scrolls */}
            {banners.length > 1 && visibleBannersCount >= 2 && visibleCollectionsCount >= 2 && (
              <BannerRow count={1} startIndex={1} banners={banners} />
            )}

            {/* Next 2 Collections - Load when user scrolls */}
            {visibleCollectionsCount >= 4 && collections.slice(2, 4).map(renderCollection)}

            {/* Third Banner - Load when user scrolls */}
            {banners.length > 2 && visibleBannersCount >= 3 && visibleCollectionsCount >= 4 && (
              <BannerRow count={1} startIndex={2} banners={banners} />
            )}

            {/* Final 2 Collections - Load when user scrolls */}
            {visibleCollectionsCount >= 6 && collections.slice(4, 6).map(renderCollection)}
          </>
        )}

        {/* Fallback: Show available collections if less than 2 - with lazy loading */}
        {collections.length > 0 && collections.length < 2 && (
          <>
            {/* Available Collections - lazy loaded */}
            {collections.map(renderCollection)}
          </>
        )}

        {/* Loading indicator when loading more */}
        {isLoadingMore && (
          <View className="py-4 items-center">
            <ActivityIndicator size="small" color="#7C3AED" />
            <Text className="text-gray-500 text-sm mt-2">Loading more...</Text>
          </View>
        )}

        {/* Fallback: Featured Products if no collections */}
        {collections.length === 0 && (
          <View className="px-4 mb-6">
            <View className="flex-row items-center justify-between mb-4">
              <Text className="text-lg font-bold text-black">Featured Products</Text>
              <TouchableOpacity onPress={() => router.push('/(tabs)/categories')}>
                <Text className="text-purple-600 font-semibold">View All Categories</Text>
              </TouchableOpacity>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {getProductsForCategory(selectedCategory).map((product) => (
                <View key={product.id} className="mr-4 w-48">
                  <View className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4">
                    <View className="relative mb-3">
                      <Image
                        source={{ uri: product.image }}
                        className="w-full h-40 rounded-xl"
                        resizeMode="cover"
                      // Removed console.logs for better performance
                      />
                      <TouchableOpacity
                        onPress={() => handleWishlist(product)}
                        className="absolute top-2 right-2 w-8 h-8 bg-white rounded-full items-center justify-center shadow-sm"
                      >
                        <FontAwesome name="heart-o" size={16} color="#EF4444" />
                      </TouchableOpacity>
                    </View>
                    <Text className="text-sm font-medium text-black mb-1" numberOfLines={2}>
                      {product.title}
                    </Text>
                    <Text className="text-lg font-bold text-black">{product.price}</Text>
                    <TouchableOpacity
                      onPress={() => handleAddToCart(product)}
                      className="mt-3 bg-black rounded-lg py-2 px-3"
                    >
                      <Text className="text-white text-center font-semibold text-sm">
                        {isInCart(product.id) ? 'VIEW CART' : 'ADD TO CART'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
            </ScrollView>
          </View>
        )}

        {/* Support Banner */}
        <View className="mx-4 mb-8">
          <View className="bg-pink-50 rounded-2xl p-6">
            <Text className="text-gray-800 text-sm font-medium mb-2">
              SHOP & SUPPORT: 5% OF YOUR TOTAL FROM SELECT BRANDS GOES TO Barbara Nassar Association
            </Text>
            <View className="flex-row items-center justify-between">
              <View className="flex-row items-center">
                <Text className="text-gray-800 text-xs font-bold mr-2">basket.</Text>
                <Text className="text-gray-800 text-xs">Barbara Nassar</Text>
              </View>
              <View className="w-12 h-12 bg-white rounded-full items-center justify-center">
                <FontAwesome name="heart" size={20} color="#EF4444" />
              </View>
            </View>
          </View>
        </View>

        {/* Bottom Spacing for Better Clickability */}
        <View className="h-20" />
      </ScrollView>
    </View>
  );
}
