import React, { createContext, useContext, useState, ReactNode, useEffect } from 'react';
import { addToWishlist as addToWishlistAPI, removeFromWishlist as removeFromWishlistAPI, getWishlist, checkWishlistStatus } from '@/api/wishlist';
import { useAuth } from '@/hooks/useAuth';
import { storage, KEYS } from '@/utils/storage';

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
            console.error('Failed to load local wishlist:', error);
        }
    };

    const saveLocalWishlist = async (items: WishlistItem[]) => {
        try {
            await storage.set(KEYS.LOCAL_WISHLIST, JSON.stringify(items));
        } catch (error) {
            console.error('Failed to save local wishlist:', error);
        }
    };

    const refreshWishlist = async () => {
        console.log('Refresh wishlist called, user:', user);
        if (!user) {
            console.log('No user found, loading local wishlist');
            await loadLocalWishlist();
            return;
        }

        try {
            setLoading(true);
            console.log('Fetching wishlist from API...');
            const response = await getWishlist();
            console.log('Wishlist fetched successfully:', response);

            // Merge server wishlist with local wishlist
            const localWishlist = await storage.get(KEYS.LOCAL_WISHLIST);
            let localItems: WishlistItem[] = [];
            if (localWishlist) {
                localItems = JSON.parse(localWishlist);
            }

            // Combine server and local items, avoiding duplicates
            const serverItems = response.wishlist;
            const combinedItems = [...serverItems];

            localItems.forEach(localItem => {
                const exists = serverItems.some(serverItem => serverItem.productGid === localItem.productGid);
                if (!exists) {
                    combinedItems.push(localItem);
                }
            });

            setWishlist(combinedItems);

            // Clear local wishlist after merging
            await storage.del(KEYS.LOCAL_WISHLIST);

        } catch (error) {
            console.error('Failed to fetch wishlist:', error);
            // Fallback to local wishlist if API fails
            await loadLocalWishlist();
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        refreshWishlist();
    }, [user]);

    const addToWishlist = async (item: { productGid: string; title?: string; price?: string; imageUrl?: string }) => {
        console.log('Adding to wishlist:', item);

        // Validate productGid
        if (!item.productGid || item.productGid.trim() === '') {
            console.error('ProductGid is empty or invalid:', item.productGid);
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
            console.log('No user found, adding to local wishlist');
            // Add to local wishlist for guest users
            const updatedWishlist = [...wishlist, wishlistItem];
            setWishlist(updatedWishlist);
            await saveLocalWishlist(updatedWishlist);
            return;
        }

        try {
            // User is logged in, add to server
            console.log('User is logged in, adding to server wishlist...');
            const response = await addToWishlistAPI(item);
            console.log('Wishlist API response:', response);
            setWishlist(prev => [...prev, response.item]);
            console.log('Successfully added to server wishlist');
        } catch (error: any) {
            console.error('Failed to add to server wishlist, adding locally:', error);

            // Check if it's an authentication error
            if (error?.message?.includes('auth') || error?.status === 401) {
                throw new Error('auth_required');
            }

            // Fallback to local storage if server fails
            const updatedWishlist = [...wishlist, wishlistItem];
            setWishlist(updatedWishlist);
            await saveLocalWishlist(updatedWishlist);
            console.log('Added to local wishlist as fallback');
        }
    };

    const removeFromWishlist = async (productGid: string) => {
        console.log('Removing from wishlist:', productGid);

        // Remove from local state immediately
        const updatedWishlist = wishlist.filter(item => item.productGid !== productGid);
        setWishlist(updatedWishlist);

        if (!user) {
            console.log('No user found, removing from local wishlist');
            // Remove from local storage for guest users
            await saveLocalWishlist(updatedWishlist);
            return;
        }

        try {
            // User is logged in, remove from server
            await removeFromWishlistAPI(productGid);
        } catch (error: any) {
            console.error('Failed to remove from server wishlist:', error);

            // Check if it's an authentication error
            if (error?.message?.includes('auth') || error?.status === 401) {
                throw new Error('auth_required');
            }

            // Item already removed from local state, so no need to revert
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


