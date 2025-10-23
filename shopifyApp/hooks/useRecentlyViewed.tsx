import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_KEY = 'recently_viewed';

export const addRecentlyViewed = async (product: any) => {
    try {
        const data = await AsyncStorage.getItem(STORAGE_KEY);
        let items = data ? JSON.parse(data) : [];

        // Remove if already exists
        items = items.filter((p: any) => p.id !== product.id);

        // Add to beginning
        items.unshift(product);

        // Keep max 10
        if (items.length > 10) items.pop();

        console.log('Storing recently viewed items:', items);
        await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch (e) {
        console.log('Error saving recent view:', e);
    }
};

export const getRecentlyViewed = async () => {
    try {
        const data = await AsyncStorage.getItem(STORAGE_KEY);
        return data ? JSON.parse(data) : [];
    } catch (e) {
        console.log('Error fetching recent view:', e);
        return [];
    }
};

export const clearRecentlyViewed = async () => {
    try {
        await AsyncStorage.removeItem(STORAGE_KEY);
    } catch (e) {
        console.log('Error clearing recent view:', e);
    }
};
