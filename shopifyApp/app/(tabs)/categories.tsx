import { useEffect, useMemo, useRef, useState } from 'react';
import {
    View,
    Text,
    ScrollView,
    TouchableOpacity,
    Pressable,
    Image,
    ActivityIndicator,
    StyleSheet,
    useWindowDimensions,
    Platform,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FontAwesome } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { fetchCategories as fetchCategoriesApi } from '@/api/shopify';
import { useAuth } from '@/hooks/useAuth';
import { logger } from '@/utils/logger';

interface Collection {
    id: string;
    title: string;
    handle: string;
    description?: string;
    image?: string | null | { url?: string; altText?: string };
    products?: any[];
    _totalProducts?: number;
}

interface MainCategory {
    title: string;
    subcategories: Collection[];
}

const BG = '#F4F4F6';
const CARD = '#FFFFFF';
const TEXT = '#111827';
const MUTED = '#6B7280';
const ACCENT = '#111827';

function heroImageForCollection(c: Collection): string | null {
    if (typeof c.image === 'string' && c.image) return c.image;
    if (c.image && typeof c.image === 'object' && c.image.url) return c.image.url;
    const p0 = c.products?.[0];
    if (p0?.image && typeof p0.image === 'string') return p0.image;
    return null;
}

function productCount(c: Collection): number | null {
    if (typeof c._totalProducts === 'number' && c._totalProducts >= 0) return c._totalProducts;
    if (Array.isArray(c.products)) return c.products.length;
    return null;
}

export default function CategoriesScreen() {
    const [organizedCategories, setOrganizedCategories] = useState<MainCategory[]>([]);
    const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
    const [loadingState, setLoadingState] = useState(true);
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const { width: winW } = useWindowDimensions();
    const { loading: authLoading } = useAuth();
    const categoriesRequestInFlightRef = useRef(false);
    const initialLoadDoneRef = useRef(false);

    const organizeCollections = (collections: Collection[]): MainCategory[] => {
        const mainCategories: { [key: string]: string[] } = {
            SKINCARE: [
                'CLEANSERS',
                'EXFOLIATORS',
                'TONERS',
                'SERUMS',
                'SHEET MASKS',
                'EYE CREAMS',
                'MOISTURIZERS',
                'SKINCARE KITS',
                'SKINCARE SETS',
                'LIP CARE',
            ],
            'BODY & HAIR': ['BODY', 'HAIR', 'BODY CARE', 'HAIR CARE'],
            MAKEUP: ['MAKEUP', 'COSMETICS', 'BEAUTY'],
            BRANDS: [
                'ANUA',
                'BEAUTY OF JOSEON',
                'CELIMAX',
                'COXIR',
                'COSRX',
                'ETUDE HOUSE',
                'K-SECRET',
                'LA NEIGE',
                'HARUHARU WONDER',
                'ISNTREE',
                'MARY & MAY',
                'MEDICUBE',
                'MEDIPEEL',
                'NATURE REPUBLIC',
                'PERIPERA',
                'SECRET KEY',
                'SKIN1004',
                'SOME BY MI',
                'SKINFOOD',
                'TIAM',
                'TOCOBO',
                'THE SAEM',
            ],
        };

        const organized: MainCategory[] = [];
        const usedCollectionIds = new Set<string>();

        Object.entries(mainCategories).forEach(([mainTitle, subcategoryTitles]) => {
            const subcategories: Collection[] = [];

            subcategoryTitles.forEach((subTitle) => {
                const matching = collections.filter((c) => {
                    const titleUpper = c.title.toUpperCase();
                    return (
                        !usedCollectionIds.has(c.id) &&
                        (titleUpper.includes(subTitle.toUpperCase()) ||
                            subTitle.toUpperCase().includes(titleUpper))
                    );
                });

                matching.forEach((collection) => {
                    usedCollectionIds.add(collection.id);
                    subcategories.push(collection);
                });
            });

            const mainCategoryCollections = collections.filter((c) => {
                const titleUpper = c.title.toUpperCase();
                return (
                    !usedCollectionIds.has(c.id) &&
                    titleUpper.includes(mainTitle.toUpperCase()) &&
                    !subcategories.some((sub) => sub.id === c.id)
                );
            });

            mainCategoryCollections.forEach((collection) => {
                usedCollectionIds.add(collection.id);
                subcategories.push(collection);
            });

            if (subcategories.length > 0) {
                organized.push({
                    title: mainTitle,
                    subcategories: subcategories.sort((a, b) => a.title.localeCompare(b.title)),
                });
            }
        });

        const remaining = collections.filter((c) => !usedCollectionIds.has(c.id));
        if (remaining.length > 0) {
            organized.push({
                title: 'SHOP ALL',
                subcategories: remaining.sort((a, b) => a.title.localeCompare(b.title)),
            });
        }

        return organized;
    };

    useEffect(() => {
        const loadCategories = async () => {
            try {
                if (authLoading || initialLoadDoneRef.current || categoriesRequestInFlightRef.current) return;
                categoriesRequestInFlightRef.current = true;
                setLoadingState(true);
                const data = await fetchCategoriesApi(3, 250);
                const normalized = Array.isArray(data)
                    ? data
                    : data?.collections?.edges?.map((edge: any) => edge.node) ?? [];

                const organized = organizeCollections(normalized);
                setOrganizedCategories(organized);
                if (organized.length > 0 && !selectedCategory) {
                    setSelectedCategory(organized[0].title);
                }
                logger.debug(`[Categories] Loaded ${normalized.length} collections → ${organized.length} groups`);
                initialLoadDoneRef.current = true;
            } catch (error) {
                logger.error('Error fetching categories:', error);
            } finally {
                setLoadingState(false);
                categoriesRequestInFlightRef.current = false;
            }
        };
        loadCategories();
    }, [authLoading]);

    const selectedMain = useMemo(
        () => organizedCategories.find((c) => c.title === selectedCategory),
        [organizedCategories, selectedCategory]
    );

    const gap = 16;
    const pad = 20;
    const rowInner = winW - pad * 2;
    const tileW = (rowInner - gap) / 2;
    const tileImageH = Math.round(tileW * 1.05);

    return (
        <View style={[styles.screen, { paddingTop: insets.top }]}>
            <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.scrollContent}
                nestedScrollEnabled
            >
                <View style={[styles.headerBlock, { paddingHorizontal: pad }]}>
                    <Text style={styles.overline}>Shop</Text>
                    <Text style={styles.screenTitle}>Categories</Text>
                    <Text style={styles.subtitle}>Browse collections curated for you</Text>
                </View>

                <Pressable
                    onPress={() => router.push('/search')}
                    style={({ pressed }) => [
                        styles.searchCard,
                        { marginHorizontal: pad, opacity: pressed ? 0.92 : 1 },
                    ]}
                    android_ripple={{ color: 'rgba(0,0,0,0.06)' }}
                >
                    <View style={styles.searchInner}>
                        <View style={styles.searchIconWrap}>
                            <FontAwesome name="search" size={16} color={MUTED} />
                        </View>
                        <Text style={styles.searchPlaceholder}>Search products & brands</Text>
                    </View>
                </Pressable>

                {loadingState ? (
                    <View style={styles.loadingWrap}>
                        <ActivityIndicator size="large" color={ACCENT} />
                        <Text style={styles.loadingText}>Loading collections…</Text>
                    </View>
                ) : (
                    <>
                        {organizedCategories.length > 0 && (
                            <View style={[styles.tabsSection, { paddingHorizontal: pad }]}>
                                <ScrollView
                                    horizontal
                                    nestedScrollEnabled
                                    bounces
                                    showsHorizontalScrollIndicator
                                    indicatorStyle={
                                        Platform.OS === 'ios' ? 'black' : undefined
                                    }
                                    style={styles.tabsHScroll}
                                    contentContainerStyle={styles.tabsBarContent}
                                    keyboardShouldPersistTaps="handled"
                                >
                                    {organizedCategories.map((mainCategory) => {
                                        const active =
                                            selectedCategory === mainCategory.title;
                                        return (
                                            <View
                                                key={mainCategory.title}
                                                style={styles.tabChipWrap}
                                            >
                                                <Pressable
                                                    onPress={() =>
                                                        setSelectedCategory(
                                                            mainCategory.title
                                                        )
                                                    }
                                                    style={({ pressed }) => [
                                                        styles.tabPill,
                                                        active
                                                            ? styles.tabPillActive
                                                            : styles.tabPillIdle,
                                                        { opacity: pressed ? 0.88 : 1 },
                                                    ]}
                                                >
                                                    <Text
                                                        style={[
                                                            styles.tabPillText,
                                                            active &&
                                                                styles.tabPillTextActive,
                                                        ]}
                                                        numberOfLines={1}
                                                    >
                                                        {mainCategory.title}
                                                    </Text>
                                                </Pressable>
                                            </View>
                                        );
                                    })}
                                </ScrollView>
                            </View>
                        )}

                        {selectedMain && selectedMain.subcategories.length > 0 ? (
                            <View style={{ paddingHorizontal: pad, paddingBottom: 28 }}>
                                <View style={styles.sectionHead}>
                                    <Text style={styles.sectionTitle}>{selectedMain.title}</Text>
                                    <Text style={styles.sectionMeta}>
                                        {selectedMain.subcategories.length} collections
                                    </Text>
                                </View>

                                <View style={[styles.grid, { width: rowInner }]}>
                                    {selectedMain.subcategories.map((sub, index) => {
                                        const img = heroImageForCollection(sub);
                                        const count = productCount(sub);
                                        return (
                                            <TouchableOpacity
                                                key={sub.id}
                                                activeOpacity={0.88}
                                                onPress={() =>
                                                    router.push(`/collection/${sub.handle}`)
                                                }
                                                style={[
                                                    styles.tile,
                                                    {
                                                        width: tileW,
                                                        marginRight: index % 2 === 0 ? gap : 0,
                                                    },
                                                ]}
                                            >
                                                <View
                                                    style={[
                                                        styles.tileImageWrap,
                                                        { height: tileImageH },
                                                    ]}
                                                >
                                                    {img ? (
                                                        <Image
                                                            source={{ uri: img }}
                                                            style={styles.tileImage}
                                                            resizeMode="cover"
                                                        />
                                                    ) : (
                                                        <LinearGradient
                                                            colors={['#E8E8EC', '#D1D5DB']}
                                                            style={StyleSheet.absoluteFill}
                                                        />
                                                    )}
                                                    <LinearGradient
                                                        colors={[
                                                            'transparent',
                                                            'rgba(0,0,0,0.55)',
                                                        ]}
                                                        style={styles.tileGradient}
                                                    />
                                                    {count != null && count > 0 && (
                                                        <View style={styles.countBadge}>
                                                            <Text style={styles.countBadgeText}>
                                                                {count}{' '}
                                                                {count === 1 ? 'item' : 'items'}
                                                            </Text>
                                                        </View>
                                                    )}
                                                </View>
                                                <View style={styles.tileBody}>
                                                    <Text style={styles.tileTitle} numberOfLines={2}>
                                                        {sub.title}
                                                    </Text>
                                                    {sub.description ? (
                                                        <Text
                                                            style={styles.tileDesc}
                                                            numberOfLines={2}
                                                        >
                                                            {sub.description}
                                                        </Text>
                                                    ) : null}
                                                </View>
                                            </TouchableOpacity>
                                        );
                                    })}
                                </View>
                            </View>
                        ) : !loadingState && organizedCategories.length === 0 ? (
                            <View style={styles.emptyWrap}>
                                <FontAwesome name="folder-open-o" size={48} color="#D1D5DB" />
                                <Text style={styles.emptyTitle}>No categories yet</Text>
                                <Text style={styles.emptySub}>
                                    Pull to refresh or check your connection.
                                </Text>
                            </View>
                        ) : (
                            <View style={styles.emptyWrap}>
                                <Text style={styles.emptySub}>Select a group above</Text>
                            </View>
                        )}
                    </>
                )}
            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    screen: {
        flex: 1,
        backgroundColor: BG,
    },
    scrollContent: {
        flexGrow: 1,
    },
    headerBlock: {
        paddingTop: 8,
        paddingBottom: 20,
    },
    overline: {
        fontSize: 11,
        fontWeight: '700',
        letterSpacing: 2,
        color: MUTED,
        textTransform: 'uppercase',
        marginBottom: 10,
    },
    screenTitle: {
        fontSize: 32,
        fontWeight: '800',
        color: TEXT,
        letterSpacing: -0.5,
        marginBottom: 8,
    },
    subtitle: {
        fontSize: 15,
        color: MUTED,
        marginTop: 4,
        lineHeight: 22,
    },
    searchCard: {
        marginTop: 8,
        marginBottom: 12,
        borderRadius: 16,
        backgroundColor: CARD,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.07,
        shadowRadius: 12,
        elevation: 4,
    },
    searchInner: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 14,
        paddingHorizontal: 14,
    },
    searchIconWrap: {
        width: 36,
        height: 36,
        borderRadius: 10,
        backgroundColor: '#F3F4F6',
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 12,
    },
    searchPlaceholder: {
        flex: 1,
        fontSize: 15,
        color: '#9CA3AF',
    },
    loadingWrap: {
        paddingVertical: 48,
        alignItems: 'center',
    },
    loadingText: {
        marginTop: 12,
        fontSize: 14,
        color: MUTED,
    },
    tabsSection: {
        marginTop: 16,
        marginBottom: 12,
    },
    tabsHScroll: {
        flexGrow: 0,
    },
    tabsBarContent: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 10,
        paddingRight: 72,
    },
    /** Margin on a plain View so spacing isn’t eaten by Pressable / gesture wrappers */
    tabChipWrap: {
        marginRight: 56,
        flexShrink: 0,
    },
    tabPill: {
        paddingHorizontal: 24,
        paddingVertical: 12,
        borderRadius: 999,
        flexShrink: 0,
    },
    tabPillIdle: {
        backgroundColor: 'transparent',
        borderWidth: 2,
        borderColor: '#B8BCC8',
    },
    /** Dark text on soft fill + strong border — reads better than white-on-black on all screens */
    tabPillActive: {
        backgroundColor: '#E8EAEF',
        borderWidth: 2,
        borderColor: ACCENT,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.08,
        shadowRadius: 8,
        elevation: 2,
    },
    tabPillText: {
        fontSize: 14,
        fontWeight: '600',
        color: '#4B5563',
    },
    tabPillTextActive: {
        color: ACCENT,
        fontWeight: '800',
    },
    sectionHead: {
        flexDirection: 'row',
        alignItems: 'baseline',
        justifyContent: 'space-between',
        marginTop: 28,
        marginBottom: 22,
        columnGap: 20,
    },
    sectionTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: TEXT,
        flex: 1,
        flexShrink: 1,
        marginRight: 16,
        paddingRight: 4,
        lineHeight: 24,
    },
    sectionMeta: {
        fontSize: 13,
        fontWeight: '500',
        color: MUTED,
        flexShrink: 0,
        marginLeft: 8,
    },
    grid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
    },
    tile: {
        marginBottom: 12,
    },
    tileImageWrap: {
        borderRadius: 18,
        overflow: 'hidden',
        backgroundColor: '#E5E7EB',
    },
    tileImage: {
        width: '100%',
        height: '100%',
    },
    tileGradient: {
        ...StyleSheet.absoluteFillObject,
    },
    countBadge: {
        position: 'absolute',
        top: 10,
        right: 10,
        backgroundColor: 'rgba(255,255,255,0.92)',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 999,
    },
    countBadgeText: {
        fontSize: 11,
        fontWeight: '700',
        color: TEXT,
    },
    tileBody: {
        paddingTop: 12,
        paddingHorizontal: 4,
    },
    tileTitle: {
        fontSize: 15,
        fontWeight: '700',
        color: TEXT,
        lineHeight: 20,
    },
    tileDesc: {
        fontSize: 12,
        color: MUTED,
        marginTop: 4,
        lineHeight: 16,
    },
    emptyWrap: {
        paddingVertical: 56,
        paddingHorizontal: 32,
        alignItems: 'center',
    },
    emptyTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: TEXT,
        marginTop: 16,
    },
    emptySub: {
        fontSize: 14,
        color: MUTED,
        textAlign: 'center',
        marginTop: 8,
        lineHeight: 20,
    },
});
