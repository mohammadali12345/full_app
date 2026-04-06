import { memo, useMemo } from 'react';
import { View, Text, Image, TouchableOpacity, Platform, StyleSheet } from 'react-native';
import { FontAwesome } from '@expo/vector-icons';

const PDP_TEXT = '#111827';

const styles = StyleSheet.create({
    cardWrap: { marginRight: 12, width: 150 },
    card: {
        backgroundColor: 'white',
        borderRadius: 12,
        padding: 12,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
        elevation: 3,
    },
    imgWrap: { position: 'relative', marginBottom: 8 },
    img: { width: '100%', height: 120, borderRadius: 8 },
    overlayBtn: {
        position: 'absolute',
        width: 30,
        height: 30,
        borderRadius: 15,
        backgroundColor: 'rgba(255,255,255,0.92)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    title: {
        fontSize: 13,
        fontWeight: '500',
        color: PDP_TEXT,
        marginBottom: 4,
        lineHeight: 18,
        ...Platform.select({ android: { includeFontPadding: false } }),
    },
    price: {
        fontSize: 15,
        fontWeight: '600',
        color: PDP_TEXT,
        ...Platform.select({ android: { includeFontPadding: false } }),
    },
});

export type PdpRelatedItem = {
    id: string;
    title: string;
    imageUrl: string;
    priceAmount: string;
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
    const priceLabel = useMemo(() => {
        const n = parseFloat(item.priceAmount);
        return Number.isFinite(n) ? n.toFixed(2) : item.priceAmount;
    }, [item.priceAmount]);

    return (
        <TouchableOpacity
            onPress={() => onOpen(item.id)}
            style={styles.cardWrap}
            activeOpacity={0.88}
        >
            <View style={styles.card}>
                <View style={styles.imgWrap}>
                    <Image source={{ uri: item.imageUrl }} style={styles.img} resizeMode="cover" />
                    <TouchableOpacity
                        onPress={() => onWishlist(item.id)}
                        style={[styles.overlayBtn, { top: 8, left: 8 }]}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        activeOpacity={0.75}
                        accessibilityRole="button"
                        accessibilityLabel="Wishlist"
                    >
                        <FontAwesome
                            name={wishlisted ? 'heart' : 'heart-o'}
                            size={14}
                            color={wishlisted ? '#EF4444' : PDP_TEXT}
                        />
                    </TouchableOpacity>
                    <TouchableOpacity
                        onPress={() => onAddToCart(item)}
                        style={[styles.overlayBtn, { top: 8, right: 8 }]}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        activeOpacity={0.75}
                        accessibilityRole="button"
                        accessibilityLabel="Add to cart"
                    >
                        <FontAwesome name="shopping-bag" size={14} color={PDP_TEXT} />
                    </TouchableOpacity>
                </View>
                <Text style={styles.title} numberOfLines={2}>
                    {item.title}
                </Text>
                <Text style={styles.price}>${priceLabel}</Text>
            </View>
        </TouchableOpacity>
    );
}

export const PdpRelatedCard = memo(PdpRelatedCardInner);
