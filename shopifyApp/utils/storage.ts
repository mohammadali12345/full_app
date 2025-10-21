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
};
