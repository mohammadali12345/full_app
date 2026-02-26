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
  const { addToWishlist, removeFromWishlist, isInWishlist } = useWishlist();

  const [categories, setCategories] = useState<string[]>([]);
  const [selectedCategory, setSelectedCategory] = useState('Home');
  const [banners, setBanners] = useState<any[]>([]);
  const [bannersLoading, setBannersLoading] = useState(true);

  // Lazy loading state (not used anymore - showing all 6 collections)
  const [visibleCollectionsCount, setVisibleCollectionsCount] = useState(6); // Show all 6 collections
  const [visibleBannersCount, setVisibleBannersCount] = useState(3); // Show all 3 banners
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
      logger.log('[Home] Fetching products...');
      // Request only 12 products initially for faster loading
      const data = await fetchAllCollectionProducts(12, undefined);
      logger.log('[Home] Products API response:', { 
        hasData: !!data, 
        isArray: Array.isArray(data),
        hasProducts: !!data?.products,
        productsLength: data?.products?.length 
      });

      let productsArray;
      if (Array.isArray(data)) {
        productsArray = data;
        logger.log('[Home] Products from array:', productsArray.length);
      } else if (data?.products && Array.isArray(data.products)) {
        productsArray = data.products;
        logger.log('[Home] Products from data.products:', productsArray.length);
      } else if (data?.value && Array.isArray(data.value)) {
        productsArray = data.value;
        logger.log('[Home] Products from data.value:', productsArray.length);
      } else {
        logger.error('[Home] Invalid API response structure:', { 
          dataType: typeof data,
          dataKeys: data ? Object.keys(data) : 'null',
          data: data 
        });
        // Use mock products as fallback
        setProducts(mockProducts);
        return;
      }

      if (!productsArray || productsArray.length === 0) {
        logger.warn('[Home] No products returned from API, using mock products');
        setProducts(mockProducts);
        return;
      }

      // Transform products to match expected format
      const transformedProducts = productsArray.map((product: any) => {
        let imageUrl = product.image;
        if (!imageUrl || imageUrl === 'undefined' || imageUrl === 'null' || imageUrl === '') {
          imageUrl = 'https://via.placeholder.com/300x300?text=No+Image';
        }

        return {
          id: product.id,
          title: product.title || 'Untitled Product',
          price: product.price || '$0.00',
          image: imageUrl,
          category: product.category || product.productType || 'Featured',
          isNew: false,
          variantId: product.variantId,
          availableForSale: product.availableForSale !== false, // Default to true if not specified
          variants: product.variants || []
        };
      });

      logger.log('[Home] Successfully transformed products:', transformedProducts.length);
      setProducts(transformedProducts);
    } catch (error) {
      logger.error('[Home] Error fetching products:', error);
      // Always set mock products on error so user sees something
      setProducts(mockProducts);
    }
  };

  const fetchCollections = async (productsCount: number = 3, collectionsLimit: number = 6) => {
    try {
      // Request with query params - fetch ALL collections to find our specific ones
      const data = await fetchCategoriesApi(productsCount, 250); // Fetch up to 250 to get all collections
      logger.log(`[fetchCollections] Received data:`, { productsCount, collectionsLimit, dataLength: Array.isArray(data) ? data.length : 'not array' });

      let collectionsData;
      if (Array.isArray(data)) {
        collectionsData = data;
      } else if (data?.collections?.edges) {
        collectionsData = data.collections.edges.map((edge: any) => edge.node);
      } else if (data?.collections) {
        collectionsData = Array.isArray(data.collections) ? data.collections : [data.collections];
      } else {
        logger.error('[fetchCollections] Invalid response structure:', data);
        collectionsData = [];
      }

      logger.log(`[fetchCollections] Processed collections:`, collectionsData.length);
      // Log ALL collections with their handles to find the exact ones
      const allCollectionInfo = collectionsData.map((c: any) => `${c.title} (handle: ${c.handle})`).join('\n');
      console.log(`[fetchCollections] ===== ALL COLLECTIONS FROM STORE =====`);
      console.log(allCollectionInfo);
      console.log(`[fetchCollections] ======================================`);

      // Define the 6 collections you want to show on homepage (in order)
      // Use collection handles (URL slugs) for reliable matching
      const targetCollections = [
        { displayName: 'New Arrivals', handles: ['new-arrivals', 'new-arrival'] },
        { displayName: 'Celimax', handles: ['clemax', 'celimax'] },
        { displayName: 'Eqqualberry', handles: ['eqqualberry', 'eqqual-berry', 'equalberry'] },
        { displayName: 'Skin1004', handles: ['skin1004', 'skin-1004'] },
        { displayName: 'K-Secret', handles: ['k-secret', 'ksecret', 'k-secret'] },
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
      const transformedCollections = collectionsToUse.map((collection: any) => {
        logger.log(`[fetchCollections] Processing collection:`, {
          title: collection.title,
          handle: collection.handle,
          hasProducts: !!collection.products,
          productsType: Array.isArray(collection.products) ? 'array' : typeof collection.products,
          productsLength: Array.isArray(collection.products) ? collection.products.length : collection.products?.edges?.length || 0
        });
        
        // Handle products - backend returns products array directly, not edges
        let products = [];
        if (Array.isArray(collection.products)) {
          // Products are already an array (from backend)
          products = collection.products.map((product: any) => {
            const imageUrl = product.image || product.images?.[0]?.url;
            return {
              id: product.id,
              title: product.title,
              price: product.price || `$${product.priceRange?.minVariantPrice?.amount || '0.00'}`,
              image: imageUrl && imageUrl !== 'undefined' && imageUrl !== 'null'
                ? imageUrl
                : 'https://via.placeholder.com/300x300?text=No+Image',
              category: collection.title,
              isNew: false,
              availableForSale: product.availableForSale !== false,
              variantId: product.variantId || product.variants?.[0]?.id || null,
              variants: product.variants || []
            };
          });
        } else if (collection.products?.edges) {
          // Products are in GraphQL edges format
          products = collection.products.edges.map((edge: any) => {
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
              variantId: edge.node.variants?.edges?.[0]?.node?.id || null,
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
          });
        }

        const transformed = {
          id: collection.id,
          title: collection.displayTitle || collection.title,
          handle: collection.handle,
          description: collection.description,
          image: collection.image?.url || collection.image || null,
          products: products || []
        };
        
        logger.log(`[fetchCollections] Transformed collection "${transformed.title}":`, {
          id: transformed.id,
          productsCount: transformed.products.length
        });
        
        return transformed;
      });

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
        // Remove from wishlist
        await removeFromWishlist(product.id);
        // Only show success alert for logged-in users
        if (user) {
          Alert.alert('Removed', 'Item removed from wishlist');
        }
      } else {
        // Add to wishlist
        const wishlistItem = {
          productGid: product.id,
          title: product.title,
          price: product.price,
          imageUrl: product.image,
          availableForSale: product.availableForSale
        };

        await addToWishlist(wishlistItem);
        // Success - item added (either to server or locally for guest users)
        // Only show success alert for logged-in users
        if (user) {
          Alert.alert('Success', 'Item added to wishlist');
        }
        // For guest users, item is saved locally silently
      }
    } catch (error: any) {
      logger.error('Error toggling wishlist:', error);
      // Only show error if it's not an auth/credentials error (those are handled silently)
      if (!error?.message?.includes('auth') && 
          !error?.message?.includes('credentials') && 
          !error?.message?.includes('Invalid credentials')) {
        Alert.alert('Error', 'Failed to update wishlist');
      }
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
  const renderCollection = (collection: any) => {
    if (!collection) {
      return null;
    }
    
    const collectionProducts = collection.products || [];
    logger.log(`[Home] Rendering collection "${collection.title}" with ${collectionProducts.length} products`);
    
    if (collectionProducts.length === 0) {
      logger.warn(`[Home] Collection "${collection.title}" has no products`);
      return null;
    }
    
    return (
      <View key={collection.id} className="px-4 mb-6">
        <View className="flex-row items-center justify-between mb-4">
          <Text className="text-lg font-bold text-black">{collection.title}</Text>
          <TouchableOpacity onPress={() => router.push({
            pathname: '/collection/[handle]' as const,
            params: { handle: collection.handle, returnTo: pathname }
          })}>
            <Text className="text-purple-600 font-semibold">View All</Text>
          </TouchableOpacity>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {collectionProducts.slice(0, productsPerCollection).map((product: any) => (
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
  };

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
              <TouchableOpacity 
                onPress={() => {
                  requestAnimationFrame(() => router.back());
                }}
                activeOpacity={0.3}
              >
                <FontAwesome name="arrow-left" size={28} color="#000" />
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
        {/* Pattern: Banner → 2 Collections → Banner → 2 Collections → Banner → 2 Collections */}
        {/* First Banner */}
        {banners.length > 0 && (
          <BannerRow count={1} startIndex={0} banners={banners} />
        )}

        {/* First 2 Collections: New Arrivals, Celimax */}
        {collections.length >= 2 && collections.slice(0, 2).map(renderCollection)}

        {/* Second Banner */}
        {banners.length > 1 && (
          <BannerRow count={1} startIndex={1} banners={banners} />
        )}

        {/* Next 2 Collections: Eqqualberry, Skin1004 */}
        {collections.length >= 4 && collections.slice(2, 4).map(renderCollection)}

        {/* Third Banner */}
        {banners.length > 2 && (
          <BannerRow count={1} startIndex={2} banners={banners} />
        )}

        {/* Final 2 Collections: K-Secret, Medicube */}
        {collections.length >= 6 && collections.slice(4, 6).map(renderCollection)}

        {/* Fallback: Show message if no products and no collections */}
        {products.length === 0 && collections.length === 0 && !loading && (
          <View className="px-4 mb-6 items-center py-8">
            <Text className="text-gray-500 text-center">No products available at the moment.</Text>
            <TouchableOpacity 
              onPress={() => {
                fetchProducts();
                fetchCollections(3, 6);
              }}
              className="mt-4 bg-purple-600 px-6 py-3 rounded-full"
            >
              <Text className="text-white font-semibold">Retry</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Bottom Spacing for Better Clickability */}
        <View className="h-20" />
      </ScrollView>
    </View>
  );
}
