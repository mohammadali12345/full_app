// Loading skeleton components
import { View, ActivityIndicator } from 'react-native';

export function ProductSkeleton() {
    return (
        <View className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 mr-4 w-48">
            <View className="w-full h-40 bg-gray-200 rounded-xl mb-3" />
            <View className="h-4 bg-gray-200 rounded mb-2" />
            <View className="h-4 bg-gray-200 rounded w-2/3 mb-2" />
            <View className="h-6 bg-gray-200 rounded w-1/2" />
        </View>
    );
}

export function ProductListSkeleton() {
    return (
        <View className="flex-row flex-wrap px-2">
            {[1, 2, 3, 4, 5, 6].map((i) => (
                <View key={i} className="w-1/2 p-2">
                    <ProductSkeleton />
                </View>
            ))}
        </View>
    );
}

export function CollectionSkeleton() {
    return (
        <View className="px-4 mb-6">
            <View className="flex-row items-center justify-between mb-4">
                <View className="h-6 bg-gray-200 rounded w-32" />
                <View className="h-4 bg-gray-200 rounded w-20" />
            </View>
            <View className="flex-row">
                {[1, 2, 3, 4].map((i) => (
                    <ProductSkeleton key={i} />
                ))}
            </View>
        </View>
    );
}

export function LoadingSpinner({ size = 'large', color = '#000' }: { size?: 'small' | 'large'; color?: string }) {
    return (
        <View className="flex-1 justify-center items-center py-8">
            <ActivityIndicator size={size} color={color} />
        </View>
    );
}


















