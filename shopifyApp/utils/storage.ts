import AsyncStorage from "@react-native-async-storage/async-storage";

const NS = "faceshine";
const k = (name: string) => `${NS}:${name}`;

export const storage = {
  get: (name: string) => AsyncStorage.getItem(k(name)),
  set: (name: string, val: string) => AsyncStorage.setItem(k(name), val),
  del: (name: string) => AsyncStorage.removeItem(k(name)),
  clearAll: async () => {
    const keys = (await AsyncStorage.getAllKeys()).filter((x) => x.startsWith(`${NS}:`));
    if (keys.length) await AsyncStorage.multiRemove(keys);
  },
};

export const KEYS = {
  TOKENS: "tokens",
  USER: "user",
  DEVICE_ID: "deviceId",
  LOCAL_WISHLIST: "localWishlist",
  /** JSON array of `CartItem` for guest/local cart persistence */
  CART: "cart",
};

/**
 * Removes only auth/session keys (`faceshine:tokens`, `faceshine:user`).
 * Preserves cart, wishlist, device id, and other cached UI data.
 * Logout still calls `unregisterDevice` separately, which clears the Expo push token key when needed.
 */
export async function clearAuthSessionStorage(): Promise<void> {
  await Promise.all([storage.del(KEYS.TOKENS), storage.del(KEYS.USER)]);
}
