import React, { useState, useEffect, useRef } from 'react';
import { View, Image, Dimensions, ActivityIndicator, TouchableOpacity, Animated, type ImageSourcePropType } from 'react-native';
import { useRouter } from 'expo-router';
import { fetchBanners as fetchBannersApi } from '@/api/shopify';
import { logger } from '@/utils/logger';

const { width } = Dimensions.get('window');

interface Banner {
    id: string;
    image: string | ImageSourcePropType;
    title?: string;
    subtitle?: string;
    collectionHandle?: string;
}

interface BannerRowProps {
    count: number;
    startIndex?: number;
    banners?: Banner[]; // Accept banners as props to avoid duplicate API calls
}

export default function BannerRow({ count, startIndex = 0, banners: propBanners }: BannerRowProps) {
    const router = useRouter();
    const [banners, setBanners] = useState<Banner[]>([]);
    const [loading, setLoading] = useState(!propBanners);
    const fadeAnim = useRef(new Animated.Value(0)).current;
    const scaleAnim = useRef(new Animated.Value(0.8)).current;

    useEffect(() => {
        if (propBanners && propBanners.length > 0) {
            // Use banners from props (already fetched by parent)
            const selectedBanners = propBanners.slice(startIndex, startIndex + count);
            setBanners(selectedBanners);
            setLoading(false);
        } else if (!propBanners) {
            // Fallback: fetch banners if not provided (for backward compatibility)
            loadBanners();
        }
    }, [propBanners, startIndex, count]);

    useEffect(() => {
        if (banners.length > 0) {
            // Animate banner appearance
            Animated.parallel([
                Animated.timing(fadeAnim, {
                    toValue: 1,
                    duration: 800,
                    useNativeDriver: true,
                }),
                Animated.spring(scaleAnim, {
                    toValue: 1,
                    tension: 50,
                    friction: 8,
                    useNativeDriver: true,
                }),
            ]).start();
        }
    }, [banners]);

    const loadBanners = async () => {
        try {
            setLoading(true);

            const bannerFiles = await fetchBannersApi();

            const imageBanners = (Array.isArray(bannerFiles) ? bannerFiles : [])
                .filter((file: any) =>
                    file?.content_type?.startsWith('image/') &&
                    file?.url
                )
                .map((file: any, index: number) => ({
                    id: file.id || `banner-${index}`,
                    image: file.url,
                    title: file.alt || 'Special Offer',
                    subtitle: 'Shop Now'
                }));

            const selectedBanners = imageBanners.slice(startIndex, startIndex + count);

            if (selectedBanners.length > 0) {
                setBanners(selectedBanners);
            } else {
                setBanners([
                    {
                        id: '1',
                        image: 'https://cdn.shopify.com/s/files/1/0086/5271/8161/files/banner1.jpg',
                        title: 'Special Offer',
                        subtitle: 'Shop Now'
                    },
                    {
                        id: '2',
                        image: 'https://cdn.shopify.com/s/files/1/0086/5271/8161/files/banner2.jpg',
                        title: 'New Collection',
                        subtitle: 'Discover'
                    }
                ].slice(0, count));
            }
        } catch (error) {
            logger.error('Banner API error, using fallback:', error);
            // Fallback to default banners on error
            setBanners([
                {
                    id: '1',
                    image: 'https://cdn.shopify.com/s/files/1/0086/5271/8161/files/banner1.jpg',
                    title: 'Special Offer',
                    subtitle: 'Shop Now'
                },
                {
                    id: '2',
                    image: 'https://cdn.shopify.com/s/files/1/0086/5271/8161/files/banner2.jpg',
                    title: 'New Collection',
                    subtitle: 'Discover'
                }
            ].slice(0, count));
        } finally {
            setLoading(false);
        }
    };

    const resolveImageSource = (image: Banner['image']) =>
        typeof image === 'string' ? { uri: image } : image;

    const openBanner = (item: Banner) => {
        const handle = item.collectionHandle?.trim();
        if (handle) {
            router.push({
                pathname: '/collection/[handle]',
                params: { handle },
            });
        }
    };

    const AnimatedBanner = ({ item }: { item: Banner }) => {
        const pressAnim = useRef(new Animated.Value(1)).current;

        const handlePressIn = () => {
            Animated.spring(pressAnim, {
                toValue: 0.95,
                useNativeDriver: true,
            }).start();
        };

        const handlePressOut = () => {
            Animated.spring(pressAnim, {
                toValue: 1,
                useNativeDriver: true,
            }).start();
        };

        return (
            <Animated.View
                style={{
                    transform: [{ scale: pressAnim }],
                }}
            >
                <TouchableOpacity
                    onPress={() => openBanner(item)}
                    onPressIn={handlePressIn}
                    onPressOut={handlePressOut}
                    activeOpacity={0.9}
                    disabled={!item.collectionHandle?.trim()}
                    style={{
                        borderRadius: 20,
                        overflow: 'hidden',
                        backgroundColor: '#fff',
                        elevation: 5,
                        shadowColor: '#000',
                        shadowOffset: { width: 0, height: 4 },
                        shadowOpacity: 0.15,
                        shadowRadius: 8,
                    }}
                >
                    <Image
                        source={resolveImageSource(item.image)}
                        style={{ width: width - 32, height: 180 }}
                        resizeMode="cover"
                    />
                </TouchableOpacity>
            </Animated.View>
        );
    };

    if (loading) {
        return (
            <View style={{
                paddingHorizontal: 16,
                marginTop: 24,
                marginBottom: 28,
                height: 180,
                justifyContent: 'center',
                alignItems: 'center'
            }}>
                <ActivityIndicator size="large" color="#007AFF" />
            </View>
        );
    }

    if (banners.length === 0) {
        return null;
    }

    return (
        <Animated.View
            style={{
                paddingHorizontal: 16,
                marginTop: 24,
                marginBottom: 28,
                opacity: fadeAnim,
                transform: [{ scale: scaleAnim }],
            }}
        >
            {banners.map((banner, index) => (
                <View
                    key={banner.id}
                    style={{
                        width: width - 32,
                        marginBottom: index < banners.length - 1 ? 14 : 0,
                    }}
                >
                    <AnimatedBanner item={banner} />
                </View>
            ))}
        </Animated.View>
    );
}
