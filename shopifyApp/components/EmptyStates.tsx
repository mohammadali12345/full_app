// Empty state components
import { View, Text, TouchableOpacity } from 'react-native';
import { FontAwesome } from '@expo/vector-icons';

interface EmptyStateProps {
    icon: string;
    title: string;
    message: string;
    actionLabel?: string;
    onAction?: () => void;
}

export function EmptyState({ icon, title, message, actionLabel, onAction }: EmptyStateProps) {
    return (
        <View className="flex-1 justify-center items-center py-20 px-4">
            <FontAwesome name={icon as any} size={64} color="#D1D5DB" />
            <Text className="text-xl font-semibold text-gray-500 mt-4 mb-2 text-center">
                {title}
            </Text>
            <Text className="text-gray-400 text-center mb-6 px-4">
                {message}
            </Text>
            {actionLabel && onAction && (
                <TouchableOpacity
                    onPress={onAction}
                    className="bg-black px-6 py-3 rounded-full"
                    accessibilityLabel={actionLabel}
                    accessibilityRole="button"
                >
                    <Text className="text-white font-semibold">{actionLabel}</Text>
                </TouchableOpacity>
            )}
        </View>
    );
}

export function EmptyWishlist({ onBrowse }: { onBrowse?: () => void }) {
    return (
        <EmptyState
            icon="heart-o"
            title="Your wishlist is empty"
            message="Start adding products you love to your wishlist"
            actionLabel="Browse Products"
            onAction={onBrowse}
        />
    );
}

export function EmptyCart({ onShop }: { onShop?: () => void }) {
    return (
        <EmptyState
            icon="shopping-cart"
            title="Your cart is empty"
            message="Add some products to your cart to get started"
            actionLabel="Start Shopping"
            onAction={onShop}
        />
    );
}

export function EmptySearch({ query }: { query: string }) {
    return (
        <EmptyState
            icon="search"
            title="No results found"
            message={`We couldn't find any products matching "${query}". Try searching for something else.`}
        />
    );
}

export function EmptyCollection({ title }: { title: string }) {
    return (
        <EmptyState
            icon="inbox"
            title={`No products in ${title}`}
            message="This collection doesn't have any products yet. Check back later!"
        />
    );
}


















