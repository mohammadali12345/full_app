import React, { createContext, useContext, useState, ReactNode } from 'react';
import { normalizeVariantId, isValidShopifyGID } from '../utils/shopify';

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
        // Normalize the variant ID to ensure it's a proper Shopify GID
        const normalizedItem = {
            ...item,
            variantId: normalizeVariantId(item.variantId, item.id)
        };

        setCart((prev) => {
            const existing = prev.find((p) => p.id === item.id);
            if (existing) {
                return prev.map((p) =>
                    p.id === item.id ? { ...p, quantity: p.quantity + item.quantity } : p
                );
            }
            return [...prev, normalizedItem];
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
