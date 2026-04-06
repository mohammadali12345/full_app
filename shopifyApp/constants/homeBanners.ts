import type { ImageSourcePropType } from 'react-native';

/** Bundled home hero promos (EQQUALBERRY, K-beauty destination, Dr. Althea). */
export const HOME_PROMO_BANNERS: { id: string; image: ImageSourcePropType }[] = [
  { id: 'promo-eqqualberry', image: require('../assets/banners/home-promo-1.png') },
  { id: 'promo-kbeauty-lebanon', image: require('../assets/banners/home-promo-2.png') },
  { id: 'promo-dr-althea', image: require('../assets/banners/home-promo-3.png') },
];
