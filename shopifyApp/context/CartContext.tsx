import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { isValidShopifyGID } from "../utils/shopify";
import { logger } from "../utils/logger";
import { storage, KEYS } from "../utils/storage";

export type CartItem = {
  /** Product id (Shopify product GID or app id) — display / deep links; not unique per line. */
  id: string;
  title: string;
  price: string;
  imageUrl: string;
  quantity: number;
  /** Shopify variant GID — unique cart line identity for merge / qty / remove. */
  variantId: string;
};

type CartContextType = {
  cart: CartItem[];
  /** `true` after initial load from AsyncStorage (avoid flashing empty cart). */
  hydrated: boolean;
  addToCart: (item: CartItem) => void;
  /** Adjust quantity for the line matching `variantId`. */
  updateQuantity: (variantId: string, amount: number) => void;
  /** Remove the line for this Shopify variant. */
  removeFromCart: (variantId: string) => void;
  clearCart: () => void;
};

const CartContext = createContext<CartContextType | undefined>(undefined);

function normalizeLoadedCart(raw: unknown): CartItem[] {
  if (!Array.isArray(raw)) return [];
  const byVariant = new Map<string, CartItem>();

  for (const row of raw) {
    if (!row || typeof row !== "object") continue;
    const o = row as Partial<CartItem>;
    const variantId = typeof o.variantId === "string" ? o.variantId.trim() : "";
    if (
      !variantId ||
      variantId === "0" ||
      variantId === "null" ||
      variantId === "undefined" ||
      !isValidShopifyGID(variantId)
    ) {
      continue;
    }
    const id = typeof o.id === "string" && o.id.trim() ? o.id.trim() : "";
    if (!id) continue;

    const qty = Math.max(1, Math.floor(Number(o.quantity)) || 1);
    const item: CartItem = {
      id,
      title: typeof o.title === "string" ? o.title : "",
      price: typeof o.price === "string" ? o.price : "$0",
      imageUrl: typeof o.imageUrl === "string" ? o.imageUrl : "",
      quantity: qty,
      variantId,
    };

    const existing = byVariant.get(variantId);
    if (existing) {
      byVariant.set(variantId, {
        ...existing,
        quantity: existing.quantity + item.quantity,
        title: item.title || existing.title,
        price: item.price || existing.price,
        imageUrl: item.imageUrl || existing.imageUrl,
        id: item.id || existing.id,
      });
    } else {
      byVariant.set(variantId, item);
    }
  }

  return Array.from(byVariant.values());
}

export const CartProvider = ({ children }: { children: ReactNode }) => {
  const [cart, setCart] = useState<CartItem[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const skipNextPersist = useRef(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const raw = await storage.get(KEYS.CART);
        if (cancelled) return;
        if (raw) {
          try {
            const parsed = JSON.parse(raw) as unknown;
            const next = normalizeLoadedCart(parsed);
            if (next.length) {
              skipNextPersist.current = true;
              setCart(next);
            }
          } catch {
            logger.warn("[CartContext] Ignoring invalid persisted cart JSON");
          }
        }
      } catch (e) {
        logger.warn("[CartContext] Failed to read cart from storage", e);
      } finally {
        if (!cancelled) setHydrated(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    if (skipNextPersist.current) {
      skipNextPersist.current = false;
      return;
    }
    void (async () => {
      try {
        if (cart.length === 0) {
          await storage.del(KEYS.CART);
        } else {
          await storage.set(KEYS.CART, JSON.stringify(cart));
        }
      } catch (e) {
        logger.warn("[CartContext] Failed to persist cart", e);
      }
    })();
  }, [cart, hydrated]);

  const addToCart = useCallback((item: CartItem) => {
    if (
      !item.variantId ||
      item.variantId === "0" ||
      item.variantId === "null" ||
      item.variantId === "undefined" ||
      !isValidShopifyGID(item.variantId)
    ) {
      logger.error("[CartContext] Attempted to add item without a valid Shopify variant ID", {
        productId: item.id,
        title: item.title,
        variantId: item.variantId,
      });
      throw new Error(
        `Cannot add "${item.title}" to cart: Product variant information is missing or invalid.`
      );
    }

    setCart((prev) => {
      const existing = prev.find((p) => p.variantId === item.variantId);
      if (existing) {
        return prev.map((p) =>
          p.variantId === item.variantId
            ? {
                ...p,
                quantity: p.quantity + item.quantity,
                title: item.title || p.title,
                price: item.price || p.price,
                imageUrl: item.imageUrl || p.imageUrl,
                id: item.id || p.id,
              }
            : p
        );
      }
      return [...prev, item];
    });
  }, []);

  const updateQuantity = useCallback((variantId: string, amount: number) => {
    setCart((prev) =>
      prev.map((row) =>
        row.variantId === variantId
          ? { ...row, quantity: Math.max(1, row.quantity + amount) }
          : row
      )
    );
  }, []);

  const removeFromCart = useCallback((variantId: string) => {
    setCart((prev) => prev.filter((row) => row.variantId !== variantId));
  }, []);

  const clearCart = useCallback(() => {
    skipNextPersist.current = true;
    setCart([]);
    void storage.del(KEYS.CART);
  }, []);

  const value = useMemo(
    () => ({
      cart,
      hydrated,
      addToCart,
      updateQuantity,
      removeFromCart,
      clearCart,
    }),
    [cart, hydrated, addToCart, updateQuantity, removeFromCart, clearCart]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
};

export const useCart = () => {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside CartProvider");
  return ctx;
};
