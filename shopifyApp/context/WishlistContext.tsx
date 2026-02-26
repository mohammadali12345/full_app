import React, { createContext, useContext, useState, ReactNode, useEffect } from 'react';
import { addToWishlist as addToWishlistAPI, removeFromWishlist as removeFromWishlistAPI, getWishlist, checkWishlistStatus, syncWishlist } from '@/api/wishlist';
import { useAuth } from '@/hooks/useAuth';
import { storage, KEYS } from '@/utils/storage';
import { logger } from '@/utils/logger';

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
    const { user } = useAuth();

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
        if (!user) {
            await loadLocalWishlist();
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
                        logger.log('Successfully synced local wishlist to server');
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
                // If fetch fails, keep local wishlist items
                if (fetchError?.status === 401) {
                    logger.warn('Authentication required for wishlist, using local items');
                    // Keep local items if auth fails
                } else {
                    logger.error('Failed to fetch wishlist:', fetchError);
                }
                // Don't clear wishlist on error, keep what we have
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
        }
    };

    useEffect(() => {
        refreshWishlist();
    }, [user]);

    const addToWishlist = async (item: { productGid: string; title?: string; price?: string; imageUrl?: string }) => {
        // Validate productGid
        if (!item.productGid || item.productGid.trim() === '') {
            logger.error('ProductGid is empty or invalid:', item.productGid);
            throw new Error('Product ID is required');
        }

        // Create wishlist item
        const wishlistItem: WishlistItem = {
            id: `local_${Date.now()}_${item.productGid}`,
            productGid: item.productGid,
            title: item.title,
            price: item.price,
            imageUrl: item.imageUrl,
            addedAt: new Date().toISOString()
        };

        if (!user) {
            // Add to local wishlist for guest users
            const updatedWishlist = [...wishlist, wishlistItem];
            setWishlist(updatedWishlist);
            await saveLocalWishlist(updatedWishlist);
            return;
        }

        try {
            // User is logged in, add to server
            const response = await addToWishlistAPI(item);
            setWishlist(prev => [...prev, response.item]);
        } catch (error: any) {
            logger.error('Failed to add to server wishlist:', error);

            // Check if it's an authentication error (including "Invalid credentials")
            const isAuthError = error?.message?.includes('auth') || 
                               error?.message?.includes('credentials') || 
                               error?.message?.includes('Invalid credentials') ||
                               error?.status === 401 ||
                               error?.status === 403;

            if (isAuthError) {
                // For auth errors, save locally and don't throw - allow guest wishlist
                logger.warn('User not authenticated, saving wishlist item locally');
                const updatedWishlist = [...wishlist, wishlistItem];
                setWishlist(updatedWishlist);
                await saveLocalWishlist(updatedWishlist);
                return; // Silently succeed for guest users
            }

            // Check for network errors
            if (error?.message?.includes('network') || error?.message?.includes('timeout') || error?.message?.includes('fetch')) {
                // Fallback to local storage on network errors
                const updatedWishlist = [...wishlist, wishlistItem];
                setWishlist(updatedWishlist);
                await saveLocalWishlist(updatedWishlist);
                return; // Silently succeed, item saved locally
            }

            // Fallback to local storage if server fails for any other reason
            const updatedWishlist = [...wishlist, wishlistItem];
            setWishlist(updatedWishlist);
            await saveLocalWishlist(updatedWishlist);
            // Don't throw - item is saved locally, user can continue
        }
    };

    const removeFromWishlist = async (productGid: string) => {
        // Remove from local state immediately
        const updatedWishlist = wishlist.filter(item => item.productGid !== productGid);
        setWishlist(updatedWishlist);

        if (!user) {
            // Remove from local storage for guest users
            await saveLocalWishlist(updatedWishlist);
            return;
        }

        try {
            // User is logged in, remove from server
            await removeFromWishlistAPI(productGid);
        } catch (error: any) {
            logger.error('Failed to remove from server wishlist:', error);

            // Check if it's an authentication error
            if (error?.message?.includes('auth') || error?.status === 401) {
                throw new Error('Please sign in to manage your wishlist');
            }

            // Check for network errors
            if (error?.message?.includes('network') || error?.message?.includes('timeout') || error?.message?.includes('fetch')) {
                throw new Error('Network error. Please check your connection and try again');
            }

            // Item already removed from local state, so no need to revert
            throw new Error('Failed to remove item from server');
        }
    };

    const isInWishlist = (productGid: string) => {
        return wishlist.some(item => item.productGid === productGid);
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


