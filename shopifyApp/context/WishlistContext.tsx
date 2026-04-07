import React, { createContext, useContext, useState, ReactNode, useEffect, useRef } from 'react';
import { addToWishlist as addToWishlistAPI, removeFromWishlist as removeFromWishlistAPI, getWishlist, checkWishlistStatus, syncWishlist } from '@/api/wishlist';
import { useAuth } from '@/hooks/useAuth';
import { storage, KEYS } from '@/utils/storage';
import { logger } from '@/utils/logger';
import { normalizeShopifyProductGid, sameShopifyProductId } from '@/utils/productGid';

type WishlistItem = {
    id: string;
    productGid: string;
    title?: string;
    price?: string;
    imageUrl?: string;
    availableForSale?: boolean;
    addedAt: string;
};

type WishlistContextType = {
    wishlist: WishlistItem[];
    loading: boolean;
    addToWishlist: (item: { productGid: string; title?: string; price?: string; imageUrl?: string }) => Promise<void>;
    removeFromWishlist: (productGid: string) => Promise<void>;
    isInWishlist: (productGid: string) => boolean;
    refreshWishlist: () => Promise<void>;
};

const WishlistContext = createContext<WishlistContextType | undefined>(undefined);

export const WishlistProvider = ({ children }: { children: ReactNode }) => {
    const [wishlist, setWishlist] = useState<WishlistItem[]>([]);
    const [loading, setLoading] = useState(false);
    const { user, logout } = useAuth();
    const refreshInFlightRef = useRef(false);
    const lastRefreshUserRef = useRef<string | null>(null);

    // Load local wishlist on mount
    useEffect(() => {
        loadLocalWishlist();
    }, []);

    const loadLocalWishlist = async () => {
        try {
            const localWishlist = await storage.get(KEYS.LOCAL_WISHLIST);
            if (localWishlist) {
                const parsed = JSON.parse(localWishlist);
                setWishlist(parsed);
            }
        } catch (error) {
            logger.error('Failed to load local wishlist:', error);
        }
    };

    const saveLocalWishlist = async (items: WishlistItem[]) => {
        try {
            await storage.set(KEYS.LOCAL_WISHLIST, JSON.stringify(items));
        } catch (error) {
            logger.error('Failed to save local wishlist:', error);
        }
    };

    const refreshWishlist = async () => {
        if (refreshInFlightRef.current) return;
        refreshInFlightRef.current = true;
        if (!user) {
            await loadLocalWishlist();
            refreshInFlightRef.current = false;
            return;
        }

        try {
            setLoading(true);

            // First, sync local wishlist items to server if any exist
            const localWishlist = await storage.get(KEYS.LOCAL_WISHLIST);
            let localItems: WishlistItem[] = [];
            if (localWishlist) {
                try {
                    localItems = JSON.parse(localWishlist);
                } catch (parseError) {
                    logger.warn('Failed to parse local wishlist, clearing it:', parseError);
                    await storage.del(KEYS.LOCAL_WISHLIST);
                    localItems = [];
                }

                // Sync local items to server
                if (localItems.length > 0) {
                    try {
                        await syncWishlist(
                            localItems.map(item => ({
                                productGid: item.productGid,
                                title: item.title,
                                imageUrl: item.imageUrl,
                                price: item.price
                            }))
                        );

                        // Clear local wishlist after successful sync
                        await storage.del(KEYS.LOCAL_WISHLIST);
                        logger.debug('Successfully synced local wishlist to server');
                    } catch (syncError: any) {
                        // Only log if it's not an auth error (user might have logged out)
                        if (syncError?.status !== 401) {
                            logger.warn('Failed to sync local wishlist (will retry later):', syncError?.message || syncError);
                        }
                        // Continue to fetch server wishlist even if sync fails
                    }
                }
            }

            // Fetch server wishlist
            try {
                const response = await getWishlist();
                setWishlist(response.wishlist);
            } catch (fetchError: any) {
                if (fetchError?.status === 401) {
                    // Stale JWT or revoked session — stop spamming /wishlist and align app state
                    logger.warn('Wishlist: session invalid; signing out locally. Use local wishlist until you sign in again.');
                    try {
                        await logout();
                    } catch {
                        /* ignore */
                    }
                    await loadLocalWishlist();
                    return;
                }
                logger.error('Failed to fetch wishlist:', fetchError);
            }

        } catch (error: any) {
            logger.error('Failed to refresh wishlist:', error);
            // Fallback to local wishlist if API fails
            await loadLocalWishlist();

            // Provide user-friendly error message
            if (error?.status === 401) {
                logger.warn('Authentication required for wishlist');
            } else if (error?.message?.includes('network') || error?.message?.includes('timeout')) {
                logger.warn('Network error while fetching wishlist');
            }
        } finally {
            setLoading(false);
            refreshInFlightRef.current = false;
        }
    };

    useEffect(() => {
        const userKey = user?.id ?? null;
        if (lastRefreshUserRef.current === userKey) return;
        lastRefreshUserRef.current = userKey;
        refreshWishlist();
    }, [user]);

    const addToWishlist = async (item: { productGid: string; title?: string; price?: string; imageUrl?: string }) => {
        const productGid = normalizeShopifyProductGid(item.productGid);
        if (!productGid) {
            logger.error('ProductGid is empty or invalid:', item.productGid);
            throw new Error('Product ID is required');
        }

        // Create wishlist item
        const wishlistItem: WishlistItem = {
            id: `local_${Date.now()}_${productGid}`,
            productGid,
            title: item.title,
            price: item.price,
            imageUrl: item.imageUrl,
            addedAt: new Date().toISOString()
        };

        if (!user) {
            if (wishlist.some((p) => sameShopifyProductId(p.productGid, productGid))) {
                return;
            }
            const updatedWishlist = [...wishlist, wishlistItem];
            setWishlist(updatedWishlist);
            await saveLocalWishlist(updatedWishlist);
            return;
        }

        try {
            const response = await addToWishlistAPI({ ...item, productGid });
            setWishlist((prev) => {
                if (prev.some((p) => sameShopifyProductId(p.productGid, productGid))) {
                    return prev;
                }
                return [...prev, response.item];
            });
        } catch (error: any) {
            logger.error('Failed to add to server wishlist:', error);

            if (error?.message?.includes('auth') || error?.status === 401) {
                throw new Error('Please sign in to save items to your wishlist');
            }

            if (error?.status === 409) {
                try {
                    const response = await getWishlist();
                    setWishlist(response.wishlist);
                } catch {
                    /* ignore */
                }
                const err = new Error('Item already in wishlist') as Error & { status?: number };
                err.status = 409;
                throw err;
            }

            if (error?.message?.includes('network') || error?.message?.includes('timeout') || error?.message?.includes('fetch')) {
                throw new Error('Network error. Please check your connection and try again');
            }

            const updatedWishlist = [...wishlist, wishlistItem];
            setWishlist(updatedWishlist);
            await saveLocalWishlist(updatedWishlist);
            throw new Error('Failed to sync with server. Item saved locally.');
        }
    };

    const removeFromWishlist = async (productGidRaw: string) => {
        const productGid = normalizeShopifyProductGid(productGidRaw);
        if (!productGid) {
            throw new Error('Product ID is required');
        }

        const match = wishlist.find((w) => sameShopifyProductId(w.productGid, productGid));
        const gidForApi = (match?.productGid && match.productGid.trim()) || productGid;

        const updatedWishlist = wishlist.filter(
            (w) => !sameShopifyProductId(w.productGid, productGid)
        );
        setWishlist(updatedWishlist);

        if (!user) {
            await saveLocalWishlist(updatedWishlist);
            return;
        }

        try {
            await removeFromWishlistAPI(gidForApi);
        } catch (error: any) {
            if (error?.status === 404) {
                // Already gone on server; local state already updated.
                return;
            }
            logger.error('Failed to remove from server wishlist:', error);

            if (error?.message?.includes('auth') || error?.status === 401) {
                throw new Error('Please sign in to manage your wishlist');
            }

            if (error?.message?.includes('network') || error?.message?.includes('timeout') || error?.message?.includes('fetch')) {
                throw new Error('Network error. Please check your connection and try again');
            }

            throw new Error('Failed to remove item from server');
        }
    };

    const isInWishlist = (productGidRaw: string) => {
        const productGid = normalizeShopifyProductGid(productGidRaw);
        if (!productGid) return false;
        return wishlist.some((item) => sameShopifyProductId(item.productGid, productGid));
    };

    return (
        <WishlistContext.Provider value={{
            wishlist,
            loading,
            addToWishlist,
            removeFromWishlist,
            isInWishlist,
            refreshWishlist
        }}>
            {children}
        </WishlistContext.Provider>
    );
};

export const useWishlist = () => {
    const ctx = useContext(WishlistContext);
    if (!ctx) throw new Error('useWishlist must be used inside WishlistProvider');
    return ctx;
};


