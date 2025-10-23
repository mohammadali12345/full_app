import React, { useState, useEffect, useRef } from 'react';
import { View, Image, Dimensions, ActivityIndicator, ScrollView, TouchableOpacity, Animated } from 'react-native';

const { width } = Dimensions.get('window');

interface Banner {
    id: string;
    image: string;
    title?: string;
    subtitle?: string;
}

interface BannerRowProps {
    count: number;
    startIndex?: number;
}

export default function BannerRow({ count, startIndex = 0 }: BannerRowProps) {
    console.log(`🧩 Rendering: BannerRow with ${count} banners starting at index ${startIndex}`);

    const [banners, setBanners] = useState<Banner[]>([]);
    const [loading, setLoading] = useState(true);
    const fadeAnim = useRef(new Animated.Value(0)).current;
    const scaleAnim = useRef(new Animated.Value(0.8)).current;

    useEffect(() => {
        loadBanners();
    }, []);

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

            // Call our backend directly for banners
            const response = await fetch(`${process.env.EXPO_PUBLIC_API_URL || 'http://localhost:3000'}/shopify/banners`, {
                headers: {
                    'Content-Type': 'application/json',
                }
            });

            if (response.ok) {
                const bannerFiles = await response.json();
                console.log('🎯 BannerRow received banner files:', bannerFiles);

                // Filter for image files and transform to banner format
                const imageBanners = bannerFiles
                    .filter((file: any) =>
                        file.content_type?.startsWith('image/') &&
                        file.url
                    )
                    .map((file: any, index: number) => ({
                        id: file.id || `banner-${index}`,
                        image: file.url,
                        title: file.alt || 'Special Offer',
                        subtitle: 'Shop Now'
                    }));

                console.log('🎯 BannerRow transformed banners:', imageBanners);

                // Take banners starting from startIndex
                const selectedBanners = imageBanners.slice(startIndex, startIndex + count);
                setBanners(selectedBanners);
            } else {
                console.log('Banner API response not ok:', response.status);
                // Use fallback banners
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
            console.log('Using fallback banners (API error)');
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

    const AnimatedBanner = ({ item, index }: { item: Banner; index: number }) => {
        const pressAnim = useRef(new Animated.Value(1)).current;
        const slideAnim = useRef(new Animated.Value(50)).current;

        useEffect(() => {
            // Staggered slide-in animation
            Animated.timing(slideAnim, {
                toValue: 0,
                duration: 600,
                delay: index * 100,
                useNativeDriver: true,
            }).start();
        }, []);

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
                    transform: [
                        { translateX: slideAnim },
                        { scale: pressAnim }
                    ],
                }}
            >
                <TouchableOpacity
                    onPressIn={handlePressIn}
                    onPressOut={handlePressOut}
                    activeOpacity={0.9}
                    style={{
                        borderRadius: 20,
                        overflow: 'hidden',
                        backgroundColor: '#fff',
                        marginHorizontal: 8,
                        elevation: 5,
                        shadowColor: '#000',
                        shadowOffset: { width: 0, height: 4 },
                        shadowOpacity: 0.15,
                        shadowRadius: 8,
                    }}
                >
                    <Image
                        source={{ uri: item.image }}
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
                marginTop: 16,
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
                marginTop: 16,
                opacity: fadeAnim,
                transform: [{ scale: scaleAnim }]
            }}
        >
            <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                pagingEnabled
                decelerationRate="fast"
                snapToInterval={width - 16}
                snapToAlignment="start"
            >
                {banners.map((banner, index) => (
                    <View key={banner.id} style={{ width: width - 32 }}>
                        <AnimatedBanner item={banner} index={index} />
                    </View>
                ))}
            </ScrollView>
        </Animated.View>
    );
}
