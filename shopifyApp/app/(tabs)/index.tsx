import { ScrollView, View, Text, TouchableOpacity, Image, Alert } from 'react-native';
import { useState, useEffect } from 'react';
import { FontAwesome } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useAuth } from '@/hooks/useAuth';
import { useCart } from '@/context/CartContext';
import { useWishlist } from '@/context/WishlistContext';
import ToastMessage from '../../components/ToastMessage';
import { useLoyalty } from '@/hooks/useLoyalty';
import BannerRow from '../../components/BannerRow';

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
  const [toastVisible, setToastVisible] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [products, setProducts] = useState<Product[]>([]);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [loading, setLoading] = useState(true);
  const [initialLoadComplete, setInitialLoadComplete] = useState(false);
  const { user } = useAuth();
  const { cart, addToCart } = useCart();
  const { addToWishlist, isInWishlist } = useWishlist();

  const [categories, setCategories] = useState<string[]>([]);
  const [selectedCategory, setSelectedCategory] = useState('Home');
  const [banners, setBanners] = useState<any[]>([]);
  const [bannersLoading, setBannersLoading] = useState(true);

  // Fetch real products data and collections
  useEffect(() => {
    const loadData = async () => {
      try {
        console.log('🚀 Starting data loading...');

        // Load data sequentially to avoid race conditions
        await fetchProducts();
        await fetchCollections();
        await fetchBanners();

        console.log('✅ All data loaded successfully');
        setInitialLoadComplete(true);
      } catch (error) {
        console.error('❌ Error loading initial data:', error);
        setInitialLoadComplete(true);
      }
    };

    loadData();
  }, []);

  const fetchProducts = async () => {
    try {
      setLoading(true);
      const apiUrl = `${process.env.EXPO_PUBLIC_API_URL || 'http://localhost:3000'}/shopify/collections/all/products`;

      // Use the correct API endpoint with variant IDs and add timeout
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 10000); // 10 second timeout

      const response = await fetch(apiUrl, {
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
        }
      });

      clearTimeout(timeoutId);

      if (response.ok) {
        const data = await response.json();

        // Check if data is an array (direct format) or has value property
        let productsArray;
        if (Array.isArray(data)) {
          productsArray = data;
        } else if (data.value && Array.isArray(data.value)) {
          productsArray = data.value;
        } else {
          console.error('❌ Invalid API response structure:', data);
          // Only set mock products if initial load is complete and no real data was found
          if (initialLoadComplete) {
            setProducts(mockProducts);
          }
          return;
        }

        // Transform Shopify data to match our Product interface
        const transformedProducts = productsArray.map((product: any) => {
          console.log('🔧 Transforming product:', {
            id: product.id,
            title: product.title,
            variantId: product.variantId,
            variants: product.variants,
            availableForSale: product.availableForSale,
            image: product.image
          });

          // Ensure image URL is valid
          let imageUrl = product.image;
          if (!imageUrl || imageUrl === 'undefined' || imageUrl === 'null') {
            imageUrl = 'https://via.placeholder.com/300x300?text=No+Image';
          }

          return {
            id: product.id,
            title: product.title,
            price: product.price, // ✅ Backend already provides formatted price
            image: imageUrl, // ✅ Ensure valid image URL
            category: product.category || 'Featured', // ✅ Use backend category
            isNew: false, // You can add logic to determine if product is new
            variantId: product.variantId, // ✅ Include the variant ID
            availableForSale: product.availableForSale,
            variants: product.variants // ✅ Include variants array
          };
        });

        console.log('🔧 Final transformed products count:', transformedProducts.length);
        console.log('🔧 First transformed product:', transformedProducts[0]);
        setProducts(transformedProducts);
      } else {
        console.error('❌ API response not ok:', response.status);
        console.error('❌ Response status text:', response.statusText);
        console.error('❌ Falling back to mock products');
        // Only fallback to mock data if initial load is complete
        if (initialLoadComplete) {
          setProducts(mockProducts);
        }
      }
    } catch (error) {
      console.error('❌ Error fetching products:', error);
      console.error('❌ Error type:', typeof error);
      console.error('❌ Error message:', error instanceof Error ? error.message : String(error));
      console.error('❌ Falling back to mock products');
      // Only fallback to mock data if initial load is complete
      if (initialLoadComplete) {
        setProducts(mockProducts);
      }
    } finally {
      setLoading(false);
    }
  };

  const fetchCollections = async () => {
    try {
      const response = await fetch(`${process.env.EXPO_PUBLIC_API_URL || 'http://localhost:3000'}/shopify/categories`);
      if (response.ok) {
        const data = await response.json();
        // Transform collections data
        const transformedCollections = data.map((collection: any) => ({
          id: collection.id,
          title: collection.title,
          handle: collection.handle,
          description: collection.description,
          image: collection.image?.url || null,
          products: collection.products.edges.map((edge: any) => {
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
              variantId: edge.node.variants?.edges?.[0]?.node?.id,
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
          })
        }));
        setCollections(transformedCollections);

        // Set categories for the navigation bar
        const categoryNames = transformedCollections.map((collection: any) => collection.title);
        setCategories(['Home', ...categoryNames]);
      } else {
        console.error('Collections API response not ok:', response.status);
      }
    } catch (error) {
      console.error('Error fetching collections:', error);
    }
  };

  const fetchBanners = async () => {
    try {
      setBannersLoading(true);

      // Add timeout to prevent hanging requests
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 8000); // 8 second timeout

      const response = await fetch(`${process.env.EXPO_PUBLIC_API_URL || 'http://localhost:3000'}/shopify/banners`, {
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
        }
      });

      clearTimeout(timeoutId);

      if (response.ok) {
        const bannerFiles = await response.json();

        // Filter for image files and transform to banner format
        const imageBanners = bannerFiles
          .filter((file: any) =>
            file.content_type?.startsWith('image/') &&
            file.url
          )
          .map((file: any, index: number) => ({
            id: file.id || `banner-${index}`,
            title: file.alt || 'Special Offer',
            subtitle: 'SHOP NOW',
            gradient: ['from-pink-100 to-purple-100', 'from-blue-100 to-green-100', 'from-purple-100 to-pink-100'][index % 3],
            action: 'SHOP NOW'
          }));

        // If no banners found, use fallback banners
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
      } else {
        // Silently use fallback banners for expected API failures
        console.log('Using fallback banners (API not configured)');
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
      }
    } catch (error) {
      // Silently use fallback banners for expected API failures
      console.log('Using fallback banners (API error)');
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
    console.log('🛒 handleAddToCart called with product:', product);
    console.log('🛒 Product ID:', product.id);
    console.log('🛒 Product title:', product.title);
    console.log('🛒 Product variantId:', product.variantId);
    console.log('🛒 Product variants:', product.variants);
    console.log('🛒 Product availableForSale:', product.availableForSale);

    try {
      if (!product.availableForSale) {
        console.log('❌ Product not available for sale');
        Alert.alert('Out of Stock', 'This product is currently out of stock.');
        return;
      }

      // Extract the actual variant ID from the product data
      let variantId = product.variantId;
      console.log('🔍 Initial variantId:', variantId);

      // If variantId is not available, try to get it from the product's variants array
      if (!variantId && product.variants && product.variants.length > 0) {
        variantId = product.variants[0].id;
        console.log('🔍 Got variantId from variants array:', variantId);
      }

      // If still no variant ID, we can't add to cart
      if (!variantId) {
        console.log('❌ No variant ID found');
        Alert.alert('Error', 'Product variant information is missing. Cannot add to cart.');
        return;
      }

      // Convert Product to CartItem format
      const cartItem = {
        id: product.id,
        title: product.title,
        price: product.price,
        imageUrl: product.image,
        quantity: 1,
        variantId: variantId // Use the actual variant ID
      };

      console.log('🛒 Adding product to cart:', {
        productId: product.id,
        variantId: variantId,
        title: product.title,
        isVariantIdValid: variantId?.startsWith('gid://shopify/ProductVariant/'),
        productVariants: product.variants,
        productAvailableForSale: product.availableForSale
      });

      addToCart(cartItem);
      Alert.alert('Success', 'Item added to cart');
    } catch (error) {
      console.error('Error adding to cart:', error);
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
      console.error('Error adding to wishlist:', error);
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
        <TouchableOpacity onPress={() => router.push(`/collection/${collection.handle}` as any)}>
          <Text className="text-purple-600 font-semibold">View All</Text>
        </TouchableOpacity>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        {collection.products.map((product: any) => (
          <TouchableOpacity
            key={product.id}
            className="mr-4 w-48"
            onPress={() => router.push({ pathname: '/(tabs)/product-details', params: { id: product.id } })}
          >
            <View className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4">
              <View className="relative mb-3">
                <Image
                  source={{ uri: product.image }}
                  className="w-full h-40 rounded-xl"
                  resizeMode="cover"
                  onError={(e) => {
                    console.log('Image load error for product:', product.id, product.image);
                  }}
                  onLoad={() => {
                    console.log('Image loaded successfully for product:', product.id);
                  }}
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



  if (loading || !initialLoadComplete) {
    return (
      <View className="flex-1 justify-center items-center bg-white">
        <Text className="text-gray-500">Loading products...</Text>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-white">
      <ToastMessage visible={toastVisible} message={toastMessage} />

      <ScrollView className="flex-1 bg-white">
        {/* Header */}
        <View className="flex-row items-center justify-between px-4 pt-12 pb-4">
          <View className="flex-row items-center">
            <TouchableOpacity onPress={() => router.back()}>
              <FontAwesome name="arrow-left" size={20} color="#000" />
            </TouchableOpacity>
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
                      router.push(`/collection/${collection.handle}` as any);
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

        {/* Dynamic Content: Banner → 2 Collections → Banner → 2 Collections → Banner → 2 Collections */}
        {collections.length >= 6 && (
          <>
            {/* First Banner */}
            <BannerRow count={1} startIndex={0} />

            {/* First 2 Collections */}
            {collections.slice(0, 2).map(renderCollection)}

            {/* Second Banner */}
            <BannerRow count={1} startIndex={1} />

            {/* Next 2 Collections */}
            {collections.slice(2, 4).map(renderCollection)}

            {/* Third Banner */}
            <BannerRow count={1} startIndex={2} />

            {/* Final 2 Collections */}
            {collections.slice(4, 6).map(renderCollection)}
          </>
        )}

        {/* Fallback: Show available collections if less than 6 */}
        {collections.length > 0 && collections.length < 6 && (
          <>
            {/* Available Collections */}
            {collections.map(renderCollection)}
          </>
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
                        onError={(e) => {
                          console.log('Image load error for featured product:', product.id, product.image);
                        }}
                        onLoad={() => {
                          console.log('Image loaded successfully for featured product:', product.id);
                        }}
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
