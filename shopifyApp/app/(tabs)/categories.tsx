import { useEffect, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity } from 'react-native';
import { useRouter, usePathname } from 'expo-router';
import { FontAwesome } from '@expo/vector-icons';
import { fetchCategories as fetchCategoriesApi } from '@/api/shopify';
import { useAuth } from '@/hooks/useAuth';
import { logger } from '@/utils/logger';

// Collection interface
interface Collection {
    id: string;
    title: string;
    handle: string;
    description: string;
    image: string | null;
    products?: any[];
}

// Main category structure matching the store
interface MainCategory {
    title: string;
    subcategories: Collection[];
}

export default function CategoriesScreen() {
    const [allCollections, setAllCollections] = useState<Collection[]>([]);
    const [organizedCategories, setOrganizedCategories] = useState<MainCategory[]>([]);
    const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
    const [loadingState, setLoadingState] = useState(true);
    const router = useRouter();
    const pathname = usePathname();
    const { user, loading: authLoading } = useAuth();

    // Organize collections by main category (matching store structure)
    const organizeCollections = (collections: Collection[]): MainCategory[] => {
        // Main categories from the store
        const mainCategories: { [key: string]: string[] } = {
            'SKINCARE': ['CLEANSERS', 'EXFOLIATORS', 'TONERS', 'SERUMS', 'SHEET MASKS', 'EYE CREAMS', 'MOISTURIZERS', 'SKINCARE KITS', 'LIP CARE'],
            'BODY & HAIR': ['BODY', 'HAIR', 'BODY CARE', 'HAIR CARE'],
            'MAKEUP': ['MAKEUP', 'COSMETICS', 'BEAUTY'],
            'BRANDS': ['ANUA', 'BEAUTY OF JOSEON', 'CELIMAX', 'COXIR', 'COSRX', 'ETUDE HOUSE', 'K-SECRET', 'LA NEIGE', 'HARUHARU WONDER', 'ISNTREE', 'MARY & MAY', 'MEDICUBE', 'MEDIPEEL', 'NATURE REPUBLIC', 'PERIPERA', 'SECRET KEY', 'SKIN1004', 'SOME BY MI', 'SKINFOOD', 'TIAM', 'TOCOBO', 'THE SAEM'],
        };

        const organized: MainCategory[] = [];
        const usedCollectionIds = new Set<string>();

        // Organize by main category
        Object.entries(mainCategories).forEach(([mainTitle, subcategoryTitles]) => {
            const subcategories: Collection[] = [];

            subcategoryTitles.forEach(subTitle => {
                // Find collections that match this subcategory (case-insensitive, partial match)
                const matching = collections.filter(c => {
                    const titleUpper = c.title.toUpperCase();
                    return !usedCollectionIds.has(c.id) &&
                        (titleUpper.includes(subTitle.toUpperCase()) ||
                            subTitle.toUpperCase().includes(titleUpper));
                });

                matching.forEach(collection => {
                    usedCollectionIds.add(collection.id);
                    subcategories.push(collection);
                });
            });

            // Also find collections that contain the main category name
            const mainCategoryCollections = collections.filter(c => {
                const titleUpper = c.title.toUpperCase();
                return !usedCollectionIds.has(c.id) &&
                    titleUpper.includes(mainTitle.toUpperCase()) &&
                    !subcategories.some(sub => sub.id === c.id);
            });

            mainCategoryCollections.forEach(collection => {
                usedCollectionIds.add(collection.id);
                subcategories.push(collection);
            });

            if (subcategories.length > 0) {
                organized.push({
                    title: mainTitle,
                    subcategories: subcategories.sort((a, b) => a.title.localeCompare(b.title))
                });
            }
        });

        // Add remaining collections to "SHOP ALL" or "OTHER"
        const remaining = collections.filter(c => !usedCollectionIds.has(c.id));
        if (remaining.length > 0) {
            organized.push({
                title: 'SHOP ALL',
                subcategories: remaining.sort((a, b) => a.title.localeCompare(b.title))
            });
        }

        return organized;
    };

    useEffect(() => {
        const loadCategories = async () => {
            try {
                if (authLoading) return;
                setLoadingState(true);
                // Fetch ALL collections (no limit)
                const data = await fetchCategoriesApi(3, 250);
                const normalized = Array.isArray(data)
                    ? data
                    : data?.collections?.edges?.map((edge: any) => edge.node) ?? [];

                setAllCollections(normalized);
                const organized = organizeCollections(normalized);
                setOrganizedCategories(organized);
                // Auto-select first category if available
                if (organized.length > 0 && !selectedCategory) {
                    setSelectedCategory(organized[0].title);
                }
                logger.log(`[Categories] Loaded ${normalized.length} collections, organized into ${organized.length} main categories`);
            } catch (error) {
                logger.error('Error fetching categories:', error);
            } finally {
                setLoadingState(false);
            }
        };
        loadCategories();
    }, [authLoading, user]);

    return (
        <ScrollView className="flex-1 bg-white px-4 pt-6">
            {/* App Title */}
            <Text className="text-3xl font-bold text-center mb-4 tracking-wide">basket.</Text>

            {/* Search Bar */}
            <TouchableOpacity
                onPress={() => router.push('/search')}
                className="flex-row items-center bg-gray-100 rounded-full px-4 py-3 mb-6"
                style={{ height: 50 }}
            >
                <FontAwesome name="search" size={18} color="#555" style={{ marginRight: 8 }} />
                <Text className="text-sm text-gray-600">Search for your favorite products</Text>
            </TouchableOpacity>

            {/* Main Category Titles - Horizontal Scrollable Tabs */}
            {!loadingState && organizedCategories.length > 0 && (
                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    className="mb-6"
                    contentContainerStyle={{ paddingHorizontal: 16 }}
                >
                    {organizedCategories.map((mainCategory) => (
                        <TouchableOpacity
                            key={mainCategory.title}
                            onPress={() => setSelectedCategory(mainCategory.title)}
                            className={`mr-4 px-4 py-2 rounded-full ${selectedCategory === mainCategory.title
                                    ? 'bg-black'
                                    : 'bg-gray-100'
                                }`}
                        >
                            <Text
                                className={`font-semibold text-base ${selectedCategory === mainCategory.title
                                        ? 'text-white'
                                        : 'text-gray-700'
                                    }`}
                            >
                                {mainCategory.title}
                            </Text>
                        </TouchableOpacity>
                    ))}
                </ScrollView>
            )}

            {/* Subcategories List - Shows when a category is selected */}
            <View className="pb-8 px-4">
                {loadingState ? (
                    <View className="flex-1 justify-center items-center py-8">
                        <Text className="text-gray-500">Loading categories...</Text>
                    </View>
                ) : selectedCategory && organizedCategories.length > 0 ? (
                    (() => {
                        const selectedMainCategory = organizedCategories.find(
                            cat => cat.title === selectedCategory
                        );
                        return selectedMainCategory ? (
                            <View>
                                {selectedMainCategory.subcategories.length > 0 ? (
                                    selectedMainCategory.subcategories.map((subcategory) => (
                                        <TouchableOpacity
                                            key={subcategory.id}
                                            className="bg-white border border-gray-200 rounded-xl px-4 py-4 mb-3 flex-row justify-between items-center shadow-sm"
                                            onPress={() => {
                                                router.push({ 
                                                    pathname: '/collection/[handle]' as const,
                                                    params: { handle: subcategory.handle, returnTo: pathname }
                                                });
                                            }}
                                        >
                                            <View className="flex-1">
                                                <Text className="font-semibold text-gray-800 text-base">
                                                    {subcategory.title}
                                                </Text>
                                                {subcategory.description && (
                                                    <Text className="text-gray-600 text-sm mt-1" numberOfLines={2}>
                                                        {subcategory.description}
                                                    </Text>
                                                )}
                                                {subcategory.products && subcategory.products.length > 0 && (
                                                    <Text className="text-gray-500 text-xs mt-1">
                                                        {subcategory.products.length} {subcategory.products.length === 1 ? 'product' : 'products'}
                                                    </Text>
                                                )}
                                            </View>
                                            <FontAwesome name="chevron-right" size={14} color="#999" style={{ marginLeft: 12 }} />
                                        </TouchableOpacity>
                                    ))
                                ) : (
                                    <View className="flex-1 justify-center items-center py-8">
                                        <Text className="text-gray-500">No subcategories found</Text>
                                    </View>
                                )}
                            </View>
                        ) : null;
                    })()
                ) : (
                    <View className="flex-1 justify-center items-center py-8">
                        <Text className="text-gray-500">Select a category above</Text>
                    </View>
                )}
            </View>
        </ScrollView>
    );
}
