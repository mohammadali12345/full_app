    import React from 'react';
    import { View, Image, Dimensions } from 'react-native';
    import Carousel from 'react-native-snap-carousel';

    const { width } = Dimensions.get('window');

    const banners = [
    { id: 1, image: 'https://cdn.shopify.com/s/files/1/0086/5271/8161/files/banner1.jpg' },
    { id: 2, image: 'https://cdn.shopify.com/s/files/1/0086/5271/8161/files/banner2.jpg' },
    ];

    export default function BannerCarousel() {
    console.log('🧩 Rendering: BannerCarousel');

    const renderItem = ({ item }: { item: { image: string } }) => (
        <View
        style={{
            borderRadius: 20,
            overflow: 'hidden',
            backgroundColor: '#fff',
            marginHorizontal: 8,
        }}
        >
        <Image
            source={{ uri: item.image }}
            style={{ width: width - 32, height: 180 }}
            resizeMode="cover"
        />
        </View>
    );

    return (
        <View style={{ paddingHorizontal: 16, marginTop: 16 }}>
        <Carousel
            data={banners}
            renderItem={renderItem}
            sliderWidth={width}
            itemWidth={width - 32}
            autoplay={true}
            autoplayInterval={3000}
            loop={true}
            layout="default"
            inactiveSlideScale={1}
            inactiveSlideOpacity={1}
        />
        </View>
    );
    }
console.log('🧩 Rendering: BannerCarousel');