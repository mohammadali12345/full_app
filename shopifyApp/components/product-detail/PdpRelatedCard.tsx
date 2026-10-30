import { memo } from 'react';
import { View, Text, Image, TouchableOpacity, Platform, StyleSheet } from 'react-native';
import { FontAwesome } from '@expo/vector-icons';
import { ProductPriceDisplay } from '@/components/ProductPriceDisplay';

const PDP_TEXT = '#111827';

const styles = StyleSheet.create({
    cardWrap: { marginRight: 10, width: 136 },
    card: {
        backgroundColor: 'white',
        borderRadius: 10,
        padding: 8,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.08,
        shadowRadius: 3,
        elevation: 2,
    },
    imgWrap: {
        position: 'relative',
        marginBottom: 6,
        width: '100%',
        aspectRatio: 1,
        backgroundColor: '#f9f9f9',
        borderRadius: 7,
        alignItems: 'center',
        justifyContent: 'center',
        padding: 4,
    },
    img: { width: '100%', height: '100%', borderRadius: 5 },
    overlayBtn: {
        position: 'absolute',
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: 'rgba(255,255,255,0.92)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    title: {
        fontSize: 12,
        fontWeight: '600',
        color: PDP_TEXT,
        marginBottom: 3,
        lineHeight: 16,
        ...Platform.select({ android: { includeFontPadding: false } }),
    },
    price: {
        fontSize: 14,
        fontWeight: '700',
        color: PDP_TEXT,
        ...Platform.select({ android: { includeFontPadding: false } }),
    },
});

export type PdpRelatedItem = {
    id: string;
    title: string;
    imageUrl: string;
    priceAmount: string;
    compareAtPriceAmount?: string | null;
    variantId: string | null;
};

type Props = {
    item: PdpRelatedItem;
    wishlisted: boolean;
    onOpen: (id: string) => void;
    onWishlist: (id: string) => void;
    onAddToCart: (item: PdpRelatedItem) => void;
};

function PdpRelatedCardInner({ item, wishlisted, onOpen, onWishlist, onAddToCart }: Props) {
    return (
        <TouchableOpacity
            onPress={() => onOpen(item.id)}
            style={styles.cardWrap}
            activeOpacity={0.88}
        >
            <View style={styles.card}>
                <View style={styles.imgWrap}>
                    <Image source={{ uri: item.imageUrl }} style={styles.img} resizeMode="contain" />
                    <TouchableOpacity
                        onPress={() => onWishlist(item.id)}
                        style={[styles.overlayBtn, { top: 6, left: 6 }]}
                        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                        activeOpacity={0.75}
                        accessibilityRole="button"
                        accessibilityLabel="Wishlist"
                    >
                        <FontAwesome
                            name={wishlisted ? 'heart' : 'heart-o'}
                            size={15}
                            color={wishlisted ? '#EF4444' : PDP_TEXT}
                        />
                    </TouchableOpacity>
                    <TouchableOpacity
                        onPress={() => onAddToCart(item)}
                        style={[styles.overlayBtn, { top: 6, right: 6 }]}
                        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                        activeOpacity={0.75}
                        accessibilityRole="button"
                        accessibilityLabel="Add to cart"
                    >
                        <FontAwesome name="shopping-bag" size={15} color={PDP_TEXT} />
                    </TouchableOpacity>
                </View>
                <Text style={styles.title} numberOfLines={2}>
                    {item.title}
                </Text>
                <ProductPriceDisplay
                    size="sm"
                    priceAmount={item.priceAmount}
                    compareAtPriceAmount={item.compareAtPriceAmount}
                    currencyCode="USD"
                />
            </View>
        </TouchableOpacity>
    );
}

export const PdpRelatedCard = memo(PdpRelatedCardInner);
