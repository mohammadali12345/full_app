// Optimized Image component with caching and error handling
import React, { useState } from 'react';
import { Image, ImageProps, View, ActivityIndicator } from 'react-native';

interface OptimizedImageProps extends ImageProps {
    placeholder?: string;
    fallback?: string;
}

export function OptimizedImage({
    source,
    placeholder = 'https://via.placeholder.com/300?text=Loading...',
    fallback = 'https://via.placeholder.com/300?text=Image+Not+Available',
    style,
    ...props
}: OptimizedImageProps) {
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);
    const [imageUri, setImageUri] = useState(
        typeof source === 'object' && 'uri' in source ? source.uri : placeholder
    );

    const handleLoad = () => {
        setLoading(false);
        if (typeof source === 'object' && 'uri' in source && source.uri) {
            setImageUri(source.uri);
        }
    };

    const handleError = () => {
        setLoading(false);
        setError(true);
        setImageUri(fallback);
    };

    return (
        <View style={style}>
            {loading && !error && (
                <View style={[{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, justifyContent: 'center', alignItems: 'center' }, style]}>
                    <ActivityIndicator size="small" color="#9CA3AF" />
                </View>
            )}
            <Image
                {...props}
                source={{ uri: imageUri }}
                onLoad={handleLoad}
                onError={handleError}
                style={style}
            />
        </View>
    );
}


















