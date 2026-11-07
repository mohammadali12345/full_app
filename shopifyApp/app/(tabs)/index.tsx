import {
  ScrollView,
  View,
  Text,
  TouchableOpacity,
  Pressable,
  Image,
  Alert,
  ActivityIndicator,
  StyleSheet,
  Platform,
} from 'react-native';
import { useState, useEffect, useRef } from 'react';
import { FontAwesome } from '@expo/vector-icons';
import { useRouter, usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/hooks/useAuth';
import { useCart } from '@/context/CartContext';
import { useWishlist } from '@/context/WishlistContext';
import ToastMessage from '../../components/ToastMessage';
import { HeaderBackButton } from '@/components/HeaderBackButton';
import BannerRow from '../../components/BannerRow';
import { fetchAllCollectionProducts, fetchCategories as fetchCategoriesApi } from '@/api/shopify';
import { HOME_PROMO_BANNERS } from '@/constants/homeBanners';
import { logger } from '@/utils/logger';
import { decideQuickAdd } from '@/utils/variantPricing';
import { resolveVariantId } from '@/utils/variantResolver';
import { APP_SCREEN_BACKGROUND } from '@/constants/appTheme';
import { ProductPriceDisplay } from '@/components/ProductPriceDisplay';
import { formatMoney, formatMoneyFromString } from '@/utils/money';

// Product interface
interface Product {
  id: string;
  title: string;
  price: string;
  compareAtPrice?: string | null;
  priceAmount?: string;
  compareAtPriceAmount?: string | null;
  currencyCode?: string;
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

const HOME_PAD = 20;
/** Visible nudge for icon + label inside the search row (margins alone don’t move content) */
const HOME_SEARCH_INSET_LEFT = 18;
const HOME_BG = APP_SCREEN_BACKGROUND;
const HOME_TEXT = '#111827';
const HOME_MUTED = '#6B7280';
export default function HomeScreen() {
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const [toastVisible, setToastVisible] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [products, setProducts] = useState<Product[]>([]);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [loading, setLoading] = useState(true);
  const [initialLoadComplete, setInitialLoadComplete] = useState(false);
  const { loading: authLoading } = useAuth();
  const { cart, addToCart } = useCart();
  const { addToWishlist, removeFromWishlist, isInWishlist } = useWishlist();

  const [categories, setCategories] = useState<string[]>([]);
  const [selectedCategory, setSelectedCategory] = useState('Home');
  const [banners, setBanners] = useState<any[]>([]);

  const [productsPerCollection, setProductsPerCollection] = useState(4); // Temporary test: 4 products per collection
  const initialLoadStartedRef = useRef(false);
  const collectionsRequestInFlightRef = useRef(false);

  // Progressive loading: banners first (fast), then categories, then products
  useEffect(() => {
    if (authLoading || initialLoadStartedRef.current) return;
    initialLoadStartedRef.current = true;

    const loadData = async () => {
      setLoading(true);
      try {
        // Step 1: Load banners first (fastest, visual feedback)
        await fetchBanners();

        // Step 2: Load categories (needed for navigation) - load homepage collection blocks
        await fetchCollections(4, 7);

        // Step 3: Load initial products (limited to 12 for faster load)
        await fetchProducts();
      } catch (error) {
        // Error logged via error boundary and Sentry
      } finally {
        setInitialLoadComplete(true);
        setLoading(false);
      }
    };

    loadData();
  }, [authLoading]);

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
    if (collectionsRequestInFlightRef.current) return;
    collectionsRequestInFlightRef.current = true;
    try {
      // Request with query params - fetch ALL collections to find our specific ones
      const data = await fetchCategoriesApi(productsCount, 250); // Fetch up to 250 to get all collections
      logger.debug(`[fetchCollections] Received data:`, { productsCount, collectionsLimit, dataLength: Array.isArray(data) ? data.length : 'not array' });

      const collectionsData = Array.isArray(data)
        ? data
        : data?.collections?.edges?.map((edge: any) => edge.node) ?? [];

      logger.debug(`[fetchCollections] Processed collections:`, collectionsData.length);

      // Homepage collection blocks (in order)
      // Use collection handles (URL slugs) for reliable matching
      const targetCollections = [
        { displayName: 'New Arrivals', handles: ['new-arrivals'] },
        { displayName: 'Celimax', handles: ['celimax'] },
        { displayName: 'Eqqualberry', handles: ['eqqualberry', 'eqqual-berry'] },
        { displayName: 'Skin1004', handles: ['skin1004'] },
        { displayName: 'NUMBUZIN', handles: ['numbuzin'] },
        { displayName: 'Double up the glow.', handles: ['skincare-sets-1'] },
        { displayName: 'Medicube', handles: ['medicube'] },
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
            logger.debug(`[fetchCollections] ✅ Found "${found.title}" (handle: ${found.handle}) → Display as "${displayName}"`);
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
              logger.debug(`[fetchCollections] ✅ Found by title "${foundByTitle.title}" (handle: ${foundByTitle.handle}) → Display as "${displayName}"`);
              return {
                ...foundByTitle,
                displayTitle: displayName
              };
            }

            logger.debug(`[fetchCollections] ❌ Not found: "${displayName}" (searched handles: ${handles.join(', ')})`);
          }
          return null;
        })
        .filter(Boolean)
        .slice(0, 7);

      logger.debug(`[fetchCollections] Filtered to target collections:`, filteredCollections.length);
      logger.debug(`[fetchCollections] Found collections:`, filteredCollections.map((c: any) => `${c.title} (handle: ${c.handle})`));

      if (filteredCollections.length < targetCollections.length) {
        logger.debug(`[fetchCollections] Available collections in store:`, collectionsData.slice(0, 20).map((c: any) => `${c.title} (handle: ${c.handle})`));
      }

      // If we didn't find enough target collections, use all available collections (up to 6)
      const collectionsToUse = filteredCollections.length > 0
        ? filteredCollections
        : collectionsData.slice(0, 6);

      logger.debug(`[fetchCollections] Using ${collectionsToUse.length} collections`);

      // Transform collections: API returns flat `products[]` from /shopify/categories (not GraphQL edges)
      const mapEdgesToProducts = (collection: any, edges: any[]) =>
        edges.map((edge: any) => {
          const imageUrl = edge.node.images?.edges?.[0]?.node?.url;
          return {
            id: edge.node.id,
            title: edge.node.title,
            price: formatMoney(
              edge.node.priceRange?.minVariantPrice?.amount ?? '0',
              edge.node.priceRange?.minVariantPrice?.currencyCode ?? 'USD'
            ),
            image:
              imageUrl && imageUrl !== 'undefined' && imageUrl !== 'null'
                ? imageUrl
                : 'https://via.placeholder.com/300x300?text=No+Image',
            category: collection.displayTitle || collection.title,
            isNew: false,
            availableForSale: edge.node.availableForSale,
            variantId: edge.node.variants?.edges?.[0]?.node?.id || null,
            variants:
              edge.node.variants?.edges?.map((variantEdge: any) => ({
                id: variantEdge.node.id,
                title: variantEdge.node.title || 'Default Title',
                price: {
                  amount: variantEdge.node.price?.amount || "0.00",
                  currencyCode: variantEdge.node.price?.currencyCode || "USD",
                },
                availableForSale: variantEdge.node.availableForSale,
              })) || [],
          };
        });

      const mapFlatToProducts = (collection: any, items: any[]) =>
        items.map((item: any) => {
          const imageUrl = item.image;
          return {
            id: item.id,
            title: item.title,
            price:
              typeof item.price === 'string'
                ? formatMoneyFromString(item.price)
                : formatMoney(item.price ?? 0),
            compareAtPrice: item.compareAtPrice ?? null,
            priceAmount: item.priceAmount,
            compareAtPriceAmount: item.compareAtPriceAmount ?? null,
            currencyCode: item.currencyCode,
            image:
              imageUrl && imageUrl !== 'undefined' && imageUrl !== 'null'
                ? imageUrl
                : 'https://via.placeholder.com/300x300?text=No+Image',
            category: collection.displayTitle || collection.title,
            isNew: false,
            availableForSale: item.availableForSale ?? true,
            variantId: item.variantId ?? null,
            variants: Array.isArray(item.variants) ? item.variants : [],
          };
        });

      const transformedCollections = collectionsToUse.map((collection: any) => {
        const raw = collection.products;
        let products: Product[];
        if (Array.isArray(raw)) {
          products = mapFlatToProducts(collection, raw);
        } else if (raw?.edges?.length) {
          products = mapEdgesToProducts(collection, raw.edges);
        } else {
          products = [];
        }
        return {
          id: collection.id,
          title: collection.displayTitle || collection.title,
          handle: collection.handle,
          description: collection.description,
          image: collection.image?.url ?? collection.image ?? null,
          products,
        };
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
    } finally {
      collectionsRequestInFlightRef.current = false;
    }
  };

  const fetchBanners = async () => {
    if (banners.length > 0) {
      return;
    }

    setBanners([...HOME_PROMO_BANNERS]);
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
      const decision = decideQuickAdd(product);
      if (decision.action === 'sold_out') {
        Alert.alert('Sold out', 'This product is currently sold out.');
        return;
      }
      if (decision.action === 'choose') {
        // Sizes differ in price or the in-stock size is not in this list: let the customer choose.
        router.push({ pathname: '/(tabs)/product-details', params: { id: product.id } } as any);
        return;
      }

      const variantId = await resolveVariantId(
        product.id,
        decision.variantId ?? product.variantId,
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
        price: decision.priceAmount != null ? formatMoney(decision.priceAmount, decision.currencyCode) : product.price,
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
        await removeFromWishlist(product.id);
        Alert.alert('Success', 'Removed from wishlist');
        return;
      }

      const wishlistItem = {
        productGid: product.id,
        title: product.title,
        price: product.price,
        imageUrl: product.image,
        availableForSale: product.availableForSale
      };

      await addToWishlist(wishlistItem);
      Alert.alert('Success', 'Added to wishlist');
    } catch (error: any) {
      logger.error('Error updating wishlist:', error);
      if (error?.message === 'auth_required') {
        Alert.alert('Login Required', 'Please sign in to use wishlist');
        router.push('/login');
        return;
      }
      Alert.alert('Error', error?.message || 'Could not update wishlist');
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


  /** Tailwind `className` is unreliable on Android release; use fixed card width so text never bleeds into the next item. */
  const HOME_CARD_W = 168;
  const HOME_CARD_PAD = 24;
  const HOME_CARD_INNER = HOME_CARD_W - HOME_CARD_PAD;
  /** Square image stage inside the card (144×144); image inset by `HOME_CARD_IMAGE_INSET`. */
  const HOME_CARD_IMAGE_H = HOME_CARD_INNER;
  const HOME_CARD_IMAGE_INSET = 4;

  // Render collection section
  const renderCollection = (collection: any) => (
    <View key={collection.id} className="px-4 mb-6">
      <View className="flex-row items-center justify-between mb-4">
        <Text className="text-lg font-bold text-black">{collection.title}</Text>
        <TouchableOpacity onPress={() => router.push({
          pathname: '/collection/[handle]' as const,
          params: { handle: collection.handle }
        })}>
          <Text className="font-semibold text-[#111827]">View All</Text>
        </TouchableOpacity>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        {collection.products.slice(0, productsPerCollection).map((product: any) => (
          <TouchableOpacity
            key={product.id}
            style={homeStyles.productCarouselItem}
            activeOpacity={0.88}
            onPress={() => router.push({ pathname: '/(tabs)/product-details', params: { id: product.id, from: 'home', returnTo: pathname } })}
          >
            <View style={homeStyles.productCardBox}>
              <View style={homeStyles.productImageWrap}>
                <Image
                  source={{ uri: product.image }}
                  style={{
                    width: HOME_CARD_INNER - HOME_CARD_IMAGE_INSET * 2,
                    height: HOME_CARD_IMAGE_H - HOME_CARD_IMAGE_INSET * 2,
                    borderRadius: 7,
                  }}
                  resizeMode="contain"
                />
                {!product.availableForSale && (
                  <View style={homeStyles.productOosPill}>
                    <Text style={homeStyles.productOosText}>Out of Stock</Text>
                  </View>
                )}
                <TouchableOpacity
                  onPress={(e) => {
                    e.stopPropagation();
                    handleWishlist(product);
                  }}
                  style={[homeStyles.productIconBtn, { top: 8, left: 8 }]}
                >
                  <FontAwesome
                    name={isInWishlist(product.id) ? "heart" : "heart-o"}
                    size={16}
                    color="#EF4444"
                  />
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={(e) => {
                    e.stopPropagation();
                    handleAddToCart(product);
                  }}
                  style={[homeStyles.productIconBtn, { top: 8, right: 8 }]}
                >
                  <FontAwesome name="shopping-cart" size={16} color="#000" />
                </TouchableOpacity>
              </View>
              <Text style={[homeStyles.productCardTitle, { maxWidth: HOME_CARD_INNER }]} numberOfLines={2}>
                {product.title}
              </Text>
              <ProductPriceDisplay
                size="sm"
                price={product.price}
                compareAtPrice={product.compareAtPrice}
                priceAmount={product.priceAmount}
                compareAtPriceAmount={product.compareAtPriceAmount}
                currencyCode={product.currencyCode}
                variants={product.variants}
              />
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
      <View
        className="flex-1 justify-center items-center"
        style={{ backgroundColor: HOME_BG }}
      >
        <ActivityIndicator size="large" color={HOME_TEXT} />
        <Text className="text-gray-500 mt-4">Loading...</Text>
      </View>
    );
  }

  return (
    <View className="flex-1" style={{ backgroundColor: HOME_BG }}>
      <ToastMessage visible={toastVisible} message={toastMessage} />

      <ScrollView
        className="flex-1"
        style={{ backgroundColor: HOME_BG }}
        showsVerticalScrollIndicator={false}
        nestedScrollEnabled
        contentContainerStyle={homeScroll.content}
      >
        <View
          style={{
            paddingTop: Math.max(insets.top - 6, 6),
            paddingHorizontal: HOME_PAD,
          }}
        >
          <View style={homeStyles.topBar}>
            <View style={homeStyles.topBarSide}>
              {router.canGoBack() ? (
                <HeaderBackButton onPress={() => router.back()} />
              ) : null}
            </View>
            <TouchableOpacity
              onPress={() => router.push('/(tabs)/cart')}
              style={homeStyles.bagBtn}
              hitSlop={{ top: 14, bottom: 14, left: 14, right: 14 }}
              accessibilityLabel="Open cart"
            >
              <FontAwesome name="shopping-bag" size={22} color={HOME_TEXT} />
              {cart.length > 0 && (
                <View style={homeStyles.bagBadge}>
                  <Text style={homeStyles.bagBadgeText}>
                    {cart.length > 99 ? '99+' : cart.length}
                  </Text>
                </View>
              )}
            </TouchableOpacity>
          </View>

          <View style={homeStyles.headerBlock}>
            <Text style={homeStyles.overline}>Discover</Text>
            <Text style={homeStyles.brandTitle}>FaceShine</Text>
            <View style={homeStyles.brandRule} />
          </View>
        </View>

        <Pressable
          onPress={() => router.push('/search')}
          style={({ pressed }) => [
            homeStyles.searchCard,
            { marginHorizontal: HOME_PAD, opacity: pressed ? 0.92 : 1 },
          ]}
          android_ripple={{ color: 'rgba(0,0,0,0.06)' }}
        >
          <View style={homeStyles.searchInner}>
            <View style={homeStyles.searchIconWrap}>
              <FontAwesome name="search" size={16} color={HOME_MUTED} />
            </View>
            <Text style={homeStyles.searchPlaceholder}>
              Search products & brands
            </Text>
          </View>
        </Pressable>

        {/* Category Navigation */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ marginBottom: 24 }}
          contentContainerStyle={{
            paddingHorizontal: HOME_PAD,
            paddingVertical: 4,
          }}
        >
          {categories.length > 0 ? (
            categories.map((category) => {
              const collection = collections.find(c => c.title === category);
              const active = selectedCategory === category;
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
                  style={[
                    homeStyles.catItem,
                    active && homeStyles.catItemActive,
                  ]}
                  activeOpacity={0.7}
                >
                  <Text
                    style={[
                      homeStyles.catLabel,
                      active && homeStyles.catLabelActive,
                    ]}
                  >
                    {category}
                  </Text>
                </TouchableOpacity>
              );
            })
          ) : (
            ['Home', 'Loading...', 'Loading...', 'Loading...'].map((category, index) => {
              const active = selectedCategory === category;
              return (
                <TouchableOpacity
                  key={index}
                  disabled={category === 'Loading...'}
                  style={[
                    homeStyles.catItem,
                    active && homeStyles.catItemActive,
                  ]}
                >
                  <Text
                    style={[
                      homeStyles.catLabel,
                      active && homeStyles.catLabelActive,
                    ]}
                  >
                    {category}
                  </Text>
                </TouchableOpacity>
              );
            })
          )}
        </ScrollView>

        {/* Interleaved: banner → 2 collections → banner → 2 collections → banner → 2 collections */}
        {banners.length > 0 && (
          <BannerRow count={1} startIndex={0} banners={banners} />
        )}

        {collections.length >= 2 && (
          <>
            {collections.slice(0, 2).map(renderCollection)}

            {banners.length > 1 && (
              <BannerRow count={1} startIndex={1} banners={banners} />
            )}

            {collections.length > 2 &&
              collections.slice(2, Math.min(4, collections.length)).map(renderCollection)}

            {banners.length > 2 && collections.length >= 4 && (
              <BannerRow count={1} startIndex={2} banners={banners} />
            )}

            {collections.length > 4 &&
              collections.slice(4, Math.min(7, collections.length)).map(renderCollection)}
          </>
        )}

        {/* Fallback: Show available collections if less than 2 - with lazy loading */}
        {collections.length > 0 && collections.length < 2 && (
          <>
            {/* Available Collections - lazy loaded */}
            {collections.map(renderCollection)}
          </>
        )}

        {/* Fallback: Featured Products if no collections */}
        {collections.length === 0 && (
          <View className="px-4 mb-6">
            <View className="flex-row items-center justify-between mb-4">
              <Text className="text-lg font-bold text-black">Featured Products</Text>
              <TouchableOpacity onPress={() => router.push('/(tabs)/categories')}>
                <Text className="font-semibold text-[#111827]">View All Categories</Text>
              </TouchableOpacity>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {getProductsForCategory(selectedCategory).map((product) => (
                <View key={product.id} style={homeStyles.productCarouselItem}>
                  <View style={homeStyles.productCardBox}>
                    <View style={homeStyles.productImageWrap}>
                      <Image
                        source={{ uri: product.image }}
                        style={{
                          width: HOME_CARD_INNER - HOME_CARD_IMAGE_INSET * 2,
                          height: HOME_CARD_IMAGE_H - HOME_CARD_IMAGE_INSET * 2,
                          borderRadius: 7,
                        }}
                        resizeMode="contain"
                      />
                      <TouchableOpacity
                        onPress={() => handleWishlist(product)}
                        style={[homeStyles.productIconBtn, { top: 8, right: 8 }]}
                      >
                        <FontAwesome
                          name={isInWishlist(product.id) ? 'heart' : 'heart-o'}
                          size={16}
                          color="#EF4444"
                        />
                      </TouchableOpacity>
                    </View>
                    <Text style={[homeStyles.productCardTitle, { maxWidth: HOME_CARD_INNER }]} numberOfLines={2}>
                      {product.title}
                    </Text>
                    <ProductPriceDisplay
                      size="sm"
                      price={product.price}
                      compareAtPrice={product.compareAtPrice}
                      priceAmount={product.priceAmount}
                      compareAtPriceAmount={product.compareAtPriceAmount}
                      currencyCode={product.currencyCode}
                      variants={product.variants}
                    />
                    <TouchableOpacity
                      onPress={() => handleAddToCart(product)}
                      style={homeStyles.productFeaturedCta}
                    >
                      <Text style={homeStyles.productFeaturedCtaText}>
                        {isInCart(product.id) ? 'VIEW CART' : 'ADD TO CART'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
            </ScrollView>
          </View>
        )}

        {/* Bottom Spacing for Better Clickability */}
        <View className="h-20" />
      </ScrollView>
    </View>
  );
}

const homeScroll = StyleSheet.create({
  content: {
    flexGrow: 1,
    paddingBottom: 12,
  },
});

const homeStyles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 48,
    marginBottom: 8,
  },
  topBarSide: {
    minWidth: 48,
    justifyContent: 'center',
  },
  bagBtn: {
    padding: 6,
    position: 'relative',
  },
  bagBadge: {
    position: 'absolute',
    top: -2,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#EF4444',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  bagBadgeText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '800',
  },
  headerBlock: {
    paddingBottom: 12,
    alignItems: 'center',
  },
  overline: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 2.5,
    color: HOME_MUTED,
    textTransform: 'uppercase',
    marginBottom: 6,
    textAlign: 'center',
  },
  /** Same typographic voice as `overline` (DISCOVER): uppercase, tight sans, letter-spaced */
  brandTitle: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: 3.5,
    color: HOME_TEXT,
    textTransform: 'uppercase',
    textAlign: 'center',
    marginTop: 4,
    paddingHorizontal: 8,
  },
  /** Accent rule under the wordmark */
  brandRule: {
    width: 112,
    height: 3,
    borderRadius: 2,
    backgroundColor: HOME_TEXT,
    opacity: 0.88,
    marginTop: 12,
    marginBottom: 6,
  },
  catItem: {
    marginRight: 28,
    paddingBottom: 10,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  catItemActive: {
    borderBottomColor: HOME_TEXT,
  },
  /** Same as former subtitle line: 15 / 22, neutral sans */
  catLabel: {
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '500',
    letterSpacing: 0.15,
    color: HOME_MUTED,
  },
  catLabelActive: {
    color: HOME_TEXT,
    fontWeight: '600',
  },
  /** No box: same bg as screen, no border — icon uses HOME_MUTED like below */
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
    paddingLeft: HOME_SEARCH_INSET_LEFT,
    paddingRight: 0,
  },
  searchIconWrap: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  searchPlaceholder: {
    flex: 1,
    fontSize: 15,
    color: '#9CA3AF',
  },
  /** Horizontal product card (Android release: explicit width — NativeWind `w-48` often fails). */
  productCarouselItem: {
    width: 168,
    marginRight: 12,
  },
  productCardBox: {
    width: 168,
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#F3F4F6',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.08,
        shadowRadius: 4,
      },
      android: { elevation: 3 },
    }),
  },
  productImageWrap: {
    width: 144,
    height: 144,
    alignSelf: 'center',
    position: 'relative',
    marginBottom: 8,
    backgroundColor: '#f9f9f9',
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 4,
  },
  productOosPill: {
    position: 'absolute',
    top: 8,
    left: 8,
    right: 8,
    backgroundColor: '#111',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    alignItems: 'center',
  },
  productOosText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '800',
  },
  productIconBtn: {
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
  productCardTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: '#111',
    marginBottom: 4,
    alignSelf: 'stretch',
    lineHeight: 17,
  },
  productCardPrice: {
    fontSize: 16,
    fontWeight: '800',
    color: '#111',
  },
  productFeaturedCta: {
    marginTop: 8,
    backgroundColor: '#111',
    borderRadius: 10,
    paddingVertical: 9,
    paddingHorizontal: 10,
    alignItems: 'center',
    minHeight: 40,
    justifyContent: 'center',
  },
  productFeaturedCtaText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 13,
  },
});
