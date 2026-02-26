import React, { useState, useEffect } from 'react';
import { View, Image, Dimensions, ActivityIndicator, ScrollView } from 'react-native';
import { fetchBanners as fetchBannersApi } from '@/api/shopify';
import { logger } from '@/utils/logger';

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
    banners?: Banner[]; // Accept banners as props to avoid duplicate API calls
}

export default function BannerRow({ count, startIndex = 0, banners: propBanners }: BannerRowProps) {

    const [banners, setBanners] = useState<Banner[]>([]);
    const [loading, setLoading] = useState(!propBanners);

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

    const renderBanner = (item: Banner) => (
        <View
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
        </View>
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
        <View
            style={{
                paddingHorizontal: 16,
                marginTop: 16,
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
                {banners.map((banner) => (
                    <View key={banner.id} style={{ width: width - 32 }}>
                        {renderBanner(banner)}
                    </View>
                ))}
            </ScrollView>
        </View>
    );
}
