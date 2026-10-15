import { useEffect, useState } from "react";
import { api } from "../api/client";
import { motion } from "framer-motion";

interface Collection {
    id: string;
    title: string;
    handle: string;
    description: string;
    image: string | null;
    products: Array<{
        id: string;
        title: string;
        image: string;
        price: string;
    }>;
}

interface MainCategory {
    title: string;
    subcategories: Collection[];
}

export default function Collections() {
    const [collections, setCollections] = useState<Collection[]>([]);
    const [organizedCategories, setOrganizedCategories] = useState<MainCategory[]>([]);
    const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        loadCollections();
    }, []);

    const loadCollections = async () => {
        try {
            setLoading(true);
            const response = await api.get("/shopify/categories?products=3&collections=250");
            const data = Array.isArray(response.data) ? response.data : [];

            setCollections(data);
            const organized = organizeCollections(data);
            setOrganizedCategories(organized);

            if (organized.length > 0 && !selectedCategory) {
                setSelectedCategory(organized[0].title);
            }
            setError("");
        } catch (err) {
            console.error("Failed to load collections:", err);
            setError("Failed to load collections");
        } finally {
            setLoading(false);
        }
    };

    const organizeCollections = (collections: Collection[]): MainCategory[] => {
        const mainCategories: { [key: string]: string[] } = {
            'SKINCARE': ['CLEANSERS', 'EXFOLIATORS', 'TONERS', 'SERUMS', 'SHEET MASKS', 'EYE CREAMS', 'MOISTURIZERS', 'SKINCARE KITS', 'LIP CARE'],
            'BODY & HAIR': ['BODY', 'HAIR', 'BODY CARE', 'HAIR CARE'],
            'MAKEUP': ['MAKEUP', 'COSMETICS', 'BEAUTY'],
            'BRANDS': ['ANUA', 'BEAUTY OF JOSEON', 'CELIMAX', 'COXIR', 'COSRX', 'ETUDE HOUSE', 'K-SECRET', 'LA NEIGE', 'HARUHARU WONDER', 'ISNTREE', 'MARY & MAY', 'MEDICUBE', 'MEDIPEEL', 'NATURE REPUBLIC', 'PERIPERA', 'SECRET KEY', 'SKIN1004', 'SOME BY MI', 'SKINFOOD', 'TIAM', 'TOCOBO', 'THE SAEM'],
        };

        const organized: MainCategory[] = [];
        const usedCollectionIds = new Set<string>();

        Object.entries(mainCategories).forEach(([mainTitle, subcategoryTitles]) => {
            const subcategories: Collection[] = [];

            subcategoryTitles.forEach(subTitle => {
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

        const remaining = collections.filter(c => !usedCollectionIds.has(c.id));
        if (remaining.length > 0) {
            organized.push({
                title: 'SHOP ALL',
                subcategories: remaining.sort((a, b) => a.title.localeCompare(b.title))
            });
        }

        return organized;
    };

    const selectedMainCategory = organizedCategories.find(cat => cat.title === selectedCategory);

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                    <h1 className="text-xl sm:text-2xl font-semibold text-gray-900">Collections & Categories</h1>
                    <p className="text-sm text-gray-600 mt-1">
                        View collections from your Shopify store (read-only). Collections are managed in Shopify Admin.
                        This view shows how collections are organized in the mobile app.
                    </p>
                </div>
                <button
                    type="button"
                    onClick={loadCollections}
                    className="w-full sm:w-auto min-h-[44px] px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                >
                    Refresh
                </button>
            </div>

            {error && (
                <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                    <div className="text-sm text-red-600">{error}</div>
                </div>
            )}

            {/* Stats */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                <div className="bg-white rounded-lg border border-gray-200 p-6">
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-sm font-medium text-gray-600">Total Collections</p>
                            <p className="text-2xl font-semibold text-gray-900">{collections.length}</p>
                        </div>
                        <div className="bg-blue-100 p-3 rounded-lg">
                            <svg className="w-6 h-6 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
                            </svg>
                        </div>
                    </div>
                </div>

                <div className="bg-white rounded-lg border border-gray-200 p-6">
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-sm font-medium text-gray-600">Main Categories</p>
                            <p className="text-2xl font-semibold text-gray-900">{organizedCategories.length}</p>
                        </div>
                        <div className="bg-green-100 p-3 rounded-lg">
                            <svg className="w-6 h-6 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z" />
                            </svg>
                        </div>
                    </div>
                </div>

                <div className="bg-white rounded-lg border border-gray-200 p-6">
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-sm font-medium text-gray-600">Total Products</p>
                            <p className="text-2xl font-semibold text-gray-900">
                                {collections.reduce((sum, c) => sum + (c.products?.length || 0), 0)}
                            </p>
                        </div>
                        <div className="bg-purple-100 p-3 rounded-lg">
                            <svg className="w-6 h-6 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
                            </svg>
                        </div>
                    </div>
                </div>
            </div>

            {/* Main Category Tabs */}
            {!loading && organizedCategories.length > 0 && (
                <div className="bg-white rounded-lg border border-gray-200 p-4">
                    <div className="flex items-center gap-2 overflow-x-auto pb-2">
                        {organizedCategories.map((mainCategory) => (
                            <button
                                key={mainCategory.title}
                                onClick={() => setSelectedCategory(mainCategory.title)}
                                className={`px-4 py-2 rounded-lg font-medium whitespace-nowrap transition-colors ${selectedCategory === mainCategory.title
                                    ? 'bg-black text-white'
                                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                                    }`}
                            >
                                {mainCategory.title} ({mainCategory.subcategories.length})
                            </button>
                        ))}
                    </div>
                </div>
            )}

            {/* Collections List */}
            {loading ? (
                <div className="text-center py-12">
                    <div className="w-8 h-8 border-2 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
                    <p className="text-gray-600">Loading collections...</p>
                </div>
            ) : selectedMainCategory ? (
                <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
                    <div className="px-6 py-4 border-b border-gray-200 bg-gray-50">
                        <h3 className="text-lg font-semibold text-gray-900">
                            {selectedMainCategory.title} - {selectedMainCategory.subcategories.length} Collections
                        </h3>
                    </div>
                    <div className="p-6">
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                            {selectedMainCategory.subcategories.map((collection) => (
                                <motion.div
                                    key={collection.id}
                                    className="border border-gray-200 rounded-lg overflow-hidden hover:shadow-lg transition-shadow"
                                    whileHover={{ y: -2 }}
                                    transition={{ type: "spring", stiffness: 320, damping: 22 }}
                                >
                                    {collection.image && (
                                        <img
                                            src={collection.image}
                                            alt={collection.title}
                                            className="w-full h-48 object-cover"
                                        />
                                    )}
                                    <div className="p-4">
                                        <h4 className="font-semibold text-gray-900 mb-2">{collection.title}</h4>
                                        {collection.description && (
                                            <p className="text-sm text-gray-600 mb-3 line-clamp-2">
                                                {collection.description}
                                            </p>
                                        )}
                                        <div className="flex items-center justify-end">
                                            <div className="flex items-center gap-2">
                                                <a
                                                    href={`https://faceshine.me/collections/${collection.handle}`}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="text-sm text-blue-600 hover:text-blue-700 font-medium"
                                                >
                                                    View in Store →
                                                </a>
                                                <span className="text-xs text-gray-400">|</span>
                                                <span className="text-xs text-gray-500">Read-only</span>
                                            </div>
                                        </div>
                                    </div>
                                </motion.div>
                            ))}
                        </div>
                    </div>
                </div>
            ) : (
                <div className="bg-white rounded-lg border border-gray-200 p-12 text-center">
                    <p className="text-gray-500">Select a category above to view collections</p>
                </div>
            )}
        </div>
    );
}

