import React, { useState, useEffect } from 'react';
import { View, Image, Dimensions, ActivityIndicator, ScrollView, TouchableOpacity, Text } from 'react-native';
import { fetchBanners as fetchBannersApi } from '@/api/shopify';
import { logger } from '@/utils/logger';

const { width } = Dimensions.get('window');

interface Banner {
    id: string;
    image: string;
    title?: string;
    subtitle?: string;
}

export default function BannerCarousel() {
    const [banners, setBanners] = useState<Banner[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        loadBanners();
    }, []);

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

            if (imageBanners.length === 0) {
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
                ]);
            } else {
                setBanners(imageBanners);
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
            ]);
        } finally {
            setLoading(false);
        }
    };

    const renderBanner = ({ item }: { item: Banner }) => (
        <TouchableOpacity
            style={{
                borderRadius: 20,
                overflow: 'hidden',
                backgroundColor: '#fff',
                marginHorizontal: 8,
                elevation: 3,
                shadowColor: '#000',
                shadowOffset: { width: 0, height: 2 },
                shadowOpacity: 0.1,
                shadowRadius: 4,
            }}
        >
            <Image
                source={{ uri: item.image }}
                style={{ width: width - 32, height: 180 }}
                resizeMode="cover"
            />
        </TouchableOpacity>
    );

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
        <View style={{ paddingHorizontal: 16, marginTop: 16 }}>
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
                        {renderBanner({ item: banner })}
                    </View>
                ))}
            </ScrollView>
        </View>
    );
}