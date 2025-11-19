import React, { createContext, useContext, useState, ReactNode } from 'react';
import { isValidShopifyGID } from '../utils/shopify';
import { logger } from '../utils/logger';

type CartItem = {
    id: string;
    title: string;
    price: string;
    imageUrl: string;
    quantity: number;
    variantId: string;
};

type CartContextType = {
    cart: CartItem[];
    addToCart: (item: CartItem) => void;
    updateQuantity: (id: string, amount: number) => void;
    removeFromCart: (id: string) => void;
};

const CartContext = createContext<CartContextType | undefined>(undefined);

export const CartProvider = ({ children }: { children: ReactNode }) => {
    const [cart, setCart] = useState<CartItem[]>([]);

    const addToCart = (item: CartItem) => {
        // Validate variant ID - must exist, not be 0/null/undefined, and be valid GID format
        if (!item.variantId ||
            item.variantId === '0' ||
            item.variantId === 'null' ||
            item.variantId === 'undefined' ||
            !isValidShopifyGID(item.variantId)) {
            logger.error(
                '[CartContext] Attempted to add item without a valid Shopify variant ID',
                { productId: item.id, title: item.title, variantId: item.variantId }
            );
            throw new Error(`Cannot add "${item.title}" to cart: Product variant information is missing or invalid.`);
        }

        setCart((prev) => {
            const existing = prev.find((p) => p.id === item.id);
            if (existing) {
                return prev.map((p) =>
                    p.id === item.id
                        ? { ...p, quantity: p.quantity + item.quantity, variantId: item.variantId }
                        : p
                );
            }
            return [...prev, item];
        });
    };

    const updateQuantity = (id: string, amount: number) => {
        setCart((prev) =>
            prev.map((item) =>
                item.id === id
                    ? { ...item, quantity: Math.max(1, item.quantity + amount) }
                    : item
            )
        );
    };

    const removeFromCart = (id: string) => {
        setCart((prev) => prev.filter((item) => item.id !== id));
    };

    return (
        <CartContext.Provider value={{ cart, addToCart, updateQuantity, removeFromCart }}>
            {children}
        </CartContext.Provider>
    );
};

export const useCart = () => {
    const ctx = useContext(CartContext);
    if (!ctx) throw new Error('useCart must be used inside CartProvider');
    return ctx;
};
