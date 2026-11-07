import {
  View,
  Text,
  ScrollView,
  Image,
  TouchableOpacity,
  Pressable,
  ActivityIndicator,
  Alert,
  Modal,
  StyleSheet,
  Platform,
  Dimensions,
} from 'react-native';
import { useRouter, useLocalSearchParams, usePathname } from 'expo-router';
import { decideQuickAdd } from '@/utils/variantPricing';
import { useNavigation } from '@react-navigation/native';
import { useEffect, useMemo, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fetchProductsWithFilters } from '../../api/shopify';
import { useCart } from '../../context/CartContext';
import { useWishlist } from '../../context/WishlistContext';
import { logger } from '@/utils/logger';
import { FontAwesome, Ionicons } from '@expo/vector-icons';
import ToastMessage from '../../components/ToastMessage';
import { APP_SCREEN_BACKGROUND } from '@/constants/appTheme';
import { ProductPriceDisplay } from '@/components/ProductPriceDisplay';
import { formatMoney, formatMoneyFromString, parseMoneyAmount } from '@/utils/money';
import { normalizeShopifyProductGid, sameShopifyProductId } from '@/utils/productGid';



type Filters = {
  priceRange: [number, number];
  category: string;
  tags: string[];
  rating: number;
};

const DEFAULT_FILTERS: Filters = {
  priceRange: [0, 999],
  category: '',
  tags: [],
  rating: 0,
};

function filtersAreActive(f: Filters): boolean {
  const [a, b] = f.priceRange;
  return (
    a !== DEFAULT_FILTERS.priceRange[0] ||
    b !== DEFAULT_FILTERS.priceRange[1] ||
    f.category !== '' ||
    f.tags.length > 0 ||
    f.rating !== 0
  );
}

const HEADER_ICON_BTN = 64;
const HEADER_TAP_PAD = 12;
const PL_TEXT = '#111827';
const PL_MUTED = '#6B7280';
const PL_CHIP_BORDER = 'rgba(17, 24, 39, 0.12)';

const plStyles = StyleSheet.create({
  root: { flex: 1, backgroundColor: APP_SCREEN_BACKGROUND },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingBottom: 12,
    backgroundColor: APP_SCREEN_BACKGROUND,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E5E7EB',
    zIndex: 20,
    elevation: 20,
    gap: 4,
  },
  headerTapPad: {
    padding: HEADER_TAP_PAD,
    margin: -HEADER_TAP_PAD,
    justifyContent: 'center',
    alignItems: 'center',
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
    backgroundColor: '#111827',
    borderWidth: 2,
    borderColor: APP_SCREEN_BACKGROUND,
  },
  headerTitle: {
    flex: 1,
    fontSize: 17,
    fontWeight: '700',
    color: PL_TEXT,
    letterSpacing: -0.2,
    minWidth: 0,
    paddingHorizontal: 4,
  },
  scroll: {
    flex: 1,
    backgroundColor: APP_SCREEN_BACKGROUND,
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 28,
  },
  modalRoot: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'transparent',
  },
  modalBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(17, 24, 39, 0.45)',
  },
  modalSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 20,
    paddingTop: 8,
    maxHeight: '88%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 24,
  },
  modalHandle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#D1D5DB',
    marginBottom: 16,
  },
  modalHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: PL_TEXT,
    letterSpacing: -0.3,
  },
  sectionBlock: {
    marginTop: 20,
  },
  sectionLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },
  sectionIconWrap: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCloseBtn: {
    width: 56,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  sectionLabel: {
    fontSize: 15,
    fontWeight: '700',
    color: PL_TEXT,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    alignItems: 'center',
  },
  chip: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    minHeight: 44,
    justifyContent: 'center',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: PL_CHIP_BORDER,
    backgroundColor: APP_SCREEN_BACKGROUND,
  },
  chipActive: {
    backgroundColor: PL_TEXT,
    borderColor: PL_TEXT,
  },
  chipText: {
    fontSize: 14,
    fontWeight: '600',
    color: PL_TEXT,
  },
  chipTextActive: {
    color: '#FFFFFF',
  },
  starRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  applyBtn: {
    marginTop: 28,
    backgroundColor: PL_TEXT,
    paddingVertical: 16,
    borderRadius: 16,
    alignItems: 'center',
  },
  applyBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  secondaryBtn: {
    marginTop: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  secondaryBtnText: {
    fontSize: 15,
    fontWeight: '600',
    color: PL_MUTED,
  },
  productGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-start',
    width: '100%',
  },
  productGridCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    overflow: 'hidden',
  },
  productGridTitle: {
    fontWeight: '700',
    fontSize: 13,
    color: PL_TEXT,
    textAlign: 'center',
    marginBottom: 4,
    width: '100%',
  },
  productGridPrice: {
    textAlign: 'center',
    color: PL_MUTED,
    fontSize: 13,
    marginBottom: 6,
    width: '100%',
  },
  productGridAddBtn: {
    backgroundColor: '#111',
    paddingVertical: 9,
    borderRadius: 9,
    alignItems: 'center',
    minHeight: 40,
    justifyContent: 'center',
  },
  productGridAddBtnText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 13,
  },
});

export default function ProductListScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const { section, title } = useLocalSearchParams();
  const safeTitle = Array.isArray(title) ? title[0] : title;
  const { addToCart } = useCart();
  const { addToWishlist, removeFromWishlist, wishlist } = useWishlist();

  const [products, setProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [showFilters, setShowFilters] = useState(false);
  const [toastVisible, setToastVisible] = useState(false);
  const [toastMessage, setToastMessage] = useState('');

  const [filters, setFilters] = useState<Filters>({ ...DEFAULT_FILTERS });

  const filterSheetActive = useMemo(() => filtersAreActive(filters), [filters]);

  /** Horizontal padding on scroll (×2) + COL_GUTTER between the two columns. */
  const SCROLL_H_PAD = 20;
  const COL_GUTTER = 16;
  const gridCardWidth = useMemo(() => {
    const w = Dimensions.get('window').width;
    const inner = w - SCROLL_H_PAD * 2;
    return Math.max(128, Math.floor((inner - COL_GUTTER) / 2));
  }, []);

  useEffect(() => {
    resetAndLoad();
  }, [section, filters]);

  const resetAndLoad = () => {
    setProducts([]);
    setPage(1);
    setHasMore(true);
    loadProducts(1);
  };

  const triggerToast = (message: string) => {
    setToastMessage(message);
    setToastVisible(false);
    setTimeout(() => setToastVisible(true), 50);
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

  const wishlistEntryForProduct = (product: any) => {
    const pid = product?.id;
    if (pid == null || String(pid).trim() === '') return undefined;
    return wishlist.find((w) => sameShopifyProductId(w.productGid, pid));
  };

  const handleWishlist = async (product: any) => {
    const productGid = normalizeShopifyProductGid(product?.id);
    if (!productGid) {
      Alert.alert('Error', 'Product ID is missing.');
      return;
    }
    const existing = wishlistEntryForProduct(product);
    try {
      if (existing) {
        // Use the exact stored GID so the server row matches (avoids 404 on subtle ID differences).
        await removeFromWishlist(existing.productGid);
        triggerToast('Removed from wishlist');
        return;
      }
      await addToWishlist({
        productGid,
        title: product.title,
        price: formatMoney(
          typeof product.price === 'number'
            ? product.price
            : parseMoneyAmount(product.price),
          'USD'
        ),
        imageUrl: product.imageUrl || 'https://via.placeholder.com/150',
      });
      triggerToast('Added to wishlist');
    } catch (error: any) {
      logger.error('Wishlist error:', error);
      if (error?.message === 'auth_required') {
        Alert.alert('Login Required', 'Please sign in to use wishlist');
        router.push('/login');
        return;
      }
      const already =
        error?.status === 409 ||
        String(error?.message || '')
          .toLowerCase()
          .includes('already in wishlist');
      if (already) {
        try {
          await removeFromWishlist(productGid);
          triggerToast('Removed from wishlist');
        } catch (removeErr) {
          logger.error('Wishlist toggle remove after duplicate:', removeErr);
          Alert.alert('Error', 'Could not update wishlist');
        }
        return;
      }
      Alert.alert('Error', error?.message || 'Could not update wishlist');
    }
  };

  const openProductDetails = (item: any) => {
    router.push({
      pathname: '/(tabs)/product-details',
      params: {
        id: item.id,
        from: 'product-list',
        returnTo: pathname,
        returnSection: Array.isArray(section) ? section[0] : section,
        ...(safeTitle ? { returnTitle: safeTitle } : {}),
        ...(section ? { collectionHandle: Array.isArray(section) ? section[0] : section } : {}),
      },
    });
  };

  const headerPadTop = Math.max(insets.top + 12, 48);

  return (
    <>
      <View style={plStyles.root}>
        <View style={[plStyles.headerRow, { paddingTop: headerPadTop }]}>
          <Pressable
            onPress={() => navigation.navigate('index' as never)}
            hitSlop={{ top: 28, bottom: 28, left: 28, right: 28 }}
            android_ripple={{ color: 'rgba(0,0,0,0.1)', borderless: true, radius: 52 }}
            style={({ pressed }) => [
              plStyles.headerTapPad,
              { opacity: pressed ? 0.88 : 1 },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <View style={plStyles.headerIconBtn}>
              <Ionicons name="chevron-back" size={32} color={PL_TEXT} />
            </View>
          </Pressable>
          <Text
            style={plStyles.headerTitle}
            numberOfLines={1}
            ellipsizeMode="tail"
          >
            {safeTitle || 'Products'}
          </Text>
          <Pressable
            onPress={() => setShowFilters(true)}
            hitSlop={{ top: 28, bottom: 28, left: 28, right: 28 }}
            android_ripple={{ color: 'rgba(0,0,0,0.1)', borderless: true, radius: 52 }}
            style={({ pressed }) => [
              plStyles.headerTapPad,
              { opacity: pressed ? 0.88 : 1 },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Filters"
          >
            <View
              style={[
                plStyles.headerIconBtn,
                filterSheetActive && plStyles.headerIconBtnActive,
              ]}
            >
              <Ionicons name="funnel-outline" size={30} color={PL_TEXT} />
              {filterSheetActive ? <View style={plStyles.filterBadge} pointerEvents="none" /> : null}
            </View>
          </Pressable>
        </View>

        <ScrollView
          style={plStyles.scroll}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
        <View style={plStyles.productGrid}>
          {products.map((item, index) => {
            const priceLabel = formatMoneyFromString(
              typeof item.price === 'number'
                ? formatMoney(item.price, 'USD')
                : String(item.price ?? '$0.00')
            );
            const image = item.imageUrl || 'https://via.placeholder.com/150';

            const wishlisted = !!wishlistEntryForProduct(item);

            return (
              <View
                key={item.id || index}
                style={[
                  plStyles.productGridCard,
                  {
                    width: gridCardWidth,
                    marginRight: index % 2 === 0 ? COL_GUTTER : 0,
                    marginBottom: 20,
                  },
                ]}
              >
                {/* Heart outside image press target; high z-index + persist taps so ScrollView does not steal the press. */}
                <View
                  style={{ position: 'relative' }}
                  collapsable={Platform.OS === 'android' ? false : undefined}
                >
                  <TouchableOpacity activeOpacity={0.92} onPress={() => openProductDetails(item)}>
                    <View
                      style={{
                        width: gridCardWidth - 20,
                        height: gridCardWidth - 20,
                        alignSelf: 'center',
                        marginBottom: 6,
                        backgroundColor: '#f9f9f9',
                        borderRadius: 8,
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: 4,
                      }}
                    >
                      <Image
                        source={{ uri: image }}
                        style={{
                          width: gridCardWidth - 28,
                          height: gridCardWidth - 28,
                          borderRadius: 6,
                        }}
                        resizeMode="contain"
                      />
                    </View>
                  </TouchableOpacity>
                  <TouchableOpacity
                    activeOpacity={0.85}
                    onPress={() => handleWishlist(item)}
                    delayPressIn={0}
                    hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                    accessibilityRole="button"
                    accessibilityLabel={wishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
                    style={{
                      position: 'absolute',
                      top: 4,
                      right: 4,
                      zIndex: 20,
                      elevation: 12,
                      backgroundColor: 'rgba(255, 255, 255, 0.95)',
                      borderRadius: 20,
                      padding: 8,
                      shadowColor: '#000',
                      shadowOpacity: 0.12,
                      shadowRadius: 4,
                    }}
                  >
                    <FontAwesome
                      name={wishlisted ? 'heart' : 'heart-o'}
                      size={18}
                      color={wishlisted ? '#ef4444' : '#666'}
                    />
                  </TouchableOpacity>
                </View>
                <TouchableOpacity activeOpacity={0.92} onPress={() => openProductDetails(item)}>
                  <Text style={plStyles.productGridTitle} numberOfLines={2}>
                    {item.title}
                  </Text>
                  <ProductPriceDisplay
                    size="md"
                    price={priceLabel}
                    compareAtPrice={item.compareAtPrice}
                    priceAmount={item.priceAmount}
                    compareAtPriceAmount={item.compareAtPriceAmount}
                    currencyCode={item.currencyCode}
                    variants={item.variants}
                  />
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => {
                    const decision = decideQuickAdd(item as any);
                    if (decision.action === 'sold_out') {
                      Alert.alert('Sold out', 'This product is currently sold out.');
                      return;
                    }
                    if (decision.action === 'choose') {
                      router.push({ pathname: '/(tabs)/product-details', params: { id: item.id } } as any);
                      return;
                    }
                    const variantId = decision.variantId || item.variantId;

                    // If still no variant ID, we can't add to cart
                    if (!variantId) {
                      Alert.alert('Error', 'Product variant information is missing. Cannot add to cart.');
                      return;
                    }

                    addToCart({
                      id: item.id,
                      title: item.title,
                      price: decision.priceAmount != null ? formatMoney(decision.priceAmount, decision.currencyCode) : priceLabel,
                      imageUrl: image,
                      quantity: 1,
                      variantId: variantId // Use the actual variant ID
                    });

                    triggerToast('Added to cart');
                  }}
                  style={plStyles.productGridAddBtn}
                >
                  <Text style={plStyles.productGridAddBtnText}>Add to Cart</Text>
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
        <ToastMessage visible={toastVisible} message={toastMessage} />
      </View>

      {/* Filter sheet */}
      <Modal visible={showFilters} animationType="slide" transparent>
        <View style={plStyles.modalRoot}>
          <Pressable style={plStyles.modalBackdrop} onPress={() => setShowFilters(false)} />
          <View
            style={[plStyles.modalSheet, { paddingBottom: Math.max(insets.bottom, 20) + 8 }]}
          >
            <View style={plStyles.modalHandle} />
            <View style={plStyles.modalHeaderRow}>
              <Text style={plStyles.modalTitle}>Filters</Text>
              <Pressable
                onPress={() => setShowFilters(false)}
                hitSlop={{ top: 24, bottom: 24, left: 24, right: 24 }}
                android_ripple={{ color: 'rgba(0,0,0,0.1)', borderless: true, radius: 36 }}
                style={({ pressed }) => [
                  plStyles.modalCloseBtn,
                  { opacity: pressed ? 0.75 : 1 },
                ]}
                accessibilityRole="button"
                accessibilityLabel="Close filters"
              >
                <Ionicons name="close" size={30} color={PL_TEXT} />
              </Pressable>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ paddingBottom: 8 }}
            >
              <View style={plStyles.sectionBlock}>
                <View style={plStyles.sectionLabelRow}>
                  <View style={plStyles.sectionIconWrap}>
                    <FontAwesome name="money" size={18} color={PL_MUTED} />
                  </View>
                  <Text style={plStyles.sectionLabel}>Price range</Text>
                </View>
                <View style={plStyles.chipRow}>
                  {(
                    [
                      {
                        label: `${formatMoney(0)} – ${formatMoney(25)}`,
                        range: [0, 25] as [number, number],
                      },
                      {
                        label: `${formatMoney(25)} – ${formatMoney(100)}`,
                        range: [25, 100] as [number, number],
                      },
                      { label: `${formatMoney(100)}+`, range: [100, 999] as [number, number] },
                    ] as const
                  ).map(({ label, range }) => {
                    const on =
                      filters.priceRange[0] === range[0] && filters.priceRange[1] === range[1];
                    return (
                      <TouchableOpacity
                        key={label}
                        onPress={() => setFilters({ ...filters, priceRange: range })}
                        style={[plStyles.chip, on && plStyles.chipActive]}
                        activeOpacity={0.85}
                      >
                        <Text style={[plStyles.chipText, on && plStyles.chipTextActive]}>
                          {label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              <View style={plStyles.sectionBlock}>
                <View style={plStyles.sectionLabelRow}>
                  <View style={plStyles.sectionIconWrap}>
                    <FontAwesome name="th-large" size={17} color={PL_MUTED} />
                  </View>
                  <Text style={plStyles.sectionLabel}>Category</Text>
                </View>
                <View style={plStyles.chipRow}>
                  {['Makeup', 'Skincare', 'Fragrance'].map((cat) => {
                    const on = filters.category === cat.toLowerCase();
                    return (
                      <TouchableOpacity
                        key={cat}
                        onPress={() =>
                          setFilters({
                            ...filters,
                            category: on ? '' : cat.toLowerCase(),
                          })
                        }
                        style={[plStyles.chip, on && plStyles.chipActive]}
                        activeOpacity={0.85}
                      >
                        <Text style={[plStyles.chipText, on && plStyles.chipTextActive]}>{cat}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              <View style={plStyles.sectionBlock}>
                <View style={plStyles.sectionLabelRow}>
                  <View style={plStyles.sectionIconWrap}>
                    <FontAwesome name="tags" size={17} color={PL_MUTED} />
                  </View>
                  <Text style={plStyles.sectionLabel}>Tags</Text>
                </View>
                <View style={plStyles.chipRow}>
                  {['New', 'Sale', 'Organic'].map((tag) => {
                    const selected = filters.tags.includes(tag.toLowerCase());
                    return (
                      <TouchableOpacity
                        key={tag}
                        onPress={() => {
                          const t = tag.toLowerCase();
                          const newTags = selected
                            ? filters.tags.filter((x) => x !== t)
                            : [...filters.tags, t];
                          setFilters({ ...filters, tags: newTags });
                        }}
                        style={[plStyles.chip, selected && plStyles.chipActive]}
                        activeOpacity={0.85}
                      >
                        <Text
                          style={[plStyles.chipText, selected && plStyles.chipTextActive]}
                        >
                          {tag}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              <View style={plStyles.sectionBlock}>
                <View style={plStyles.sectionLabelRow}>
                  <View style={plStyles.sectionIconWrap}>
                    <FontAwesome name="star" size={17} color={PL_MUTED} />
                  </View>
                  <Text style={plStyles.sectionLabel}>Minimum rating</Text>
                </View>
                <View style={plStyles.starRow}>
                  {[1, 2, 3, 4, 5].map((star) => {
                    const on = filters.rating >= star;
                    return (
                      <TouchableOpacity
                        key={star}
                        onPress={() =>
                          setFilters({
                            ...filters,
                            rating: filters.rating === star ? 0 : star,
                          })
                        }
                        hitSlop={{ top: 14, bottom: 14, left: 10, right: 10 }}
                        activeOpacity={0.7}
                      >
                        <FontAwesome
                          name={on ? 'star' : 'star-o'}
                          size={32}
                          color={on ? '#F59E0B' : PL_MUTED}
                        />
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            </ScrollView>

            <TouchableOpacity
              onPress={() => {
                setShowFilters(false);
                resetAndLoad();
              }}
              style={plStyles.applyBtn}
              activeOpacity={0.88}
            >
              <Text style={plStyles.applyBtnText}>Apply filters</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => {
                setFilters({ ...DEFAULT_FILTERS });
              }}
              style={plStyles.secondaryBtn}
              activeOpacity={0.7}
            >
              <Text style={plStyles.secondaryBtnText}>Reset all</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </>
  );
}
